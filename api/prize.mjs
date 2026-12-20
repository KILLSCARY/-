// /api/prize — GET ?initData= (необязательно): счётчик {total, taken, left[, place]};
// POST {action:"event", event:"run:1"|"boss:pavel", initData} — событие прохождения;
// POST {action:"claim", initData} — занять место (идемпотентно, одно на Telegram ID).
// POST {action:"reward", key:"boss:1"|"sign:1.4", initData} — награда один раз: {amount, granted, rewards};
// POST {action:"rewards", initData} — что уже выдано (для синхронизации флагов на клиенте).
// Рейтинг: POST {action:"runscore", runId, distance, usdt} — результат забега; {action:"top"} — таблица.
// «Карта»: POST {action:"cardrun"} → {runId}; {action:"card", runId} → +1 (≤2 за забег); {action:"cardbuy", item}; {action:"cards"} — баланс.
// Проверка действий (api/_lib/verify.mjs): {action:"subcheck"} → {subscribed} — подписка на канал; {action:"refs"} → {invited, link}.
import { handle } from "./_lib/prize.mjs";
import { getStore } from "./_lib/store.mjs";

// Действия, которые пропускаем в handle(). Новое действие в handle() — добавить и сюда (tests/redis.test.mjs это проверяет):
// без «runscore» здесь результаты забегов не доходили до рейтинга
export const ACTIONS = ["counter", "claim", "event", "reward", "rewards", "cards", "cardrun", "card", "cardbuy", "casecard", "task", "top", "runscore", "apply", "subcheck", "refs", "meta", "caseopen", "shift", "shiftup", "shiftnotify", "promobuy", "bosswin"];

const MAX_BODY_BYTES = 16384;

async function readBody(req) {
    if (req.body && typeof req.body === "object") return req.body;
    if (typeof req.body === "string") {
        if (req.body.length > MAX_BODY_BYTES) return { __tooBig: true };
        try { const v = JSON.parse(req.body); return v && typeof v === "object" ? v : {}; } catch { return {}; }
    }
    let raw = "", size = 0;
    for await (const c of req) {
        size += typeof c === "string" ? c.length : c.byteLength;
        if (size > MAX_BODY_BYTES) return { __tooBig: true };
        raw += c;
    }
    try { const v = JSON.parse(raw || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; }
}

export default async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
        let r;
        if (req.method === "GET") {
            const q = new URL(req.url, "http://x").searchParams;
            r = await handle("counter", { initData: q.get("initData") || "" }, { store: getStore() });
        } else if (req.method === "POST") {
            const b = await readBody(req);
            if (b.__tooBig) r = { status: 413, json: { error: "too_large" } };
            else r = await handle(ACTIONS.includes(b?.action) ? b.action : "?", b || {}, { store: getStore() });
        } else r = { status: 405, json: { error: "method" } };
        res.statusCode = r.status;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(r.json));
    } catch (e) {
        console.error("[api/prize] unhandled:", e?.message || e);
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "server" }));
    }
}
