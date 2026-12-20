// Cloudflare Worker: /api/prize, /api/ava и cron-задачи; всё остальное — статика из wrangler.jsonc (assets).
import { ACTIONS } from "../api/prize.mjs";
import { handle } from "../api/_lib/prize.mjs";
import { notifyShifts, settleRace } from "../api/_lib/meta.mjs";
import { drainLeads } from "../api/_lib/leads.mjs";
import { getStore } from "../api/_lib/store.mjs";

const RACE_CRON = "0 9 * * *"; // не export: Worker может экспортировать только обработчики
const LEADS_CRON = "*/2 * * * *";
const NOTIFY_LIMIT = 40; // на Paid Worker спокойно уходит пачка до 40 пользователей

// Лимиты: анонимный GET — 240/мин на IP, авторизованный POST — CGNAT-безопасный 2400/мин на IP + 90/мин на Telegram ID
const WINDOW_MS = 60000, PER_IP_GET = 240, PER_IP_POST = 2400, PER_USER = 90, PER_IP_AVA = 600;
const TAKEN_MS = 30000, TOP_CACHE_MS = 20000, MAX_BODY_BYTES = 16384, MAX_AVA_BYTES = 512 * 1024;
const hits = new Map();
let takenCache = { at: 0, n: 0 };
const topCache = new Map();

function hitLimit(key, limit, now = Date.now()) {
    if (hits.size > 10000) {
        for (const [k, v] of hits) if (now - v.at > WINDOW_MS) hits.delete(k);
        if (hits.size > 10000) hits.clear();
    }
    const h = hits.get(key);
    if (!h || now - h.at > WINDOW_MS) { hits.set(key, { at: now, n: 1 }); return false; }
    return ++h.n > limit;
}

function quickUserKey(initData) {
    if (typeof initData !== "string" || !initData) return "";
    const m = /"id"\s*:\s*(\d{3,20})/.exec(decodeURIComponent(initData.slice(0, 1200)));
    return m ? `u:${m[1]}` : "";
}

async function takenOf(store) {
    const now = Date.now();
    if (now - takenCache.at > TAKEN_MS) takenCache = { at: now, n: await store.taken() };
    return takenCache.n;
}

async function lbTopOf(store, n) {
    const now = Date.now(), key = `lb:${store.kind}:${n}`;
    const c = topCache.get(key);
    if (c && now - c.at < TOP_CACHE_MS) return c.rows;
    const rows = await store.lbTop(n);
    topCache.set(key, { at: now, rows });
    return rows;
}

async function raceTopOf(store, w, n) {
    const now = Date.now(), key = `rc:${store.kind}:${w}:${n}`;
    const c = topCache.get(key);
    if (c && now - c.at < TOP_CACHE_MS) return c.rows;
    const rows = await store.raceTop(w, n);
    topCache.set(key, { at: now, rows });
    return rows;
}

const reply = (status, json) => new Response(JSON.stringify(json), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
});

async function prize(request, env) {
    try {
        const ip = request.headers.get("CF-Connecting-IP") || "?";
        const store = getStore(env);
        let r;
        if (request.method === "GET") {
            if (hitLimit(`g:${ip}`, PER_IP_GET)) return reply(429, { error: "too_many" });
            r = await handle("counter", { initData: new URL(request.url).searchParams.get("initData") || "" }, { store, env, takenOf });
        } else if (request.method === "POST") {
            if (hitLimit(`p:${ip}`, PER_IP_POST)) return reply(429, { error: "too_many" });
            const len = Number(request.headers.get("Content-Length") || 0);
            if (len > MAX_BODY_BYTES) return reply(413, { error: "too_large" });
            const raw = await request.text();
            if (raw.length > MAX_BODY_BYTES) return reply(413, { error: "too_large" });
            let b = {};
            try { const parsed = JSON.parse(raw || "{}"); b = parsed && typeof parsed === "object" ? parsed : {}; } catch {}
            const uk = quickUserKey(b.initData);
            if (uk && hitLimit(uk, PER_USER)) return reply(429, { error: "too_many" });
            r = await handle(ACTIONS.includes(b.action) ? b.action : "?", b, {
                store, env, takenOf, lbTopOf, raceTopOf,
                onClaim: (place) => { takenCache = { at: Date.now(), n: Math.max(takenCache.n, place) }; },
            });
        } else r = { status: 405, json: { error: "method" } };
        return reply(r.status, r.json);
    } catch (err) {
        console.error("[worker/prize] error:", err?.message || err);
        return reply(500, { error: "server" });
    }
}

// аватары Telegram через наш адрес: кэш на неделю, защита от SSRF-редиректов и лимит 512 КБ
const AVA_HOST = /^([a-z0-9-]+\.)*(t\.me|telegram\.org|telesco\.pe)$/i;
const AVA_MIME = /^image\/(jpeg|png|webp|gif|avif)\b/i;

async function fetchSafeAvatar(src) {
    let url = src;
    for (let hop = 0; hop < 3; hop++) {
        if (url.protocol !== "https:" || !AVA_HOST.test(url.hostname)) return null;
        const opts = { redirect: "manual" };
        if (typeof AbortSignal?.timeout === "function") opts.signal = AbortSignal.timeout(5000);
        const r = await fetch(url, opts).catch(() => null);
        if (!r) return null;
        if (r.status >= 300 && r.status < 400) {
            const loc = r.headers.get("Location");
            if (!loc) return null;
            try { url = new URL(loc, url); } catch { return null; }
            continue;
        }
        return r;
    }
    return null;
}

async function avatar(request) {
    try {
        if (request.method !== "GET" && request.method !== "HEAD") return new Response("method", { status: 405 });
        const raw = new URL(request.url).searchParams.get("u") || "";
        let src;
        try { src = new URL(raw); } catch { return new Response("bad", { status: 400 }); }
        if (src.protocol !== "https:" || !AVA_HOST.test(src.hostname)) return new Response("bad", { status: 400 });
        const cache = globalThis.caches?.default;
        const key = new Request(`https://ava.cache/?u=${encodeURIComponent(src.origin + src.pathname)}`);
        const hit = await cache?.match(key);
        if (hit) return hit;
        if (hitLimit(`ava:${request.headers.get("CF-Connecting-IP") || "?"}`, PER_IP_AVA)) return new Response("busy", { status: 429 });
        const r = await fetchSafeAvatar(src);
        const type = r?.headers.get("Content-Type") || "";
        const size = Number(r?.headers.get("Content-Length") || 0);
        if (!r?.ok || !AVA_MIME.test(type) || size > MAX_AVA_BYTES) return new Response("no", { status: 404 });
        const buf = await r.arrayBuffer();
        if (buf.byteLength > MAX_AVA_BYTES) return new Response("no", { status: 404 });
        const res = new Response(buf, {
            headers: {
                "Content-Type": type,
                "Cache-Control": "public, max-age=604800",
                "X-Content-Type-Options": "nosniff",
                "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
            },
        });
        await cache?.put(key, res.clone());
        return res;
    } catch (err) {
        console.error("[worker/ava] error:", err?.message || err);
        return new Response("no", { status: 502 });
    }
}

export default {
    async fetch(request, env) {
        const path = new URL(request.url).pathname;
        if (path === "/api/prize") return prize(request, env);
        if (path === "/api/ava") return avatar(request);
        return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 });
    },
    async scheduled(event, env) {
        const store = getStore(env);
        if (event.cron === RACE_CRON) await settleRace({ store, env });
        else if (event.cron === LEADS_CRON) await drainLeads({ store, env, limit: 15 });
        else {
            await notifyShifts({ store, env, limit: NOTIFY_LIMIT });
            await drainLeads({ store, env, limit: 15 });
        }
    },
};
