// Кейсы, NSS и «Ночная смена» на сервере. Правила — js/meta-rules.mjs, здесь только хранение: состояние игрока —
// один JSON (p2p:meta:<id>), запись — «сравни и замени», поэтому две вкладки или двойной тап не выдадут награду дважды.
// USDT по-прежнему в кошельке клиента: сервер решает приз и шкалу удачи, но не видит, заплачено ли (см. META.paidDaily).
// env: SHIFT_NOTIFY=1 — включить сообщения бота (иначе cron ничего не шлёт), CRON_SECRET — защита api/cron-shift.
import { emptyMeta, metaView as view, openCase, collectShift, upgradeShift, nextShift, runReward, bossReward, buyPromo, racePromo, awardAnketa, awardFriend, weekOf, weekEnd, META } from "../../js/meta-rules.mjs";
import { cardsConfig } from "./cards.mjs";
import { nameOf, photoOf, visibleRows, HIDDEN_NAMES } from "./rating.mjs";

export const META_ACTIONS = ["meta", "caseopen", "shift", "shiftup", "shiftnotify", "promobuy", "bosswin"];
const ID_RE = /^[a-z0-9]{6,24}$/;

// изменение состояния: читаем, считаем, пишем, если за это время никто не успел записать раньше
export async function changeMeta(store, id, fn) {
    for (let i = 0; i < 5; i++) {
        const raw = await store.metaGet(id);
        let parsed = null;
        if (raw) { try { parsed = JSON.parse(raw); } catch { parsed = null; } }
        const state = parsed ? { ...emptyMeta(), ...parsed } : emptyMeta();
        const out = fn(state);
        if (!out.ok || out.noop) return { out, state };
        if (await store.metaCas(id, raw, JSON.stringify(state))) return { out, state };
    }
    return { out: { ok: false, status: 409, error: "busy" }, state: null };
}

// новый промокод — в чат менеджеров, чтобы они могли его сверить. Сбой не мешает выдаче: код остаётся у игрока
async function tellManagers(p, who, { env, fetchImpl }) {
    const token = env.LEADS_BOT_TOKEN || env.BOT_TOKEN, chat = env.LEADS_CHAT_ID;
    if (!token || !chat) return;
    try {
        const opts = {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chat, text: `Промокод ${p.code}: скидка ${p.off}%, действует до ${new Date(p.until).toISOString().slice(0, 10)}. Игрок ${who.id}` }),
        };
        if (typeof AbortSignal?.timeout === "function") opts.signal = AbortSignal.timeout(4500);
        await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, opts);
    } catch (err) {
        console.error("[meta] tellManagers failed:", err?.message || err);
    }
}

// NSS за проверенный сервером забег
// герой-Никита: только если сервер видит покупку, название героя от телефона само по себе ничего не даёт
export const isNikita = async (store, id, hero) => hero === "nikita" && (await store.perks(id)).hero_nikita > 0;

export async function runNss(who, distance, runId, { store, now = Date.now(), hero = "" }) {
    const nikita = await isNikita(store, who.id, hero);
    const { out, state } = await changeMeta(store, who.id, (s) => runReward(s, { runId, distance, now, nikita }));
    if (!out.ok) return {};
    await raceAdd(store, who, out.result.nss, now);
    if (distance >= META.bonus.friendRunM) await friendRan(store, who.id);
    return { nss: out.result.nss, meta: view(state, now) };
}

// в гонку идут только NSS из забегов и смены: бонусы и кейсы места в ней не дают
async function raceAdd(store, who, n, now) {
    if (n > 0) await store.raceAdd(weekOf(now), who.id, n, nameOf(who.user), photoOf(who.user));
}

// друг пробежал дистанцию — бонус тому, кто позвал (один раз на друга)
async function friendRan(store, id) {
    const inviter = await store.refOf(id);
    if (!inviter || inviter === "0") return;
    if (!(await store.rewards(id))["boss:1"]) return; // друг считается, когда прошёл первую главу: иначе фермы из пустых аккаунтов
    await changeMeta(store, inviter, (s) => awardFriend(s, id));
}

export async function leadNss(who, { store, now }) {
    const { out, state } = await changeMeta(store, who.id, awardAnketa);
    if (!out.ok) return { bonusPending: true };
    return { nss: out.result.nss, meta: view(state, now) };
}

// данные гонки для таблицы рейтинга (raceTop кэшируется в Worker на 20 с)
export async function raceData(who, rows, { store, now, raceTopOf }) {
    const w = weekOf(now), ids = rows.map((x) => String(x.id));
    const readTop = raceTopOf ? () => raceTopOf(store, w, 50 + HIDDEN_NAMES.length) : () => store.raceTop(w, 50 + HIDDEN_NAMES.length);
    const [nss, top, me] = await Promise.all([store.raceScores(w, ids), readTop(), store.raceMe(w, who.id)]);
    rows.forEach((x, i) => { x.nss = nss[i]; });
    return { end: weekEnd(w), prizes: META.race.top, off: META.race.off, top: visibleRows(top, 50), me };
}

// итоги прошлой недели: первым в гонке — код на БАДы. Один раз, запускает cron
// Отчёт менеджерам сводим в одно сообщение (укладывается в лимит subrequests и не бьёт 20/мин в группу Telegram)
export async function settleRace({ store, env = process.env, now = Date.now(), rng = Math.random, fetchImpl = fetch }) {
    const w = weekOf(now) - 1;
    if (!(await store.once(`race:${w}`, 90 * 86400))) return { settled: 0 };
    const top = visibleRows(await store.raceTop(w, META.race.top + HIDDEN_NAMES.length), META.race.top);
    const token = env.LEADS_BOT_TOKEN || env.BOT_TOKEN, send = async (chat_id, text) => {
        if (!token || !chat_id) return;
        const opts = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id, text }) };
        if (typeof AbortSignal?.timeout === "function") opts.signal = AbortSignal.timeout(4500);
        await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, opts).catch((err) => {
            console.error("[meta] settleRace send failed:", err?.message || err);
        });
    };
    const summary = [];
    for (const [i, x] of top.entries()) {
        const { out } = await changeMeta(store, x.id, (s) => racePromo(s, { now, rng, place: i + 1 }));
        if (!out.ok) continue;
        await store.promoIndex(out.result.promo.code, x.id);
        summary.push(`${i + 1} место: код ${out.result.promo.code}, скидка ${META.race.off}% на БАДы. Игрок ${x.id}`);
        if (env.SHIFT_NOTIFY === "1") await send(Number(x.id), `Гонка недели: ${i + 1} место! Твой приз — скидка ${META.race.off}% на БАДы в NS Store.`);
    }
    if (summary.length && env.LEADS_CHAT_ID) {
        await send(env.LEADS_CHAT_ID, `Гонка недели — итоги:\n${summary.join("\n")}`);
    }
    return { settled: top.length };
}

async function buyShiftLevel(store, id, target, now) {
    for (let attempt = 0; attempt < 5; attempt++) {
        const raw = await store.metaGet(id);
        const state = raw ? { ...emptyMeta(), ...JSON.parse(raw) } : emptyMeta();
        const next = nextShift(state);
        if (target === undefined) {
            if (!next) return { status: 409, json: { error: "max" } };
            target = (state.shift.lvl || 0) + 1; // старые клиенты запрашивали просто следующий уровень
        }
        const out = upgradeShift(state, target);
        if (!out.ok) return { status: out.status, json: { error: out.error } };
        if (out.result.already) return { status: 200, json: { ...out.result, cards: await store.cardBalance(id), meta: view(state, now) } };
        const paid = await store.buyShift(id, raw, JSON.stringify(state), next.price);
        if (paid.status === 409) continue;
        if (paid.status === 402) return { status: 402, json: { error: "not_enough", cards: paid.cards } };
        return { status: 200, json: { ...out.result, cards: paid.cards, meta: view(state, now) } };
    }
    return { status: 409, json: { error: "busy" } };
}

export async function handleMeta(action, body, who, { store, env = process.env, now = Date.now(), rng = Math.random, fetchImpl = fetch }) {
    const fail = (o) => ({ status: o.status, json: { error: o.error, ...(o.at ? { at: o.at } : {}) } });
    if (action === "meta") {
        const raw = await store.metaGet(who.id);
        let parsed = null;
        if (raw) { try { parsed = JSON.parse(raw); } catch { parsed = null; } }
        const state = parsed ? { ...emptyMeta(), ...parsed } : emptyMeta();
        // Заявка принята, но запись бонуса могла прерваться. Повтор безопасен благодаря CAS.
        if (!state.once?.anketa && (await store.tasksDone(who.id)).includes("anketa:accepted")) {
            const grant = await leadNss(who, { store, now });
            if (grant.bonusPending) return { status: 409, json: { error: "busy" } };
            return { status: 200, json: grant.meta };
        }
        return { status: 200, json: view(state, now) };
    }
    if (action === "caseopen") {
        const openId = String(body.openId || "");
        if (!ID_RE.test(openId)) return { status: 400, json: { error: "bad_open" } };
        const { out, state } = await changeMeta(store, who.id, (s) => openCase(s, { caseId: String(body.caseId || ""), openId, now, rng }));
        if (!out.ok) return fail(out);
        const json = { ...out.result, meta: view(state, now) };
        if (out.result.cardsN) { // Карты ведёт отдельный баланс — со своим лимитом и защитой от повтора по openId
            const cfg = cardsConfig(env), c = await store.caseCardGrant(who.id, openId, out.result.cardsN, new Date(now).toISOString().slice(0, 10), cfg.caseDaily, cfg.runTtlSec);
            json.cards = c.cards;
            if (c.reason === "day_limit") json.cardsN = 0;
        }
        return { status: 200, json };
    }
    if (action === "shift") {
        const nikita = await isNikita(store, who.id, body.hero);
        const { out, state } = await changeMeta(store, who.id, (s) => collectShift(s, now, nikita));
        if (!out.ok) return fail(out);
        await store.shiftDue(who.id, now + META.shift.fullMs);
        await raceAdd(store, who, out.result.nss, now);
        return { status: 200, json: { ...out.result, meta: view(state, now) } };
    }
    if (action === "shiftup") return buyShiftLevel(store, who.id, body.level, now);
    if (action === "promobuy") {
        if (!META.promosOpen && env.PROMOS_OPEN !== "1") return { status: 403, json: { error: "promos_closed" } };
        const { out, state } = await changeMeta(store, who.id, (s) => buyPromo(s, { promoId: String(body.promo || ""), now, rng }));
        if (!out.ok) return fail(out);
        await store.promoIndex(out.result.promo.code, who.id);
        await tellManagers(out.result.promo, who, { env, fetchImpl });
        return { status: 200, json: { ...out.result, meta: view(state, now) } };
    }
    if (action === "bosswin") { // исход боя решает клиент, поэтому проверяем настоящий забег; потолок — bossReward
        const runId = String(body.runId || "");
        if (!/^[a-z0-9]{6,24}$/.test(runId)) return { status: 400, json: { error: "bad_run" } };
        const start = await store.runStart(who.id, runId);
        if (!start || (now - start) / 1000 < META.freeBoss.minSec) return { status: 403, json: { error: "no_run" } };
        const { out, state } = await changeMeta(store, who.id, (s) => bossReward(s, { runId, now }));
        return { status: 200, json: { ...out.result, meta: view(state, now) } };
    }
    if (action === "shiftnotify") {
        const on = !!body.on;
        const { state } = await changeMeta(store, who.id, (s) => { s.notify = on; return { ok: true }; });
        return { status: 200, json: { meta: view(state, now) } };
    }
    return null;
}

// Сообщение бота, когда копилка полная: каждому один раз за смену (следующее — только после нового сбора).
// Запускает cron раз в сутки. Не дошло, потому что игрок не запускал бота или заблокировал его, — больше не пробуем.
export async function notifyShifts({ store, env = process.env, now = Date.now(), fetchImpl = fetch, limit = 150 }) {
    if (env.SHIFT_NOTIFY !== "1" || !env.BOT_TOKEN) return { off: true, sent: 0 };
    let sent = 0;
    const link = env.INVITE_LINK;
    for (const id of await store.shiftDueList(now, limit)) {
        const raw = await store.metaGet(id);
        let parsed = null;
        if (raw) {
            try { parsed = JSON.parse(raw); } catch {
                await store.shiftDueDel(id);
                continue;
            }
        }
        if (parsed && parsed.notify !== false) {
            try {
                const opts = {
                    method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ chat_id: Number(id), text: "Никита нашёл кое-что в баке. Копилка полная — забери, пока Мизулина не приехала.", ...(link ? { reply_markup: { inline_keyboard: [[{ text: "Забрать", url: link }]] } } : {}) }),
                };
                if (typeof AbortSignal?.timeout === "function") opts.signal = AbortSignal.timeout(4500);
                const r = await fetchImpl(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, opts);
                const j = await r.json().catch(() => ({}));
                if (j?.ok) sent++;
                else if (Number(j?.error_code || r?.status) === 429) {
                    console.error("[meta] notifyShifts hit Telegram 429, stopping batch");
                    break; // не удаляем из очереди при 429
                }
            } catch (err) {
                console.error("[meta] notifyShifts network error:", err?.message || err);
                // отодвигаем на час, чтобы сбойный id не заблокировал голову очереди навсегда
                await store.shiftDue?.(id, now + 3600_000).catch?.(() => {});
                continue;
            }
        }
        await store.shiftDueDel(id);
    }
    return { off: false, sent };
}
