import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CHAPTERS, FIGHTERS, STORIES } from '../js/config.js';
import { STORY_ROUTES } from '../js/story-routes.mjs';
import { bossEntry, deliverBossRewards, needsBossSync, restoreBossJournal } from '../js/boss-sync.mjs';

const source = await readFile(new URL('../js/game.js', import.meta.url), 'utf8');
function method(name, scope) {
    const start = source.search(new RegExp('^    (?:async )?' + name + '\\(', 'm'));
    const end = source.indexOf('\n    }', start) + 6;
    return Function(...Object.keys(scope), 'return ({' + source.slice(start, end) + '}).' + name)(...Object.values(scope));
}

test('завершение сохраняет победу до сети и не выдаёт золото при потере запроса', async () => {
    const save = { story: 0, beaten: 0, usdt: 0, quiz: {} };
    const snapshots = [];
    const profile = { data: save, save() { snapshots.push(structuredClone(save)); },
        chapter: () => ({ index: 0 }), beatBoss() { save.beaten = 1; this.save(); },
        gift(sum) { save.usdt += sum; this.save(); } };
    const miss = async () => ({ status: 0, error: 'network' });
    const scope = { CHAPTERS, FIGHTERS, STORIES, STORY_ROUTES, bossEntry, prize: { online: true, event: miss, reward: miss },
        $: () => ({ style: {} }), tg: { haptic() {} }, fmt: String };
    let checks = 0;
    const screen = { state: 'storyroute', profile, closeStoryRoute() {}, resetRun() {}, renderMenu() {},
        checkPrizePlace() { checks++; },
        syncBossRewards() { return deliverBossRewards(profile, scope.prize, STORIES, () => {}); },
        show() {}, playArrival() {}, storyReward() {}, audio: { play() {}, music() {} } };
    const route = STORY_ROUTES[1].routes.find(r => r.id === 'station');
    await method('completeStoryRoute', scope).call(screen, STORIES[0], { route: route.id, outcome: 'paired' });
    assert.ok(snapshots.some(s => s.exam && s.bossSync?.[1]?.won && s.bossSync[1].air), 'финал записан до отправки');
    assert.equal(checks, 1, 'место проверяется сразу, без перезапуска');
    assert.equal(save.usdt, 0, 'рубли до подтверждения сервера');
    assert.equal(save.bossPaid?.[1], undefined);
});

function player(data = {}) {
    return { data: { usdt: 100, ...data }, save() {},
        creditBoss(id, amount) {
            const d = this.data, paid = d.bossPaid ||= {};
            if (paid[id]) return false;
            paid[id] = 1;
            d.usdt += amount;
            this.save();
            return true;
        } };
}

test('завершённый эфир из прошлой сборки: доставляем только недостающее подтверждение', async () => {
    const wallet = player({ story: 3, exam: true, placeClaim: 'unverified', bossPaid: { 1: 1 },
        storyRoutes: { 1: { route: 'station', outcome: 'paired' } },
        bossSync: { 1: { started: true, runAck: true, won: true, bossAck: true, rewardAck: true } } });
    restoreBossJournal(wallet, STORIES, STORY_ROUTES);
    assert.ok(needsBossSync(wallet.data));
    const received = [];
    const api = { event: async event => {
        received.push(event);
        return received.length === 1 ? { status: 0 } : { status: 200, ok: true };
    } };
    await deliverBossRewards(wallet, api, STORIES);
    const restarted = player(structuredClone(wallet.data));
    await deliverBossRewards(restarted, api, STORIES);
    assert.deepEqual(received, ['chapter:air', 'chapter:air']);
    assert.equal(needsBossSync(restarted.data), false);
    assert.equal(restarted.data.usdt, 100);
});

for (const stage of ['event', 'reward']) for (const lost of ['request', 'response']) {
    test(`три победы, потерян ${lost} на ${stage}, повтор после перезапуска`, async () => {
        let account = player(), disconnected = true;
        const events = new Set(), rewards = {}, calls = [];
        for (const st of STORIES) Object.assign(bossEntry(account, st.id), { started: true, won: true });
        const error = { status: 0, error: 'network' };
        const api = {
            async event(name, checkTiming) {
                assert.equal(checkTiming, true);
                calls.push(name);
                if (disconnected && stage === 'event' && lost === 'request') return error;
                events.add(name);
                return disconnected && stage === 'event' ? error : { status: 200, ok: true };
            },
            async reward(key) {
                calls.push(key);
                const id = Number(key.slice(5));
                assert.ok(events.has('run:' + id) && events.has('boss:' + STORIES[id - 1].opponent));
                if (id > 1) assert.ok(rewards['boss:' + (id - 1)]);
                if (disconnected && stage === 'reward' && lost === 'request') return error;
                const granted = !rewards[key], amount = STORIES[id - 1].reward.usdt;
                rewards[key] = amount;
                return disconnected ? error : { status: 200, key, granted, amount, rewards };
            },
        };
        const flush = () => deliverBossRewards(account, api, STORIES, () => {});
        assert.deepEqual(await flush(), error);
        assert.equal(account.data.usdt, 100);
        assert.ok(needsBossSync(account.data));
        account = player(JSON.parse(JSON.stringify(account.data)));
        disconnected = false;
        assert.ok((await flush()).ok);
        assert.deepEqual([...events], ['run:1', 'boss:mizulina', 'run:2', 'boss:cop', 'run:3', 'boss:pavel']);
        assert.deepEqual(rewards, { 'boss:1': 3000, 'boss:2': 6000, 'boss:3': 12000 });
        assert.equal(account.data.usdt, 21100);
        assert.ok(!needsBossSync(account.data));
        const count = calls.length;
        await flush();
        assert.equal(calls.length, count);
        assert.equal(account.data.usdt, 21100);
    });
}

test('квитанция повтора должна содержать сумму в серверной ведомости', async () => {
    const profile = player();
    Object.assign(bossEntry(profile, 1), { started: true, won: true, runAck: true, bossAck: true });
    const response = { status: 200, key: 'boss:1', granted: false, amount: 3000, rewards: {} };
    const api = { reward: async () => response };
    const result = await deliverBossRewards(profile, api, STORIES, () => {});
    assert.equal(result.error, 'invalid_receipt');
    assert.equal(profile.data.usdt, 100);
    assert.ok(needsBossSync(profile.data));
});

test('старое прохождение подтверждается без второй выплаты, одного bossPaid недостаточно', async () => {
    const profile = player({ story: 3, bossPaid: { 1: 1, 2: 1, 3: 1 },
        storyRoutes: { 1: { route: 'station', outcome: 'paired' } } });
    restoreBossJournal(profile, STORIES, STORY_ROUTES);
    assert.deepEqual(profile.data.bossSync, { 1: { started: true, won: true } });
    const api = { event: async () => ({ status: 200, ok: true }), reward: async key =>
        ({ status: 200, key, amount: 3000, granted: false, rewards: { [key]: 3000 } }) };
    assert.ok((await deliverBossRewards(profile, api, STORIES, () => {})).ok);
    assert.equal(profile.data.usdt, 100);
    assert.equal(needsBossSync(profile.data), false);
});

test('зависший запрос сюжета и места завершается по таймеру и допускает повтор', async t => {
    const previousWindow = globalThis.window;
    globalThis.window = { Telegram: { WebApp: { initData: 'local-fixture', initDataUnsafe: { start_param: 'local' } } } };
    t.after(() => { if (previousWindow) globalThis.window = previousWindow; else delete globalThis.window; });
    const { prize } = await import('../js/prize.js');
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const signals = [];
    t.mock.method(globalThis, 'fetch', (_url, init) => new Promise((_resolve, reject) => {
        signals.push(init.signal);
        init.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }));
    const pending = [prize.event('run:1', true), prize.reward('boss:1'), prize.rewards(), prize.claim()];
    t.mock.timers.tick(14999);
    assert.ok(signals.every(signal => !signal.aborted));
    t.mock.timers.tick(1);
    assert.ok(signals.every(signal => signal.aborted));
    for (const result of await Promise.all(pending)) assert.deepEqual(result, { status: 0, error: 'timeout' });
    globalThis.fetch.mock.mockImplementation(async () => ({ status: 200, json: async () => ({ place: 17 }) }));
    assert.equal((await prize.claim()).place, 17);
});

test('последняя награда предшествует запросу места; один повтор после краткого 503 без перезагрузки', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const profile = player({ bossSync: { 3: { started: true, runAck: true, won: true, bossAck: true } } });
    let claims = 0;
    const api = { online: true, claim: async () => ++claims === 1 ? { status: 503 } : { status: 200, place: 17 } };
    const game = { profile, storyDone: true, renderPrizePlace() {}, syncBossRewards() {},
        checkPrizePlace: method('checkPrizePlace', { prize: api, needsBossSync, navigator: { onLine: true } }),
        resumePrizeSync() { return this.checkPrizePlace(); } };
    await game.checkPrizePlace();
    assert.equal(claims, 0);
    assert.equal(profile.data.placeClaim, 'waitingRewards');
    profile.creditBoss(3, 12000);
    profile.data.bossSync[3].rewardAck = true;
    const pending = game.checkPrizePlace();
    assert.equal(game.checkPrizePlace(), pending);
    await pending;
    assert.equal(claims, 1);
    t.mock.timers.tick(10000);
    await game.placeRequest;
    assert.equal(claims, 2);
    assert.equal(profile.data.place, 17);
    assert.equal(profile.data.usdt, 12100);
    t.mock.timers.tick(180000);
    await game.checkPrizePlace();
    assert.equal(claims, 2);
});

test('при замене профиля во время запроса квитанцию применяет текущий снимок', async () => {
    const account = player();
    Object.assign(bossEntry(account, 1), { started: true, runAck: true, won: true, bossAck: true });
    const receipt = { status: 200, key: 'boss:1', amount: 3000, granted: false, rewards: { 'boss:1': 3000 } };
    let finish;
    const pending = deliverBossRewards(account, { reward: () => new Promise(resolve => { finish = resolve; }) }, STORIES, () => {});
    account.data = structuredClone(account.data);
    finish(receipt);
    await pending;
    assert.ok(needsBossSync(account.data));
    assert.equal(account.data.usdt, 100);
    await deliverBossRewards(account, { reward: async () => receipt }, STORIES, () => {});
    assert.equal(account.data.usdt, 3100);
    assert.equal(needsBossSync(account.data), false);
});
