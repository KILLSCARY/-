import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../api/_lib/prize.mjs";
import { notifyShifts, settleRace, changeMeta } from "../api/_lib/meta.mjs";
import { memoryStore } from "../api/_lib/store.mjs";
import { signInitData } from "../api/_lib/telegram.mjs";
import { META, CASE_DROPS, emptyMeta, metaView, rollDrop, openCase, collectShift, shiftPayout, upgradeShift, runReward, buyPromo, awardFriend, weekOf, weekEnd } from "../js/meta-rules.mjs";

const env = { BOT_TOKEN: "t" };
const T0 = 1800000000000;
const call = (store, action, body = {}, now = T0, rng) => handle(action, { ...body, initData: signInitData({ user: JSON.stringify({ id: 7, first_name: "A" }), auth_date: String(Math.floor(now / 1000)) }, "t"), action }, { store, env, now, rng });
const low = () => 0.5;

test("чек кейса показывает зачисленные слитки и учитывает дневной лимит", async () => {
    const store = memoryStore();
    const open = id => call(store, "caseopen", { caseId: "merchant", openId: id }, T0, () => 0.95);
    for (let i = 1; i <= 5; i++) {
        const { json } = await open("slitok" + i);
        assert.equal(json.cardsN, 1);
        assert.equal(json.cards, i);
    }
    assert.equal((await open("slitok5")).json.cards, 5);
    const capped = await open("slitok6");
    assert.deepEqual([capped.json.cardsN, capped.json.cards], [0, 5]);
});

test("шкала удачи: эпическое на 10-м, легендарное на 30-м открытии, даже при худшем везении", () => {
    const s = emptyMeta(), common = () => 0; // первый приз списка всегда — самый обычный
    const got = Array.from({ length: 30 }, () => rollDrop("merchant", s, common).r);
    assert.ok(got.slice(0, 9).every((r) => r === "common" || r === "rare"));
    assert.equal(got[9], "epic");
    assert.equal(got[19], "epic");
    assert.equal(got[29], "legend");
    assert.deepEqual(s.pity.merchant, { epic: 0, legend: 0 });
});

test("повтор с тем же openId возвращает тот же приз; лимит платных открытий; NSS на кейсы не тратятся", () => {
    const s = emptyMeta(); s.nss = 1000;
    const a = openCase(s, { caseId: "merchant", openId: "aaaaaa", pay: "nss", now: T0, rng: Math.random });
    assert.deepEqual(openCase(s, { caseId: "merchant", openId: "aaaaaa", now: T0, rng: Math.random }).result, a.result);
    assert.equal(s.nss, 1000);
    s.day.n = META.paidDaily;
    assert.equal(openCase(s, { caseId: "merchant", openId: "bbbbbb", now: T0, rng: low }).status, 429);
});

test("смена: копилка растёт 12 часов и дальше стоит, слишком рано забрать нельзя", () => {
    const s = emptyMeta();
    assert.equal(collectShift(s, T0).result.started, true);
    assert.equal(collectShift(s, T0 + 60000).error, "too_early");
    assert.equal(collectShift(s, T0 + META.shift.fullMs / 2).result.usdt, META.shift.usdt / 2);
    const full = collectShift(s, T0 + META.shift.fullMs * 10).result;
    assert.equal(full.usdt, META.shift.usdt);
    assert.equal(full.nss, META.shift.nss);
});

test("API: кейс, плохие данные, состояние переживает запросы", async () => {
    const store = memoryStore();
    assert.equal((await call(store, "caseopen", { caseId: "nope", openId: "aaaaaa" })).status, 400);
    assert.equal((await call(store, "caseopen", { caseId: "merchant", openId: "!" })).status, 400);
    const r = await call(store, "caseopen", { caseId: "merchant", openId: "aaaaaa" }, T0, () => 0); // обычный приз: легендарный сбросил бы счётчик
    assert.equal(r.status, 200);
    assert.ok(CASE_DROPS.merchant[r.json.index]);
    assert.equal((await call(store, "meta")).json.pity.merchant.legend, 1);
});

test("сообщения бота: выключены без SHIFT_NOTIFY, каждому один раз, можно отказаться", async () => {
    const store = memoryStore(), sent = [];
    await call(store, "shift");
    const fetchImpl = async (u, o) => { sent.push(JSON.parse(o.body).chat_id); return { json: async () => ({ ok: true }) }; };
    const late = T0 + META.shift.fullMs + 1;
    assert.equal((await notifyShifts({ store, env, now: late, fetchImpl })).off, true);
    const on = { ...env, SHIFT_NOTIFY: "1" };
    assert.equal((await notifyShifts({ store, env: on, now: T0, fetchImpl })).sent, 0); // ещё не полная
    assert.equal((await notifyShifts({ store, env: on, now: late, fetchImpl })).sent, 1);
    assert.equal((await notifyShifts({ store, env: on, now: late, fetchImpl })).sent, 0);
    await call(store, "shift", {}, late);
    await call(store, "shiftnotify", { on: false }, late);
    assert.equal((await notifyShifts({ store, env: on, now: late + META.shift.fullMs + 1, fetchImpl })).sent, 0);
    assert.deepEqual(sent, [7]);
});

test("новый бак: копилка больше, дальше максимума нельзя", () => {
    const s = emptyMeta();
    assert.equal(upgradeShift(s).ok, true);
    collectShift(s, T0);
    assert.equal(collectShift(s, T0 + META.shift.fullMs).result.usdt, META.shift.usdt * 1.5);
    assert.equal(upgradeShift(s).ok, true);
    assert.equal(upgradeShift(s).error, "max");
});

test("API: бак стоит Карты, без Карт не покупается", async () => {
    const store = memoryStore();
    assert.equal((await call(store, "shiftup")).status, 402);
    await store.cardTestOnce("7", 60);
    const r = await call(store, "shiftup");
    assert.equal(r.status, 200);
    assert.equal(r.json.cards, 10);
    assert.equal(r.json.meta.shift.lvl, 1);
});

test("NSS за забег: прибавка при повторе, лимиты забега и суток", () => {
    const s = emptyMeta(), run = (runId, distance, now = T0) => runReward(s, { runId, distance, now }).result.nss;
    assert.equal(run("a", 1000), 5);
    assert.equal(run("a", 1000), 0);
    assert.equal(run("a", 1400), 2);
    assert.equal(run("a", 99999), 13); // не больше 20 за забег
    for (let i = 0; i < 9; i++) assert.equal(run(`r${i}`, 99999), 20); // 10 полных забегов — 200 NSS
    assert.equal(s.nss, META.dayNss);
    assert.equal(run("e", 99999), 0);
    assert.equal(run("f", 99999, T0 + 864e5), 20);
});

test("два подтверждения одного уровня смены списывают только его цену", async () => {
    const store = memoryStore();
    await store.cardTestOnce("7", 250);
    const purchases = await Promise.all([call(store, "shiftup", { level: 1 }), call(store, "shiftup", { level: 1 })]);
    assert.deepEqual(purchases.map(r => r.status), [200, 200]);
    assert.equal((await call(store, "meta")).json.shift.lvl, 1);
    assert.equal(await store.cardBalance("7"), 200);
    assert.equal((await call(store, "shiftup", { level: 1 })).json.cards, 200);
    const second = await call(store, "shiftup", { level: 2 });
    assert.equal(second.json.cards, 50);
    assert.equal(second.json.meta.shift.lvl, 2);
});

test("копилка и выдача показывают одинаковые золото и NSS с учётом героя и остатка на день", () => {
    const now = T0 + META.shift.minMs;
    for (const [nikita, spent, expected] of [[false, 0, 0], [true, 0, 1], [true, 250, 0]]) {
        const state = emptyMeta();
        state.shift.at = T0;
        state.earnDay = { d: new Date(now).toISOString().slice(0, 10), n: spent };
        const quote = shiftPayout(metaView(state, now), now, nikita);
        const paid = collectShift(state, now, nikita).result;
        assert.equal(quote.usdt, 62);
        assert.equal(quote.nss, expected);
        assert.equal(quote.limited, spent === 250);
        assert.deepEqual(paid, { started: false, usdt: quote.usdt, nss: quote.nss });
    }
    const state = emptyMeta();
    state.shift.at = T0;
    state.earnDay = { d: "2000-01-01", n: 250 };
    assert.equal(shiftPayout(metaView(state, now), now, true).nss, 1);
});

test("промокод: цены 3000/6000/10000, 72 часа, один в неделю, повтор ничего не списывает", () => {
    assert.deepEqual(META.promos.map((p) => [p.off, p.nss]), [[5, 3000], [10, 6000], [15, 10000]]);
    const s = emptyMeta(), buy = (now) => buyPromo(s, { promoId: "p5", now, rng: Math.random });
    assert.equal(buy(T0).error, "not_enough");
    s.nss = 7000;
    const a = buy(T0);
    assert.match(a.result.promo.code, /^NSS-[A-Z2-9]{6}$/);
    assert.equal(a.result.promo.until - T0, 72 * 3600 * 1000);
    assert.equal(s.nss, 4000);
    assert.equal(buy(T0 + 864e5).error, "wait");
    assert.equal(s.nss, 4000);
    assert.equal(buy(T0 + META.promoEveryMs).ok, true);
    assert.equal(buyPromo(s, { promoId: "nope", now: T0, rng: low }).status, 400);
});

test("две покупки кода одновременно: когда промо закрыты — 403; при PROMOS_OPEN=1 второй отказ, NSS списаны один раз", async () => {
    const store = memoryStore();
    await store.metaCas("7", null, JSON.stringify({ ...emptyMeta(), nss: 7000 }));
    assert.equal((await call(store, "promobuy", { promo: "p5" })).status, 403);
    const callOpen = (body) => handle("promobuy", { ...body, initData: signInitData({ user: JSON.stringify({ id: 7, first_name: "A" }), auth_date: String(Math.floor(T0 / 1000)) }, "t"), action: "promobuy" }, { store, env: { ...env, PROMOS_OPEN: "1" }, now: T0 });
    const [a, b] = await Promise.all([callOpen({ promo: "p5" }), callOpen({ promo: "p5" })]);
    assert.deepEqual([a.status, b.status].sort(), [200, 403]);
    assert.equal((await call(store, "meta")).json.nss, 4000);
    assert.equal((await call(store, "meta")).json.promos.length, 1);
    const code = (a.status === 200 ? a : b).json.promo.code;
    assert.equal(await store.promoOwner(code), "7");
});

test("бонус за друга: один раз на друга и не больше предела", () => {
    const s = emptyMeta();
    assert.equal(awardFriend(s, "a").result.nss, META.bonus.friendRun);
    assert.equal(awardFriend(s, "a").result.nss, 0);
    for (let i = 0; i < 50; i++) awardFriend(s, `f${i}`);
    assert.equal(s.nss, META.bonus.friendMax * META.bonus.friendRun);
});

test("API: код уходит менеджерам, забег начисляет NSS", async () => {
    const store = memoryStore(), sent = [];
    await store.metaCas(7, null, JSON.stringify({ ...emptyMeta(), nss: 3000 }));
    const fetchImpl = async (u, o) => { sent.push(JSON.parse(o.body)); return { json: async () => ({ ok: true }) }; };
    const body = { action: "promobuy", promo: "p5", initData: signInitData({ user: JSON.stringify({ id: 7, first_name: "A" }), auth_date: String(Math.floor(T0 / 1000)) }, "t") };
    const r = await handle("promobuy", body, { store, env: { ...env, LEADS_CHAT_ID: "-1", PROMOS_OPEN: "1" }, now: T0, fetchImpl });
    assert.equal(r.status, 200);
    assert.ok(sent[0].text.includes(r.json.promo.code));
    assert.equal(r.json.meta.nss, 0);
});

test("неделя: граница — понедельник 00:00 по Москве", () => {
    const mon = Date.UTC(2026, 10, 1, 21, 0); // пн 2 ноября 00:00 МСК
    assert.equal(weekOf(mon - 1) + 1, weekOf(mon));
    assert.equal(weekEnd(weekOf(mon - 1)), mon);
});

test("кейс недели: 3 раза в неделю, NSS начисляются", () => {
    const s = emptyMeta();
    for (const id of ["aaaaaa", "bbbbbb", "cccccc"]) assert.equal(openCase(s, { caseId: "weekly", openId: id, now: T0, rng: () => 0.99 }).ok, true);
    assert.equal(s.nss, 150);
    assert.equal(openCase(s, { caseId: "weekly", openId: "dddddd", now: T0, rng: low }).error, "week_limit");
    assert.equal(openCase(s, { caseId: "weekly", openId: "eeeeee", now: T0 + 7 * 864e5, rng: low }).ok, true);
});

test("гонка: копится из смены, видна в рейтинге, призы выдаются один раз", async () => {
    const store = memoryStore(), sent = [];
    await call(store, "shift");
    await call(store, "shift", {}, T0 + META.shift.fullMs);
    const top = await call(store, "top", {}, T0 + META.shift.fullMs);
    assert.equal(top.json.race.me.nss, META.shift.nss);
    assert.equal(top.json.race.top[0].id, "7");
    const fetchImpl = async (u, o) => { sent.push(JSON.parse(o.body)); return {}; };
    const next = T0 + 7 * 864e5;
    assert.equal((await settleRace({ store, env: { ...env, LEADS_CHAT_ID: "-5" }, now: next, fetchImpl })).settled, 1);
    assert.equal((await settleRace({ store, env: { ...env, LEADS_CHAT_ID: "-5" }, now: next, fetchImpl })).settled, 0);
    const promos = JSON.parse(await store.metaGet("7")).promos;
    assert.equal(promos[0].off, META.race.off);
    assert.equal(promos[0].race, true);
    assert.equal(await store.promoOwner(promos[0].code), "7");
    assert.equal(sent.length, 1);
    assert.equal((await call(store, "meta", {}, next)).json.promos[0].code, "NSS-******"); // в телефон код гонки не уходит
});

const filledForm = {
    contact: "+7 900 000-00-00",
    anketa: [["Имя", "Игрок"], ["Телефон", "+7 900 000-00-00"], ["Текущий капитал", "До 50.000 рублей"], ["Опыт в заработке", "Новичок, начинаю с нуля"]],
};

test("полная анкета даёт 2500 NSS один раз, даже при одновременных запросах; друг пробежал — бонус", async () => {
    const store = memoryStore();
    await store.refAdd("9", "7");
    const fetchImpl = async () => ({ json: async () => ({ ok: true }) });
    const init = signInitData({ user: JSON.stringify({ id: 7, first_name: "A" }), auth_date: String(Math.floor(T0 / 1000)) }, "t");
    const ctx = { store, env: { ...env, LEADS_CHAT_ID: "-5", LEADS_COOLDOWN_SEC: "0" }, now: T0, fetchImpl };
    assert.equal((await handle("apply", { initData: init, contact: "@a" }, ctx)).status, 200);
    assert.equal((await call(store, "meta")).json.nss, 0, "одного контакта недостаточно");
    const results = await Promise.all([0, 1, 2].map(() => handle("apply", { initData: init, ...filledForm }, ctx)));
    assert.deepEqual(results.map(r => r.json.nss).sort(), [0, 0, 2500]);
    assert.equal((await call(store, "meta")).json.nss, 2500);
    assert.equal((await call(store, "meta")).json.leadPaid, true);
    await handle("cardrun", { initData: init }, ctx);
    const { runNss } = await import("../api/_lib/meta.mjs");
    await runNss({ id: "7", user: {} }, 1200, "abcdef", { store, now: T0 });
    assert.equal(await store.metaGet("9"), null, "друг ещё не прошёл первую главу");
    await store.grant("7", "boss:1", 3000, T0);
    await runNss({ id: "7", user: {} }, 1200, "abcdeg", { store, now: T0 });
    assert.equal(JSON.parse(await store.metaGet("9")).nss, META.bonus.friendRun);
});

test("пока промокоды закрыты, настоящий код в телефон не уходит", async () => {
    const store = memoryStore();
    await store.metaCas("7", null, JSON.stringify({ ...emptyMeta(), promos: [{ code: "NSS-REAL22", off: 5, at: T0, until: T0 + 1 }] }));
    assert.equal(META.promosOpen, false);
    assert.equal((await call(store, "meta")).json.promos[0].code, "NSS-******");
});

test("суточный лимит 200 NSS общий: забеги, смена и Кейс недели", () => {
    const s = emptyMeta(), noon = Date.UTC(2027, 0, 5, 12);
    for (let i = 0; i < 9; i++) runReward(s, { runId: `r${i}`, distance: 99999, now: noon });
    assert.equal(s.nss, 180);
    collectShift(s, noon - META.shift.fullMs);
    assert.equal(collectShift(s, noon).result.nss, 20);
    assert.equal(s.nss, 200);
    const c = openCase(s, { caseId: "weekly", openId: "aaaaaa", now: noon, rng: () => 0.99 });
    assert.equal(c.result.nssN, 0);
    assert.equal(s.nss, 200);
});

test("прежняя победа над боссом даёт золото, бонус NSS привязан только к анкете", async () => {
    const store = memoryStore(), init = signInitData({ user: JSON.stringify({ id: 7, first_name: "A" }), auth_date: String(Math.floor(T0 / 1000)) }, "t");
    const ctx = { store, env, now: T0 };
    assert.equal((await handle("reward", { initData: init, key: "boss:3" }, ctx)).status, 403); // без забега главы не выдаётся
    await handle("event", { initData: init, event: "run:3" }, { ...ctx, now: T0 - 60000 });
    assert.equal((await handle("reward", { initData: init, key: "boss:3" }, ctx)).status, 403, "без второго босса");
    await store.grant("7", "boss:2", 6000, T0);
    const r = await handle("reward", { initData: init, key: "boss:3" }, ctx);
    assert.equal(r.json.amount, 12000);
    assert.equal((await handle("reward", { initData: init, key: "boss:3" }, ctx)).json.granted, false);
    assert.equal((await call(store, "meta")).json.nss, 0);
    const old = memoryStore();
    await old.grant("7", "boss:3", 12000, T0 - 1);
    assert.equal((await call(old, "meta")).json.nss, 0);
    await old.metaCas("7", null, JSON.stringify({ ...emptyMeta(), nss: 2500, once: { story: 1 } }));
    assert.equal((await call(old, "meta")).json.nss, 2500, "уже выданные бонусы сохраняются");
});

test("без чата полная анкета ждёт в Redis, бонус приходит сразу и один раз, после настройки работает доставка", async () => {
    const { drainLeads } = await import("../api/_lib/leads.mjs");
    const store = { ...memoryStore(), kind: "redis" };
    const initData = signInitData({ user: JSON.stringify({ id: 7 }), auth_date: String(T0 / 1000) }, "t");
    const sent = [];
    const fetchImpl = async (_, options) => {
        sent.push(JSON.parse(options.body));
        return { json: async () => ({ ok: true }) };
    };
    const ctx = { store, env, now: T0, fetchImpl };
    const submit = (body, now = T0) => handle("apply", { initData, ...body }, { ...ctx, now });
    assert.equal((await submit({ contact: filledForm.contact })).status, 503);
    assert.equal((await submit({ ...filledForm, anketa: filledForm.anketa.slice(0, 3) })).status, 503);
    const first = await submit(filledForm);
    assert.equal(first.status, 200);
    assert.equal(first.json.queued, true);
    assert.equal(first.json.nss, 2500);
    assert.equal(first.json.meta.leadPaid, true);
    assert.equal((await submit(filledForm)).status, 429);
    assert.equal((await drainLeads(ctx)).drained, 0);
    assert.equal(await store.leadQueueLen(), 1);
    assert.deepEqual(sent, []);
    const activated = { ...ctx, env: { ...env, LEADS_CHAT_ID: "-5" } };
    assert.equal((await drainLeads(activated)).drained, 1);
    assert.equal((await drainLeads(activated)).drained, 0);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].chat_id, "-5");
    assert.match(sent[0].text, /Текущий капитал/);
    assert.equal((await submit(filledForm, T0 + 601000)).json.nss, 0);
    assert.equal((await call(store, "meta")).json.nss, 2500);
});

test("без чата нет бонуса за анкету в памяти или при ошибке Redis, повтор после восстановления разрешён", async () => {
    const store = memoryStore();
    const initData = signInitData({ user: JSON.stringify({ id: 7 }), auth_date: String(T0 / 1000) }, "t");
    let attempts = 0;
    const submit = () => handle("apply", { initData, ...filledForm }, {
        store, env, now: T0, fetchImpl: async () => { attempts++; throw Error("unexpected send"); },
    });
    assert.equal((await submit()).status, 503);
    store.kind = "redis";
    const save = store.leadSave;
    store.leadSave = async () => { throw Error("test: Redis unavailable"); };
    assert.equal((await submit()).status, 503);
    assert.equal((await call(store, "meta")).json.nss, 0);
    assert.equal(await store.leadQueueLen(), 0);
    store.leadSave = save;
    assert.equal((await submit()).json.nss, 2500);
    assert.equal(attempts, 0);
});

test("после сохранения анкеты обрыв до ответа менеджерского бота не теряет бонус", async () => {
    const store = memoryStore();
    const initData = signInitData({ user: JSON.stringify({ id: 7 }), auth_date: String(T0 / 1000) }, "t");
    const ctx = { store, env: { ...env, LEADS_CHAT_ID: "-5" }, now: T0 };
    let beforeReply;
    const fetchImpl = async () => {
        beforeReply = (await call(store, "meta")).json.nss;
        return { json: async () => ({ ok: true }) };
    };
    const response = await handle("apply", { initData, ...filledForm }, { ...ctx, fetchImpl });
    assert.equal(beforeReply, 2500);
    assert.equal(response.json.meta.nss, 2500);
    assert.equal(response.json.nss, 0);
    assert.equal((await call(store, "meta")).json.nss, 2500);
});

test("анкета в очереди: восстанавливаем сбой записи NSS и учитываем прежние 100", async () => {
    const store = memoryStore();
    const initData = signInitData({ user: JSON.stringify({ id: 7 }), auth_date: String(T0 / 1000) }, "t");
    const ctx = { store, env: { ...env, LEADS_CHAT_ID: "-5" }, now: T0,
        fetchImpl: async () => ({ json: async () => ({ ok: false, error_code: 429 }) }) };
    await store.metaCas("7", null, JSON.stringify({ ...emptyMeta(), nss: 135, once: { lead: 1 } }));
    const cas = store.metaCas;
    store.metaCas = async () => false;
    const result = await handle("apply", { initData, ...filledForm }, ctx);
    assert.equal(result.json.queued, true);
    assert.equal(result.json.bonusPending, true);
    store.metaCas = cas;
    assert.equal((await call(store, "meta")).json.nss, 2535);
    assert.equal((await call(store, "meta")).json.nss, 2535);
    assert.equal(await store.leadQueueLen(), 1);
});

test("скрытый участник: нет в таблице и гонке, места пересчитаны, приза нет", async () => {
    const store = memoryStore();
    await store.lbBest("1", 900, "Софочка К.");
    await store.lbBest("2", 500, "Аня");
    await store.raceAdd(weekOf(T0), "1", 90, "Софочка К.");
    await store.raceAdd(weekOf(T0), "2", 40, "Аня");
    const r = await call(store, "top");
    assert.deepEqual(r.json.top.map((x) => [x.name, x.rank]), [["Аня", 1]]);
    assert.deepEqual(r.json.race.top.map((x) => [x.name, x.rank]), [["Аня", 1]]);
    assert.equal((await settleRace({ store, env, now: T0 + 7 * 864e5, fetchImpl: async () => ({}) })).settled, 1);
    assert.equal(await store.metaGet("1"), null);
});

test("босс свободного забега: награда одна на забег, не больше лимита в день и только за настоящий забег", async () => {
    const { bossReward, emptyMeta, META } = await import("../js/meta-rules.mjs");
    const { handleMeta } = await import("../api/_lib/meta.mjs");
    const day = Date.UTC(2026, 9, 31, 12), state = emptyMeta();
    assert.equal(bossReward(state, { runId: "aaaaaa", now: day }).result.nss, META.freeBoss.win);
    assert.equal(bossReward(state, { runId: "aaaaaa", now: day }).result.nss, 0, "тот же забег");
    assert.equal(bossReward(state, { runId: "bbbbbb", now: day }).result.nss, META.freeBoss.win);
    assert.equal(bossReward(state, { runId: "cccccc", now: day }).result.nss, META.freeBoss.win);
    assert.equal(bossReward(state, { runId: "dddddd", now: day }).result.nss, 0, "лимит дня");
    assert.equal(bossReward(state, { runId: "eeeeee", now: day + 864e5 }).result.nss, META.freeBoss.win, "новый день");
    const store = memoryStore(), who = { id: "7", user: {} }, opts = (now) => ({ store, env: {}, now });
    assert.equal((await handleMeta("bosswin", { runId: "ffffff" }, who, opts(day))).status, 403, "забега не было");
    await store.cardRunStart("7", "ffffff", day, 3600);
    assert.equal((await handleMeta("bosswin", { runId: "ffffff" }, who, opts(day + 5000))).status, 403, "слишком рано");
    const ok = await handleMeta("bosswin", { runId: "ffffff" }, who, opts(day + 60000));
    assert.equal(ok.status, 200);
    assert.equal(ok.json.nss, META.freeBoss.win);
    assert.equal(ok.json.meta.nss, META.freeBoss.win);
});

test("Никита: NSS ×1,5 только с настоящей покупкой, свой суточный лимит, цена 650 Карт", async () => {
    const { runNss } = await import("../api/_lib/meta.mjs");
    const { CARD_PRICES } = await import("../api/_lib/cards.mjs");
    const { collectShift, runReward, emptyMeta, META: M } = await import("../js/meta-rules.mjs");
    assert.equal(CARD_PRICES.hero_nikita, 650);
    const day = Date.UTC(2026, 9, 31, 12), store = memoryStore(), who = { id: "71", user: {} };
    assert.equal((await runNss(who, 5000, "aaaaaa", { store, now: day, hero: "nikita" })).nss, 20, "герой не куплен: обычная награда");
    await store.cardTestOnce("71", 700);
    await store.cardSpend("71", 650, "hero_nikita");
    assert.equal((await runNss(who, 5000, "bbbbbb", { store, now: day, hero: "nikita" })).nss, 30);
    assert.equal((await runNss(who, 5000, "cccccc", { store, now: day, hero: "mouse" })).nss, 20, "бежит другим героем");
    const s = emptyMeta();
    for (let i = 0; i < 12; i++) runReward(s, { runId: `run${i}aa`, distance: 5000, now: day, nikita: true });
    assert.equal(s.earnDay.n, M.nikita.dayNss);
    const sh = emptyMeta(); sh.shift.at = day - M.shift.fullMs;
    assert.equal(collectShift(sh, day, true).result.nss, Math.floor(M.shift.nss * 1.5));
});
