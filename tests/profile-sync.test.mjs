import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = {};
globalThis.location = { search: "" };
const { tg } = await import("../js/tg.js");
const { Profile } = await import("../js/profile.js");

function delayedProfile(t, seed) {
    let local = structuredClone(seed), cloudWrite = null, deliver;
    t.mock.method(tg, "localProfile", () => structuredClone(local));
    t.mock.method(tg, "cloudProfile", () => new Promise(resolve => { deliver = resolve; }));
    t.mock.method(tg, "saveProfile", (data, { cloud }) => {
        local = structuredClone(data);
        if (cloud) cloudWrite = structuredClone(data);
    });
    return { profile: new Profile(), deliver, local: () => local, cloudWrite: () => cloudWrite };
}

test("онлайн-вход кеширует свежий облачный профиль для следующего входа без сети", async t => {
    const run = delayedProfile(t, { t: 1, usdt: 10 });
    run.deliver({ t: 20, usdt: 120, story: 1, beaten: 1, storyVersion: 2 });
    await run.profile.ready;
    assert.equal(run.local().usdt, 120);
    assert.equal(run.local().story, 1);
    assert.equal(run.cloudWrite(), null, "чтение свежего облака не создаёт запись в облако");
});

test("поздний ответ облака сохраняет и локальную награду, и точку возврата к боссу", async t => {
    const run = delayedProfile(t, { t: 1, usdt: 10 });
    run.profile.data.storyBoss = 1;
    run.profile.data.quiz = { first: 1 };
    run.profile.gift(50);
    run.deliver({ t: 20, usdt: 120, quiz: { other: 1 } });
    await run.profile.ready;
    for (const data of [run.local(), run.cloudWrite()]) {
        assert.equal(data.usdt, 170);
        assert.equal(data.storyBoss, 1);
        assert.deepEqual(data.quiz, { first: 1, other: 1 });
        assert.ok(!data.anketa, "пустая анкета не должна выглядеть заполненной");
        assert.ok(data.t > 20);
    }
});

test("ошибка чтения Telegram не разрешает записать старую копию поверх облачной", async t => {
    const run = delayedProfile(t, { t: 10, usdt: 45 });
    run.deliver(undefined);
    await run.profile.ready;
    run.profile.gift(20);
    assert.equal(run.local().usdt, 65);
    assert.equal(run.cloudWrite(), null);
});

test("после обрыва чтение облака повторяется один раз и переносит ожидающую победу", async t => {
    let response, reads = 0, persisted, remote;
    t.mock.method(tg, "localProfile", () => ({ t: 1, usdt: 80 }));
    t.mock.method(tg, "cloudProfile", () => { reads++; return new Promise(resolve => { response = resolve; }); });
    t.mock.method(tg, "saveProfile", (data, options) => {
        persisted = structuredClone(data);
        if (options.cloud) remote = persisted;
    });
    const profile = new Profile();
    response(undefined);
    await profile.ready;
    profile.data.bossSync = { 1: { started: true, won: true } };
    profile.save();
    assert.equal(remote, undefined);
    const first = profile.retryCloud(), second = profile.retryCloud();
    assert.equal(reads, 2);
    response({ t: 2, usdt: 120 });
    await Promise.all([first, second]);
    assert.equal(remote.usdt, 120);
    assert.equal(remote.bossSync[1].won, true);
});

test("при молчащем Telegram чтение облака разблокирует локальный профиль", async t => {
    let lateReply;
    window.Telegram = { WebApp: { initData: "fixture", isVersionAtLeast: () => true,
        CloudStorage: { getItem: (_, callback) => { lateReply = callback; } } } };
    t.after(() => { delete window.Telegram; });
    const { tg: telegram } = await import("../js/tg.js?cloud-timeout");
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let outcome = "waiting";
    telegram.cloudProfile().then(value => { outcome = value; });
    t.mock.timers.tick(5000);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(outcome, undefined);
    lateReply(null, '{"usdt":999}');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(outcome, undefined);
});

test("черновик развилки сохраняет локальный выбор и пройденный на другом устройстве путь", async t => {
    const base = { t: 1, story: 1, beaten: 1, storyVersion: 2, storyBoss: 2 };
    const run = delayedProfile(t, base);
    run.profile.data.storyRouteDraft = { chapter: 2, route: 'ledger', choice: 'equity' };
    run.profile.save();
    const first = { route: 'screen', outcome: 'both' };
    run.deliver({ ...base, t: 20, storyRoutes: { 1: first } });
    await run.profile.ready;
    assert.deepEqual(run.local().storyRoutes, { 1: first });
    assert.deepEqual(run.local().storyRouteDraft, { chapter: 2, route: 'ledger', choice: 'equity' });
    assert.equal(run.local().storyBoss, 2);
});

test("завершённая в облаке глава закрывает локальный черновик и старый реванш", async t => {
    const base = { t: 1, story: 0, beaten: 0, storyVersion: 2, storyBoss: 1 };
    const run = delayedProfile(t, base);
    run.profile.data.storyRouteDraft = { chapter: 1, route: 'screen', choice: 'loss' };
    run.profile.save();
    run.deliver({ t: 20, story: 1, beaten: 1, storyVersion: 2, storyRoutes: { 1: { route: 'screen', outcome: 'both' } } });
    await run.profile.ready;
    assert.equal(run.local().storyBoss, undefined);
    assert.equal(run.local().storyRouteDraft, undefined);
    assert.equal(run.local().storyRoutes[1].outcome, 'both');
});

test("завершение одного урока на двух устройствах даёт одну награду", async t => {
    const run = delayedProfile(t, { t: 1, usdt: 10 });
    run.profile.data.learn = { done: { asset: 1 } };
    run.profile.gift(300);
    run.deliver({ t: 20, usdt: 350, learn: { done: { asset: 1 } } });
    await run.profile.ready;
    assert.equal(run.local().usdt, 350);
    assert.equal(run.cloudWrite().learn.done.asset, 1);
});

test("квитанция и золото босса сохраняются вместе, повтор после траты не меняет кошелёк", async t => {
    const run = delayedProfile(t, { t: 1, usdt: 80, bossSync: { 1: { started: true, won: true } } });
    run.deliver(null);
    await run.profile.ready;
    assert.equal(run.profile.creditBoss(1, 3000), true);
    assert.deepEqual([run.local().usdt, run.local().bossPaid[1], run.local().bossSync[1].gold], [3080, 1, 3000]);
    run.profile.data.usdt -= 500;
    assert.equal(run.profile.creditBoss(1, 3000), false);
    assert.equal(run.profile.usdt, 2580);
});

test("при более свежем облаке сохраняются победа в офлайне и уже присвоенный номер", async t => {
    const source = { t: 1, storyVersion: 2, story: 3, beaten: 3, exam: true, place: 17, left: 83,
        storyRoutes: { 3: { route: 'exam', outcome: 'skip' } }, bossSync: { 3: { started: true, won: true } } };
    const run = delayedProfile(t, source);
    run.deliver({ t: 2, usdt: 504, storyVersion: 2, story: 2, beaten: 2, placeClaim: 'retry',
        bossSync: { 3: { started: true, runAck: true } } });
    await run.profile.ready;
    const data = run.local();
    assert.equal(data.story, 3);
    assert.equal(data.place, 17);
    assert.equal(data.placeClaim, undefined);
    assert.deepEqual(data.storyRoutes[3], source.storyRoutes[3]);
    assert.deepEqual(data.bossSync[3], { started: true, runAck: true, won: true });
    assert.equal(data.usdt, 504);
});

test("параллельная оплата одного босса до чтения облака не удваивает золото", async t => {
    const run = delayedProfile(t, { t: 1, usdt: 100 });
    run.profile.data.bossPaid = { 1: 1 };
    run.profile.data.bossSync = { 1: { started: true, won: true, gold: 3000 } };
    run.profile.gift(3000);
    run.profile.earn(27);
    run.deliver({ t: 2, usdt: 2700, bossPaid: { 1: 1 }, bossSync: { 1: { won: true, rewardAck: true, gold: 3000 } } });
    await run.profile.ready;
    assert.equal(run.local().usdt, 2727);
    assert.equal(run.local().bossSync[1].rewardAck, true);
});

test("устаревшая копия с новой квитанцией переносит награду в более свежий кошелёк ровно один раз", async t => {
    const run = delayedProfile(t, { t: 2, usdt: 60, bossSync: { 1: { started: true, won: true } } });
    run.deliver({ t: 1, usdt: 3050, bossPaid: { 1: 1 }, bossSync: { 1: { rewardAck: true, gold: 3000 } } });
    await run.profile.ready;
    assert.equal(run.local().usdt, 3060);
    assert.equal(run.profile.creditBoss(1, 3000), false);
});

test("локальные очереди двух аккаунтов Telegram изолированы после переноса прежнего сохранения", t => {
    const storage = new Map([["pmb_profile", JSON.stringify({ usdt: 50 })]]);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
        getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value),
    } });
    const originalUser = tg.user;
    t.after(() => { tg.user = originalUser; delete globalThis.localStorage; });
    tg.user = { id: 11 };
    assert.equal(tg.localProfile().usdt, 50);
    tg.saveProfile({ usdt: 3050, bossSync: { 1: { won: true } } }, { cloud: false });
    tg.user = { id: 22 };
    assert.equal(tg.localProfile(), null);
    tg.saveProfile({ usdt: 10 }, { cloud: false });
    tg.user = { id: 11 };
    assert.equal(tg.localProfile().bossSync[1].won, true);
    assert.equal(tg.localProfile().usdt, 3050);
});
