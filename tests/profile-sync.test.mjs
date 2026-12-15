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
