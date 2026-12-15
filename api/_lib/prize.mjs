// Логика приза без HTTP — чтобы тестировать напрямую. Клиенту не доверяем: только подписанный initData и события,
// которые сервер сам записал по ходу игры со своими метками времени.
import { verifyInitData } from "./telegram.mjs";
import { prizeConfig, EVENT_RE, BOSS_MIN_RUN_SEC } from "./config.mjs";
import { rewardAmount } from "./rewards.mjs";
import { handleCards } from "./cards.mjs";
import { handleRating, score, rewardPoints, RATING, backfill } from "./rating.mjs";
import { handleLead } from "./leads.mjs";
import { checkSub, refStatus, trackRef } from "./verify.mjs";
import { handleMeta, runNss, leadNss, storyNss, raceData, META_ACTIONS } from "./meta.mjs";

const SIGN_MIN_RUN_SEC = 3; // первая табличка встаёт не раньше, чем через несколько секунд забега

export function checkChain(events, cfg) {
    let prev = null, first = null;
    for (const e of cfg.chain) {
        const t = events[e];
        if (!t) return { ok: false, reason: `missing:${e}` };
        if (prev != null && t - prev < cfg.minStepSec * 1000) return { ok: false, reason: `too_fast:${e}` };
        if (first == null) first = t;
        prev = t;
    }
    if (prev - first < cfg.minTotalSec * 1000) return { ok: false, reason: "too_fast:total" };
    return { ok: true };
}

// HSETNX оставляет первую метку события навсегда. При повторной доставке ждём,
// пока сервер сможет записать событие с допустимой меткой. Время клиента не участвует.
function waitForChainEvent(event, events, cfg, now) {
    const index = cfg.chain.indexOf(event);
    if (index <= 0 || events[event]) return;
    const previous = cfg.chain[index - 1];
    if (!events[previous]) return { error: "chain", reason: "missing:" + previous };
    const stepWait = events[previous] + cfg.minStepSec * 1000 - now;
    const first = cfg.chain[0];
    if (!events[first]) return { error: "chain", reason: "missing:" + first };
    const totalWait = index === cfg.chain.length - 1 ? events[first] + cfg.minTotalSec * 1000 - now : 0;
    const retryAfterMs = Math.max(stepWait, totalWait);
    if (retryAfterMs > 0) return { error: "chain", reason: "too_fast:" + (totalWait > stepWait ? "total" : event), retryAfterMs };
}

export async function handle(action, body, { store, env = process.env, now = Date.now(), rng, fetchImpl = fetch, takenOf = (st) => st.taken() }) {
    const cfg = prizeConfig(env);
    const counter = async () => { const taken = Math.min(cfg.total, await takenOf(store)); return { total: cfg.total, taken, left: cfg.total - taken }; };
    if (action === "counter") {
        const out = await counter();
        const who = body?.initData ? verifyInitData(body.initData, env.BOT_TOKEN, cfg.initDataMaxAgeSec, now) : null;
        if (who) out.place = await store.place(who.id);
        return { status: 200, json: out };
    }
    const who = verifyInitData(body?.initData, env.BOT_TOKEN, cfg.initDataMaxAgeSec, now);
    if (!who) return { status: 401, json: { error: "bad_init_data" } };
    await trackRef(who, { store, now }); // пришёл по ссылке друга — засчитать другу (до любых записей: новичок ещё «чистый»)
    await backfill(store, who, now); // первый запрос игрока — прошлые награды в рейтинг (до новых начислений, без двойного счёта)
    if (action === "subcheck") return checkSub(who, { store, env, now, fetchImpl });
    if (action === "refs") return refStatus(who, { store, env, now, fetchImpl });
    if (action === "event") {
        const ev = String(body.event || "");
        if (!EVENT_RE.test(ev)) return { status: 400, json: { error: "bad_event" } };
        if (body.checkTiming === true && cfg.chain.indexOf(ev) > 0) {
            const wait = waitForChainEvent(ev, await store.events(who.id), cfg, now);
            if (wait) return { status: 409, json: wait };
        }
        await store.addEvent(who.id, ev, now);
        return { status: 200, json: { ok: true } };
    }
    // награда босса/таблички: выдаётся один раз (HSETNX), повтор — granted:false и та же сумма не начисляется
    if (action === "reward") {
        const key = String(body.key || "");
        const amount = rewardAmount(key);
        if (!amount) return { status: 400, json: { error: "bad_key" } };
        if (key.startsWith("boss:")) {
            const ch = key.slice(5), started = (await store.events(who.id))[`run:${ch}`];
            if (!started) return { status: 403, json: { error: "chain", reason: `missing:run:${ch}` } };
            const retryAfterMs = started + BOSS_MIN_RUN_SEC(env) * 1000 - now;
            if (retryAfterMs > 0) return { status: 403, json: { error: "chain", reason: `missing:run:${ch}`, retryAfterMs } };
            // главы только по порядку: иначе финал и бонус за сюжет забирались скриптом без первых двух боссов
            if (Number(ch) > 1 && !(await store.rewards(who.id))[`boss:${Number(ch) - 1}`]) return { status: 403, json: { error: "chain", reason: `missing:boss:${Number(ch) - 1}` } };
        }
        // табличка сюжета — только если сервер видел старт забега этой главы (run:<сюжет>): без этого награды
        // за все таблички можно было забрать одним скриптом, не играя. Верность ответа сервер не знает — вопросы на клиенте
        if (key.startsWith("sign:")) {
            const st = key.slice(5).split(".")[0], started = (await store.events(who.id))[`run:${st}`];
            if (!started || now - started < SIGN_MIN_RUN_SEC * 1000) return { status: 403, json: { error: "chain", reason: `missing:run:${st}` } };
        }
        const fresh = await store.grant(who.id, key, amount, now);
        if (fresh) { const r = rewardPoints(key); await score(store, who, r.pts, r.stat); } // рейтинг — только за первую выдачу
        const story = key === "boss:3" ? await storyNss(who, { store, now }) : {}; // финальный босс: сюжет пройден
        return { status: 200, json: { key, amount, granted: fresh, rewards: await store.rewards(who.id), ...story } };
    }
    if (["cards", "cardrun", "card", "cardbuy", "casecard"].includes(action)) return handleCards(action, body, who, { store, env, now });
    if (META_ACTIONS.includes(action)) return handleMeta(action, body, who, { store, env, now, rng, fetchImpl });
    if (action === "apply") {
        const r = await handleLead(body, who, { store, env, now, fetchImpl });
        if (r.status === 200) await leadNss(who, { store });
        return r;
    }
    if (action === "runscore") {
        const r = await handleRating(action, body, who, { store, now });
        if (r.status === 200) Object.assign(r.json, await runNss(who, Math.floor(Number(body.distance)), String(body.runId), { store, now, hero: String(body.hero || "") }));
        return r;
    }
    if (action === "top") {
        const r = await handleRating(action, body, who, { store, now });
        if (r.status === 200) r.json.race = await raceData(who, [...r.json.top, r.json.me], { store, now });
        return r;
    }
    if (action === "task") return handleRating(action, body, who, { store, now });
    if (action === "rewards") return { status: 200, json: { rewards: await store.rewards(who.id) } };
    if (action === "claim") {
        const had = await store.place(who.id);
        if (!had) {
            const chk = checkChain(await store.events(who.id), cfg);
            if (!chk.ok) return { status: 403, json: { error: "chain", reason: chk.reason } };
            // место в сотне — только за весь сюжет: события присылает сам телефон, награды боссов проверены по порядку выше
            const got = await store.rewards(who.id);
            for (const key of ["boss:1", "boss:2", "boss:3"]) if (!got[key]) return { status: 403, json: { error: "chain", reason: `missing:${key}` } };
        }
        const { place, fresh } = await store.claim(who.id, cfg.total);
        if (fresh) await score(store, who, RATING.top100, "tasks");
        const c = await counter();
        if (!place) return { status: 200, json: { ...c, place: 0, soldOut: true } };
        return { status: 200, json: { ...c, place, left: cfg.total - place } };
    }
    return { status: 404, json: { error: "unknown" } };
}
