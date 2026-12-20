// node --test tests/ — юнит-тесты /api/prize (хранилище в памяти)
import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../api/_lib/prize.mjs";
import { memoryStore } from "../api/_lib/store.mjs";
import { signInitData, verifyInitData } from "../api/_lib/telegram.mjs";

const BOT = "123456:TEST-token";
const env = { BOT_TOKEN: BOT, PRIZE_MIN_STEP_SEC: "30", PRIZE_MIN_TOTAL_SEC: "120", PRIZE_TOTAL: "100", TEST_CARDS: "0" }; // тестовые +1000 Карт — в своём тесте
const T0 = 1_800_000_000_000;
const init = (id, t = T0) => signInitData({ auth_date: String(Math.floor(t / 1000)), query_id: "q", user: JSON.stringify({ id, first_name: "Игрок" }) }, BOT);
const run = (store, action, body, now) => handle(action, body, { store, env, now });
async function finish(store, id, t = T0, gap = 300_000) {
    const d = init(id, t);
    await run(store, "event", { initData: d, event: "run:1" }, t);
    await run(store, "event", { initData: d, event: "boss:pavel" }, t + gap);
    for (const key of ["boss:1", "boss:2", "boss:3"]) await store.grant(String(id), key, 1, t + gap);
    return d;
}

test("подделанный initData отклоняется", async () => {
    const store = memoryStore();
    const good = init(42);
    const forged = good.replace(encodeURIComponent('"id":42'), encodeURIComponent('"id":43'));
    assert.notEqual(forged, good);
    assert.equal(verifyInitData(forged, BOT, 0), null);
    assert.equal(verifyInitData(signInitData({ auth_date: "1", user: '{"id":1}' }, "other:token"), BOT, 0), null);
    assert.equal(verifyInitData("user=%7B%22id%22%3A1%7D&auth_date=1", BOT, 0), null);
    for (const d of [forged, "", "hash=" + "0".repeat(64)]) {
        assert.equal((await run(store, "event", { initData: d, event: "run:1" }, T0)).status, 401);
        assert.equal((await run(store, "claim", { initData: d }, T0 + 300_000)).status, 401);
    }
    assert.equal((await run(store, "counter", {}, T0)).json.taken, 0);
});

test("просроченный initData отклоняется", async () => {
    const r = await run(memoryStore(), "event", { initData: init(1, T0), event: "run:1" }, T0 + 2 * 86400_000);
    assert.equal(r.status, 401);
});

test("повторная заявка — то же место, счётчик не растёт", async () => {
    const store = memoryStore();
    const a = await finish(store, 1), b = await finish(store, 2);
    const t = T0 + 300_000;
    const r1 = await run(store, "claim", { initData: a }, t);
    const r2 = await run(store, "claim", { initData: a }, t + 1000);
    const r3 = await run(store, "claim", { initData: b }, t + 2000);
    const r4 = await run(store, "claim", { initData: a }, t + 3000);
    assert.equal(r1.json.place, 1); assert.equal(r2.json.place, 1); assert.equal(r4.json.place, 1);
    assert.equal(r3.json.place, 2);
    assert.equal(r1.json.left, 99);
    const c = await run(store, "counter", { initData: a }, t);
    assert.deepEqual([c.json.taken, c.json.left, c.json.place], [2, 98, 1]);
});

test("неполная цепочка и слишком быстрое прохождение отклоняются", async () => {
    const store = memoryStore();
    const d = init(7);
    assert.equal((await run(store, "claim", { initData: d }, T0)).json.reason, "missing:run:1");
    await run(store, "event", { initData: d, event: "run:1" }, T0);
    let r = await run(store, "claim", { initData: d }, T0 + 500_000);
    assert.equal(r.status, 403); assert.equal(r.json.reason, "missing:boss:pavel");
    const fast = init(8);
    await run(store, "event", { initData: fast, event: "run:1" }, T0);
    await run(store, "event", { initData: fast, event: "boss:pavel" }, T0 + 40_000); // 40 с < 120 с
    r = await run(store, "claim", { initData: fast }, T0 + 50_000);
    assert.equal(r.status, 403); assert.equal(r.json.reason, "too_fast:total");
    // порядок: босс раньше старта — тоже нет
    const rev = init(9);
    await run(store, "event", { initData: rev, event: "boss:pavel" }, T0);
    await run(store, "event", { initData: rev, event: "run:1" }, T0 + 300_000);
    assert.equal((await run(store, "claim", { initData: rev }, T0 + 400_000)).status, 403);
    assert.equal((await run(store, "event", { initData: d, event: "storyOk=99" }, T0)).status, 400);
    assert.equal((await run(store, "counter", {}, T0)).json.taken, 0);
});

test("повтор события не сдвигает первую метку времени", async () => {
    const store = memoryStore();
    const d = await finish(store, 5, T0, 300_000);
    await run(store, "event", { initData: d, event: "run:1" }, T0 + 190_000); // попытка «перезапустить» старт
    assert.equal((await run(store, "claim", { initData: d }, T0 + 300_000)).json.place, 1);
});

test("повтор после обрыва ждёт серверного времени до записи события", async () => {
    const store = memoryStore(), id = 79, initData = init(id);
    const config = { ...env, PRIZE_CHAIN: "run:1,boss:mizulina,boss:pavel" };
    const record = (event, elapsed) => handle("event", { initData, event, checkTiming: true },
        { store, env: config, now: T0 + elapsed });
    const events = () => store.events(String(id));
    const missing = await record("boss:pavel", 0);
    assert.equal(missing.status, 409);
    assert.equal(missing.json.reason, "missing:boss:mizulina");
    assert.ok(!(await events())["boss:pavel"]);
    assert.equal((await record("run:1", 0)).status, 200);
    const early = await record("boss:mizulina", 10_000);
    assert.equal(early.json.retryAfterMs, 20_000);
    assert.ok(!(await events())["boss:mizulina"]);
    assert.equal((await record("boss:mizulina", 30_000)).status, 200);
    const total = await record("boss:pavel", 60_000);
    assert.equal(total.status, 409);
    assert.equal(total.json.retryAfterMs, 60_000);
    assert.ok(!(await events())["boss:pavel"]);
    await record("boss:pavel", 120_000);
    await record("boss:pavel", 130_000);
    assert.equal((await events())["boss:pavel"], T0 + 120_000);
});

test("сервер сообщает, когда можно повторить слишком раннюю выплату", async () => {
    const store = memoryStore(), initData = init(78);
    await run(store, "event", { initData, event: "run:1" }, T0);
    const reward = await run(store, "reward", { initData, key: "boss:1" }, T0 + 1000);
    assert.equal(reward.status, 403);
    assert.equal(reward.json.retryAfterMs, 29_000);
    assert.deepEqual(await store.rewards("78"), {});
});

test("три победы из очереди без сети восстанавливают строгую цепочку и одно место", async () => {
    const { deliverBossRewards } = await import("../js/boss-sync.mjs");
    const id = "81", initData = init(81), store = memoryStore();
    const stories = ["mizulina", "cop", "pavel"].map((opponent, i) => ({ id: i + 1, opponent }));
    const chain = stories.flatMap(s => ["run:" + s.id, "boss:" + s.opponent]);
    const config = { ...env, PRIZE_CHAIN: chain.join(","), PRIZE_MIN_TOTAL_SEC: "300" };
    let now = T0;
    const send = async (action, data = {}) => {
        const { status, json } = await handle(action, { ...data, initData }, { store, env: config, now });
        return { status, ...json };
    };
    const wallet = { data: { usdt: 0, bossPaid: {}, bossSync: {} }, save() {},
        creditBoss(id, amount) {
            if (this.data.bossPaid[id]) return false;
            this.data.bossPaid[id] = 1;
            this.data.usdt += amount;
            return true;
        } };
    for (const story of stories) wallet.data.bossSync[story.id] = { started: true, won: true };
    const api = { event: (event, checkTiming) => send("event", { event, checkTiming }),
        reward: key => send("reward", { key }) };
    let result;
    for (let attempt = 0; attempt < 12; attempt++) {
        result = await deliverBossRewards(wallet, api, stories, () => {});
        if (result.ok) break;
        assert.ok(result.retryAfterMs > 0);
        assert.equal((await send("claim")).status, 403);
        now += result.retryAfterMs; // Имитируем прошедшее на сервере время.
    }
    assert.ok(result.ok);
    assert.equal(wallet.data.usdt, 21000);
    assert.deepEqual(await store.rewards(id), { "boss:1": 3000, "boss:2": 6000, "boss:3": 12000 });
    const stamps = await store.events(id);
    for (let i = 1; i < chain.length; i++) assert.ok(stamps[chain[i]] - stamps[chain[i - 1]] >= 30_000);
    assert.ok(stamps["boss:pavel"] - stamps["run:1"] >= 300_000);
    assert.equal((await send("claim")).place, 1);
    assert.equal((await send("claim")).place, 1);
    assert.equal(await store.taken(), 1);
});

test("эфир с Павлом: одна победа, одна выплата и одно место даже после потери ответа", async () => {
    const store = memoryStore(), initData = init(812);
    const request = (action, data = {}, elapsed = 45000) => run(store, action, { initData, ...data }, T0 + elapsed);
    await request("event", { event: "run:1" }, 0);
    await request("event", { event: "boss:mizulina" });
    assert.equal((await request("event", { event: "chapter:air" })).status, 403, "сначала нужна серверная выплата");
    const grant = await request("reward", { key: "boss:1" });
    assert.equal(grant.json.amount, 3000);
    assert.equal((await request("claim")).status, 403, "первый босс без финала эфира недостаточен");
    assert.equal((await request("event", { event: "chapter:air" })).status, 200);
    const places = await Promise.all([request("claim"), request("claim"), request("claim")]);
    assert.deepEqual(places.map(r => r.json.place), [1, 1, 1]);
    assert.equal(await store.taken(), 1);
    assert.deepEqual(await store.rewards("812"), { "boss:1": 3000 });
    assert.equal((await request("meta")).json.nss, 0);
    assert.equal((await request("counter")).json.place, 1);
});

test("сотня разобрана → soldOut без места", async () => {
    const store = memoryStore();
    const small = { ...env, PRIZE_TOTAL: "2" };
    for (const id of [1, 2, 3]) {
        const d = await finish(store, id);
        const r = await handle("claim", { initData: d }, { store, env: small, now: T0 + 300_000 });
        if (id < 3) assert.equal(r.json.place, id); else { assert.equal(r.json.place, 0); assert.equal(r.json.soldOut, true); assert.equal(r.json.left, 0); }
    }
});

test("награды босса и табличек — один раз, сумма с сервера", async () => {
    const store = memoryStore(), d = init(77);
    assert.equal((await run(store, "reward", { initData: d, key: "boss:1" }, T0)).status, 403); // без забега
    await run(store, "event", { initData: d, event: "run:1" }, T0);
    assert.equal((await run(store, "reward", { initData: d, key: "boss:1" }, T0 + 5_000)).status, 403); // слишком быстро
    const a = await run(store, "reward", { initData: d, key: "boss:1", amount: 999999 }, T0 + 60_000);
    assert.deepEqual([a.status, a.json.amount, a.json.granted], [200, 3000, true]);
    const b = await run(store, "reward", { initData: d, key: "boss:1" }, T0 + 70_000);
    assert.equal(b.json.granted, false);
    await run(store, "event", { initData: d, event: "run:3" }, T0);
    assert.equal((await run(store, "reward", { initData: d, key: "boss:3" }, T0 + 60_000)).json.reason, "missing:boss:2"); // главы только по порядку
    await store.grant("77", "boss:2", 6000, T0);
    const c = await run(store, "reward", { initData: d, key: "boss:3" }, T0 + 60_000);
    assert.deepEqual([c.json.amount, c.json.granted], [12000, true]);
    assert.equal((await run(store, "reward", { initData: d, key: "boss:3" }, T0 + 90_000)).json.granted, false);
    assert.equal((await run(store, "reward", { initData: d, key: "sign:2.1" }, T0 + 60_000)).status, 403); // табличка главы, которую не начинал
    assert.equal((await run(store, "reward", { initData: d, key: "sign:1.4" }, T0 + 1_000)).status, 403); // сразу после старта — рано
    const s1 = await run(store, "reward", { initData: d, key: "sign:1.4" }, T0 + 10_000);
    assert.deepEqual([s1.json.amount, s1.json.granted], [250, true]);
    assert.equal((await run(store, "reward", { initData: d, key: "sign:1.4" }, T0 + 20_000)).json.granted, false);
    assert.equal((await run(store, "reward", { initData: d, key: "boss:9" }, T0)).status, 400);
    assert.equal((await run(store, "reward", { initData: "x", key: "boss:1" }, T0)).status, 401);
    assert.deepEqual((await run(store, "rewards", { initData: d }, T0)).json.rewards, { "boss:1": 3000, "boss:2": 6000, "boss:3": 12000, "sign:1.4": 250 });
});

// ---- «Карта» ----
test("карты: не больше 2 за забег, только после старта и не быстрее лимитов", async () => {
    const store = memoryStore(), d = init(7);
    assert.equal((await run(store, "card", { initData: d, runId: "nosuchrun1" }, T0)).json.error, "no_run");
    const { runId } = (await run(store, "cardrun", { initData: d }, T0)).json;
    assert.equal((await run(store, "card", { initData: d, runId }, T0 + 10_000)).json.error, "too_fast");
    assert.equal((await run(store, "card", { initData: d, runId }, T0 + 45_000)).json.cards, 1);
    assert.equal((await run(store, "card", { initData: d, runId }, T0 + 50_000)).json.error, "too_fast");
    assert.equal((await run(store, "card", { initData: d, runId }, T0 + 80_000)).json.cards, 2);
    assert.equal((await run(store, "card", { initData: d, runId }, T0 + 200_000)).json.error, "run_limit");
    assert.equal((await run(store, "card", { initData: init(8), runId }, T0 + 200_000)).json.error, "no_run"); // чужой забег
    assert.equal((await run(store, "cards", { initData: d }, T0)).json.cards, 2);
});
test("карты: покупка по серверной цене, без ухода в минус", async () => {
    const store = memoryStore(), d = init(9);
    for (let i = 0; i < 3; i++) {
        const { runId } = (await run(store, "cardrun", { initData: d }, T0 + i * 1e6)).json;
        await run(store, "card", { initData: d, runId }, T0 + i * 1e6 + 45_000);
        await run(store, "card", { initData: d, runId }, T0 + i * 1e6 + 80_000);
    }
    assert.equal((await run(store, "cardbuy", { initData: d, item: "dash" }, T0)).status, 402);
    const r = await run(store, "cardbuy", { initData: d, item: "x2run", price: 0 }, T0);
    assert.equal(r.json.price, 5); assert.equal(r.json.cards, 1);
    assert.equal((await run(store, "cardbuy", { initData: d, item: "usdt" }, T0)).status, 400);
});

test("карты из кейсов: по умолчанию casecard закрыт (403), с ALLOW_LEGACY_CASECARD=1 работают лимиты", async () => {
    const store = memoryStore(), d = init(11);
    const legacy = (body, t = T0) => handle("casecard", { initData: d, ...body }, { store, env: { ...env, ALLOW_LEGACY_CASECARD: "1" }, now: t });
    assert.equal((await run(store, "casecard", { initData: d, caseId: "merchant", openId: "open0000" }, T0)).status, 403);
    const a = await legacy({ caseId: "merchant", openId: "open0001", n: 9 }, T0);
    assert.deepEqual([a.json.n, a.json.cards], [1, 1]);
    assert.equal((await legacy({ caseId: "merchant", openId: "open0001" }, T0)).json.error, "dup");
    const b = await legacy({ caseId: "conqueror", openId: "open0002", n: 3 }, T0);
    assert.deepEqual([b.json.n, b.json.cards], [3, 4]);
    assert.equal((await legacy({ caseId: "conqueror", openId: "open0003", n: 0 }, T0)).json.n, 2);
    assert.equal((await legacy({ caseId: "envelope", openId: "open0004" }, T0)).status, 400);
    for (let i = 5; i < 7; i++) await legacy({ caseId: "merchant", openId: "open000" + i }, T0);
    assert.equal((await legacy({ caseId: "merchant", openId: "open0009" }, T0)).json.error, "day_limit");
    assert.equal((await legacy({ caseId: "merchant", openId: "open0010" }, T0 + 86_400_000)).json.ok, true);
});

test("перки за карты: cardbuy кладёт на сервер, cardrun списывает по одному", async () => {
    const store = memoryStore(), d = init(12);
    await store.caseCardGrant("12", "seed0001", 30, "d", 99);
    assert.equal((await run(store, "cardbuy", { initData: d, item: "dash" }, T0)).json.perks.dash, 1);
    await run(store, "cardbuy", { initData: d, item: "x2run" }, T0);
    await run(store, "cardbuy", { initData: d, item: "x2run" }, T0);
    const r1 = (await run(store, "cardrun", { initData: d }, T0)).json;
    assert.deepEqual(r1.perks.sort(), ["dash", "x2run"]);
    assert.deepEqual((await run(store, "cardrun", { initData: d }, T0 + 1000)).json.perks, ["x2run"]);
    assert.deepEqual((await run(store, "cardrun", { initData: d }, T0 + 2000)).json.perks, []);
});

test("эксклюзивный герой за 250 карт: покупка навсегда, второй раз не списывает, в забег не тратится", async () => {
    const store = memoryStore(), d = init(13);
    await store.caseCardGrant("13", "seed0002", 200, "d", 99);
    assert.equal((await run(store, "cardbuy", { initData: d, item: "hero_dima" }, T0)).status, 402); // 200 < 250
    await store.caseCardGrant("13", "seed0003", 350, "d", 99);
    const buys = await Promise.all([1, 2].map(() => run(store, "cardbuy", { initData: d, item: "hero_dima" }, T0)));
    assert.ok(buys.every(buy => buy.status === 200 && buy.json.cards === 300));
    assert.deepEqual(buys.map(buy => buy.json.price).sort((a, b) => a - b), [0, 250]);
    const again = await run(store, "cardbuy", { initData: d, item: "hero_dima" }, T0);
    assert.equal(again.json.owned, true); assert.equal(again.json.cards, 300); // повторно — бесплатно, не списано
    const r = (await run(store, "cardrun", { initData: d }, T0)).json;
    assert.deepEqual(r.perks, []); assert.deepEqual(r.heroes, ["dima"]); // герой не «расходуется» забегом
    assert.deepEqual((await run(store, "cards", { initData: d }, T0)).json.heroes, ["dima"]);
});

// ---- рейтинг ----
test("рейтинг: только забег — лучший результат, очки считает сервер, подозрительное не принимается", async () => {
    const store = memoryStore(), a = init(101), b = init(102);
    const rs = (who, runId, distance, usdt, t) => run(store, "runscore", { initData: who, runId, distance, usdt }, t);
    const ra = (await run(store, "cardrun", { initData: a }, T0)).json.runId;
    const ok = await rs(a, ra, 1200, 150, T0 + 60_000);
    assert.equal(ok.status, 200); assert.equal(ok.json.score, 2700); assert.equal(ok.json.best, 2700); // 150 × 10 + 1200
    assert.equal((await rs(a, ra, 500, 10, T0 + 70_000)).json.best, 2700); // хуже — лучший не меняется
    assert.equal((await rs(a, ra, 5000, 10, T0 + 61_000)).json.error, "implausible"); // за 61 с столько не пробежать
    assert.equal((await rs(a, ra, 1000, 5000, T0 + 60_000)).json.error, "implausible"); // столько USDT на 1000 м не собрать
    assert.equal((await rs(a, "zzzzzzzz", 100, 1, T0 + 60_000)).json.error, "no_run"); // чужой или выдуманный забег
    assert.equal((await rs(a, "x", 100, 1, T0 + 60_000)).status, 400);
    const ra2 = (await run(store, "cardrun", { initData: a }, T0 + 100_000)).json.runId;
    assert.equal((await rs(a, ra2, 50, 1, T0 + 105_000)).json.error, "too_fast"); // меньше 10 с — не считаем
    assert.equal((await rs(a, ra2, 150, 2, T0 + 112_000)).status, 200); // 12 с — уже считаем
    const rb = (await run(store, "cardrun", { initData: b }, T0)).json.runId;
    assert.equal((await rs(b, rb, 2000, 300, T0 + 80_000)).json.best, 5000);
    // карты, боссы, задания — в рейтинг не идут
    const rc = (await run(store, "cardrun", { initData: a }, T0 + 200_000)).json.runId;
    await run(store, "card", { initData: a, runId: rc }, T0 + 245_000);
    assert.equal((await run(store, "task", { initData: a, task: "anketa" }, T0)).json.points, 0);
    assert.equal((await run(store, "task", { initData: a, task: "usdt" }, T0)).status, 400);
    await run(store, "event", { initData: b, event: "run:1" }, T0);
    await run(store, "reward", { initData: b, key: "boss:1" }, T0 + 60_000);
    const r = (await run(store, "top", { initData: a }, T0 + 300_000)).json;
    assert.deepEqual(r.top.map((x) => [x.id, x.score]), [["102", 5000], ["101", 2700]]);
    assert.equal(r.me.rank, 2); assert.equal(r.me.score, 2700); assert.deepEqual(r.me.done, ["anketa"]);
    assert.equal(r.top[0].name, "Игрок");
    // новичок без забега — вне таблицы, место 0
    assert.equal((await run(store, "top", { initData: init(103) }, T0)).json.me.rank, 0);
});

// ---- заявка на разбор ----
test("заявка: сохраняется в outbox и уходит в чат менеджеров; при 429 Telegram не теряется и досылается через drainLeads", async () => {
    const { drainLeads } = await import("../api/_lib/leads.mjs");
    const store = memoryStore(), d = init(201), sent = [];
    const tgOk = async (url, o) => { sent.push({ url, body: JSON.parse(o.body) }); return { json: async () => ({ ok: true }) }; };
    const tg429 = async () => ({ status: 429, json: async () => ({ ok: false, error_code: 429, parameters: { retry_after: 5 } }) });
    const envL = { ...env, LEADS_CHAT_ID: "-100123", LEADS_COOLDOWN_SEC: "600" };
    const ap = (body, now, f) => handle("apply", { initData: d, ...body }, { store, env: envL, now, fetchImpl: f });
    assert.equal((await run(store, "task", { initData: d, task: "razbor" }, T0)).status, 400); // кнопкой очки не получить
    assert.equal((await handle("apply", { initData: d, contact: "@x" }, { store, env, now: T0, fetchImpl: tgOk })).status, 503); // чат не задан
    assert.equal((await ap({ contact: "" }, T0, tgOk)).status, 400);
    // При 429 от Telegram заявка НЕ теряется: сохраняется в очереди и отдаёт 200 queued:true
    const q = await ap({ contact: "@queued_lead" }, T0, tg429);
    assert.equal(q.status, 200); assert.equal(q.json.queued, true);
    assert.equal(await store.leadQueueLen(), 1);
    // Повторный 429 при разборе очереди возвращает заявку в голову без потерь
    const drFail = await drainLeads({ store, env: envL, fetchImpl: tg429 });
    assert.equal(drFail.drained, 0); assert.equal(drFail.requeued, 1); assert.equal(await store.leadQueueLen(), 1);
    // Как только Telegram отпускает — drainLeads доставляет её менеджерам
    const drOk = await drainLeads({ store, env: envL, fetchImpl: tgOk });
    assert.equal(drOk.drained, 1); assert.equal(sent.length, 1); assert.match(sent[0].body.text, /@queued_lead/);
    // После истечения кулдауна новая заявка доставляется сразу
    const ok = await ap({ contact: "@igrok", note: "<b>вечером</b>", anketa: [["Доход", "до 50к"]], phrases: ["Законно"], code: "N1" }, T0 + 700_000, tgOk);
    assert.equal(ok.status, 200); assert.equal(ok.json.points, 0); assert.equal(ok.json.queued, undefined);
    assert.equal(sent[1].body.chat_id, "-100123");
    assert.match(sent[1].body.text, /@igrok/); assert.match(sent[1].body.text, /&lt;b&gt;вечером/); assert.match(sent[1].body.text, /Доход — до 50к/);
    assert.equal((await ap({ contact: "@igrok" }, T0 + 760_000, tgOk)).status, 429); // спам — не чаще раза в 10 мин
    const again = await ap({ contact: "@igrok" }, T0 + 1_400_000, tgOk);
    assert.equal(again.status, 200); assert.equal(again.json.points, 0); // вторая заявка тоже доходит
});

test("рейтинг: награды, выданные до рейтинга забегов, в таблицу не попадают", async () => {
    const store = memoryStore(), d = init(301);
    await store.grant("301", "boss:1", 3000, T0); await store.grant("301", "sign:1.2", 250, T0);
    const a = (await run(store, "top", { initData: d }, T0 + 1000)).json;
    assert.equal(a.me.score, 0); assert.equal(a.me.rank, 0);
});

// ---- проверка действий: подписка на канал и приглашения (verify.mjs) ----
const initRef = (id, ref, t = T0) => signInitData({ auth_date: String(Math.floor(t / 1000)), user: JSON.stringify({ id, first_name: "Друг" }), ...(ref ? { start_param: ref } : {}) }, BOT);

test("подписка: бот спрашивает Telegram с кэшем; подписан — очки один раз, не подписан — кэш 45с, бот не админ — 503", async () => {
    const store = memoryStore(), d = init(401), asked = [];
    const tg = (status, ok = true) => async (url, o) => { asked.push({ url, body: JSON.parse(o.body) }); return { json: async () => (ok ? { ok: true, result: { status } } : { ok: false, description: "Bad Request: member list is inaccessible" }) }; };
    const sub = (f, now = T0) => handle("subcheck", { initData: d }, { store, env, now, fetchImpl: f });
    const no = await sub(tg("left"), T0);
    assert.equal(no.status, 200); assert.equal(no.json.subscribed, false); assert.equal(no.json.points, 0);
    assert.match(asked[0].url, /\/getChatMember$/); assert.equal(asked[0].body.chat_id, "@Nesuschiystore"); assert.equal(asked[0].body.user_id, 401);
    // В пределах 45с ответ отдаётся из кэша без нового удара в Telegram
    const noCached = await sub(tg("member"), T0 + 10_000);
    assert.equal(noCached.json.subscribed, false); assert.equal(noCached.json.cached, true); assert.equal(asked.length, 1);
    // После 45с снова опрашиваем Telegram: бот не админ — 503 без утечки сырой строки description
    const errRes = await sub(tg("x", false), T0 + 50_000);
    assert.equal(errRes.status, 503); assert.equal(errRes.json.reason, undefined);
    const yes = await sub(tg("member"), T0 + 50_000);
    assert.equal(yes.json.subscribed, true); assert.equal(yes.json.points, 0);
    // Положительный результат кэшируется на 24 ч
    const yes2 = await sub(tg("administrator"), T0 + 100_000);
    assert.equal(yes2.json.subscribed, true); assert.equal(yes2.json.cached, true);
    assert.equal((await run(store, "task", { initData: d, task: "store" }, T0)).status, 400); // кнопкой не засчитать
    assert.equal((await run(store, "task", { initData: d, task: "invite" }, T0)).status, 400);
});

test("приглашение: засчитывается, когда новичок открыл игру по ссылке; старый игрок, сам себя и повтор — нет", async () => {
    const store = memoryStore(), getMe = async () => ({ json: async () => ({ ok: true, result: { username: "p2p_game_bot" } }) });
    const refs = (id) => handle("refs", { initData: init(id) }, { store, env, now: T0, fetchImpl: getMe });
    const r0 = await refs(501);
    assert.equal(r0.json.invited, 0); assert.equal(r0.json.link, "https://t.me/p2p_game_bot?startapp=ref_501");
    await run(store, "event", { initData: initRef(502, "ref_501"), event: "run:1" }, T0); // новичок пришёл по ссылке
    await run(store, "rewards", { initData: initRef(502, "ref_501") }, T0 + 1000); // повторные запросы с той же ссылкой — не считаются
    await run(store, "event", { initData: init(503), event: "run:1" }, T0); // старый игрок…
    await run(store, "rewards", { initData: initRef(503, "ref_501") }, T0 + 5000); // …потом открыл по ссылке — не считается
    await run(store, "rewards", { initData: initRef(501, "ref_501") }, T0); // сам себя — нет
    await run(store, "rewards", { initData: initRef(504, "ref_999") }, T0); // другой друг
    await run(store, "rewards", { initData: initRef(504, "ref_501") }, T0 + 1000); // уже засчитан другому — не переходит
    const r1 = await refs(501);
    assert.equal(r1.json.invited, 1); assert.equal(r1.json.points, 0); // друг засчитан, очков в рейтинг нет
    assert.equal((await refs(501)).json.points, 0); // очки за «Позвать друга» — один раз
    assert.equal((await refs(999)).json.invited, 1);
    const own = await handle("refs", { initData: init(505) }, { store, env: { ...env, INVITE_LINK: "https://t.me/p2p_game_bot/play" }, now: T0, fetchImpl: getMe });
    assert.equal(own.json.link, "https://t.me/p2p_game_bot/play?startapp=ref_505");
});

test("рейтинг: фото профиля из Telegram — в таблице; не с доменов Telegram — без фото", async () => {
    const store = memoryStore();
    const withPhoto = (id, photo_url) => signInitData({ auth_date: String(Math.floor(T0 / 1000)), user: JSON.stringify({ id, first_name: "Фото", photo_url }) }, BOT);
    const a = withPhoto(601, "https://t.me/i/userpic/320/abc.jpg"), b = withPhoto(602, "javascript:alert(1)");
    for (const who of [a, b]) { // в таблицу — после забега
        const runId = (await run(store, "cardrun", { initData: who }, T0)).json.runId;
        await run(store, "runscore", { initData: who, runId, distance: 600, usdt: 20 }, T0 + 40_000);
    }
    const top = (await run(store, "top", { initData: a }, T0 + 41_000)).json.top;
    assert.equal(top.find((x) => x.id === "601").photo, "https://t.me/i/userpic/320/abc.jpg");
    assert.equal(top.find((x) => x.id === "602").photo, "");
});

test("тестовые Карты: каждому один раз при проверке баланса или старте забега", async () => {
    const store = memoryStore(), d = init(77);
    const t = { ...env, TEST_CARDS: "1000" };
    assert.equal((await handle("cards", { initData: d }, { store, env: t, now: T0 })).json.cards, 1000);
    assert.equal((await handle("cardrun", { initData: d }, { store, env: t, now: T0 + 1000 })).json.cards, 1000); // второй раз не даём
    assert.equal((await handle("cards", { initData: init(78) }, { store, env, now: T0 })).json.cards, 0); // TEST_CARDS=0 — выключено
});

test("приз сотни: события с телефона без пройденных боссов места не дают", async () => {
    const store = memoryStore(), d = init(801);
    await run(store, "event", { initData: d, event: "run:1" }, T0);
    await run(store, "event", { initData: d, event: "boss:pavel" }, T0 + 400_000);
    const r = await run(store, "claim", { initData: d }, T0 + 401_000);
    assert.equal(r.status, 403);
    assert.equal(r.json.reason, "missing:boss:1");
    assert.equal(await store.taken(), 0);
});

test("один активный забег: новый отменяет старый, Карты не копятся параллельно", async () => {
    const store = memoryStore(), d = init(802);
    const a = (await run(store, "cardrun", { initData: d }, T0)).json.runId;
    const b = (await run(store, "cardrun", { initData: d }, T0 + 1)).json.runId;
    assert.equal((await run(store, "card", { initData: d, runId: a }, T0 + 20_000)).json.error, "no_run");
    assert.equal((await run(store, "card", { initData: d, runId: b }, T0 + 20_000)).status, 200);
    assert.equal((await run(store, "runscore", { initData: d, runId: a, distance: 300, usdt: 0 }, T0 + 30_000)).json.error, "no_run");
});

test("Карты за забеги: не больше суточного лимита", async () => {
    const store = memoryStore(), d = init(803);
    const ctx = { store, env: { ...env, TEST_CARDS: "0", CARDS_DAILY: "3", CARDS_FIRST_SEC: "0", CARDS_GAP_SEC: "0" } };
    let got = 0;
    for (let i = 0; i < 4; i++) {
        const t = T0 + i * 1000, runId = (await handle("cardrun", { initData: d }, { ...ctx, now: t })).json.runId;
        for (let k = 0; k < 2; k++) if ((await handle("card", { initData: d, runId }, { ...ctx, now: t + 1 + k })).status === 200) got++;
    }
    assert.equal(got, 3);
});

test("служебные имена не считаются товарами и кейсами", async () => {
    const store = memoryStore(), d = init(804);
    for (const bad of ["constructor", "__proto__", "toString"]) {
        assert.equal((await run(store, "cardbuy", { initData: d, item: bad }, T0)).status, 400);
        assert.equal((await handle("casecard", { initData: d, caseId: bad, openId: "abcdef1" }, { store, env: { ...env, ALLOW_LEGACY_CASECARD: "1" }, now: T0 })).status, 400);
        assert.equal((await run(store, "caseopen", { initData: d, caseId: bad, openId: "abcdef2" }, T0)).status, 400);
        assert.equal((await run(store, "task", { initData: d, task: bad }, T0)).status, 400);
    }
});

test("второй раунд тестовых Карт: на сервере новый ключ, каждому один раз", async () => {
    const calls = [], store = (await import("../api/_lib/store.mjs")).redisStore("https://r.test", "t", async (u, o) => { calls.push(JSON.parse(o.body)); return { json: async () => ({ result: 1 }) }; });
    assert.equal(await store.cardTestOnce("5", 1000), true);
    assert.deepEqual(calls[0], ["HSETNX", "p2p:cardtest2", "5", "1000"]);
    const mem = memoryStore();
    assert.equal(await mem.cardTestOnce("5", 1000), true);
    assert.equal(await mem.cardTestOnce("5", 1000), false);
    assert.equal(await mem.cardBalance("5"), 1000);
});

test("вкладка друзей: только связи по приглашениям, по очкам; без забега в таблицу не попадает", async () => {
    const store = memoryStore();
    await store.lbBest("201", 900, "Я");
    await store.lbBest("202", 1500, "Позвал меня");
    await store.lbBest("203", 300, "Позвал я");
    await store.lbBest("204", 9000, "Чужой");
    await store.refAdd("202", "201");
    await store.refAdd("201", "203");
    await store.refAdd("201", "205"); // ещё не бегал
    const { friends, top } = (await run(store, "top", { initData: init(201) }, T0)).json;
    assert.deepEqual(friends.map((x) => [x.id, x.score, x.rank]), [["202", 1500, 1], ["201", 900, 2], ["203", 300, 3]]);
    assert.equal(top[0].id, "204");
    assert.deepEqual((await run(store, "top", { initData: init(206) }, T0)).json.friends, []);
});

test("события «Тренажёра» сохраняются, чужие префиксы — нет; знания попадают в заявку", async () => {
    const store = memoryStore(), d = init(42);
    assert.equal((await run(store, "event", { initData: d, event: "learn:g-arb" }, T0)).status, 200);
    assert.equal((await run(store, "event", { initData: d, event: "hack:g-arb" }, T0)).status, 400);
    assert.ok((await store.events("42"))["learn:g-arb"]);
    const { leadText } = await import("../api/_lib/leads.mjs");
    assert.match(leadText({ id: 42, user: { first_name: "Игрок" } }, { contact: "@x", knowledge: "Трейдер, пройдено 5 из 11" }), /Знания \(Тренажёр\):<\/b> Трейдер, пройдено 5 из 11/);
});
