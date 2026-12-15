const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const gameUrl = process.env.GAME_URL || 'http://127.0.0.1:8099/';
const origin = new URL(gameUrl).origin;
const chapters = [
    { route: 'station', step: 'pair-result', opponent: 'mizulina', reward: 3000 },
    { route: 'margin', step: 'trim', opponent: 'cop', reward: 6000 },
    { route: 'exam', step: 'passed', opponent: 'pavel', reward: 12000 },
];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(test, message, timeout = 12000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (await test()) return; await sleep(100); }
    assert.fail(message);
}

async function restoreInOpenFinal({ context, page, press, finish, profile, store, id, gate }) {
    await page.evaluate(() => {
        window.testOnlineCount = 0;
        window.addEventListener('online', () => window.testOnlineCount++);
    });
    gate.offline = true;
    await context.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await press(finish);
    await page.locator('#final').waitFor();
    await until(() => gate.blocked > 0, 'No request attempted after winning while offline');
    let local = await profile();
    assert.equal(local.story, 3);
    assert.equal(local.usdt, 9100, 'offline victory must wait for the reward receipt');
    assert.ok(!local.bossPaid?.[3] && !local.place);
    assert.equal((await store.rewards(id))['boss:3'], undefined);
    assert.equal(await store.taken(), 0);
    gate.offline = false;
    await context.setOffline(false);
    await until(async () => (await profile()).place === 1, 'Open final did not recover when the network returned');
    assert.equal(await page.evaluate(() => window.testOnlineCount), 1);
    local = await profile();
    assert.equal(local.usdt, 21100);
    assert.equal((await store.rewards(id))['boss:3'], 12000);
    assert.equal(await store.place(id), 1);
    assert.equal(await store.taken(), 1);
    assert.match(await page.locator('#fn-text').innerText(), /№1\b/);
    console.log('PASS online', page.viewportSize().width, 'same final, balance', local.usdt, 'place', local.place);
}

async function exercise(browser, mobile, mode, modules) {
    const { handle, memoryStore, signInitData } = modules;
    const user = mobile ? 301 : 302;
    const env = { BOT_TOKEN: 'offline-only-fixture', TEST_CARDS: '0' };
    const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: user, first_name: 'Тест' }) }, env.BOT_TOKEN);
    const store = memoryStore();
    const id = String(user);
    const viewport = mobile ? { width: 320, height: 568 } : { width: 1280, height: 800 };
    const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
    const violations = [];
    const gate = { offline: false, blocked: 0 };
    let page, fault, claimFault = false, claimSeen = false, finalAttempt = false;
    const dispatch = (body, now = Date.now()) => handle(body.action, body, {
        store, env, now, fetchImpl: () => { throw Error('This fixture does not use external services'); },
    });
    try {
        await context.route('**/*', async route => {
            const req = route.request(), url = new URL(req.url());
            if (url.origin !== origin) return route.abort();
            if (url.pathname !== '/api/prize') return route.continue();
            const body = req.postDataJSON() || { action: 'counter' };
            if (gate.offline) {
                gate.blocked++;
                return route.abort('internetdisconnected');
            }
            const loss = fault && (mobile
                ? body.action === 'event' && body.event === 'boss:' + chapters[fault.chapter - 1].opponent
                : body.action === 'reward' && body.key === 'boss:' + fault.chapter);
            const loseClaim = claimFault && body.action === 'claim';
            if (loss || loseClaim) console.log('CUT', viewport.width, mode, body.action, body.event || body.key || '');
            if ((loss || loseClaim) && mode === 'request') {
                if (loss) fault.seen = true;
                if (loseClaim) claimSeen = true;
                return route.abort('internetdisconnected');
            }
            const result = await dispatch(body);
            if (loss || loseClaim) {
                // Commit completed. Keep this response in transit until the player closes the page.
                if (loss) fault.seen = true;
                if (loseClaim) claimSeen = true;
                return;
            }
            if (body.action === 'claim') finalAttempt = true;
            return route.fulfill({ status: result.status, json: result.json });
        });
        await context.addInitScript(({ initData, user, finalOnly }) => {
            window.Telegram = { WebApp: { initData, initDataUnsafe: { user: { id: user } }, isVersionAtLeast: () => false, ready() {}, expand() {} } };
            const key = 'pmb_profile:' + user;
            if (localStorage.getItem(key)) return;
            localStorage.setItem('pmb_settings', JSON.stringify({ quality: 'low', modeChosen: true, music: false, sfx: false }));
            localStorage.setItem(key, JSON.stringify({
                storyVersion: 2, story: finalOnly ? 2 : 0, beaten: finalOnly ? 2 : 0, usdt: finalOnly ? 9100 : 100,
                bossPaid: finalOnly ? { 1: 1, 2: 1 } : {}, earned: 120000, tipsOn: false, guideVersion: 2,
                phoneSceneSeen: true, chapterScenes: { arrival: true, 2: true, 3: true },
                daily: { day: 1, last: new Date().toDateString() },
            }));
        }, { initData, user, finalOnly: mode === 'online' });
        async function reopen() {
            if (page && !page.isClosed()) await page.close();
            page = await context.newPage();
            await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => window.game?.state === 'menu' && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
        }
        const profile = () => page.evaluate(id => JSON.parse(localStorage.getItem('pmb_profile:' + id)), user);
        const press = button => mobile ? button.tap() : button.click();
        await reopen();
        let wallet = 100;
        for (const [index, chapter] of chapters.entries()) {
            const n = index + 1;
            // Each run reached a saved encounter. Seed the elapsed road time, not the victory writes.
            assert.equal((await dispatch({ action: 'event', event: 'run:' + n, initData }, Date.now() - (5 - index) * 120000)).status, 200);
            if (mode === 'online' && n < 3) {
                const now = Date.now() - (5 - index) * 120000 + 90000;
                await dispatch({ action: 'event', event: 'boss:' + chapter.opponent, initData }, now);
                assert.equal((await dispatch({ action: 'reward', key: 'boss:' + n, initData }, now)).json.granted, true);
                continue;
            }
            await page.evaluate(({ chapter, n }) => {
                const d = game.profile.data;
                d.storyBoss = n;
                d.storyRouteDraft = { chapter: n, route: chapter.route, step: chapter.step, choice: null };
                game.profile.save();
            }, { chapter, n });
            await press(page.locator('#btn-play'));
            const finish = page.frameLocator('#chapter-activity').locator(n === 1 ? '#action' : '[data-action="finish"]');
            await finish.waitFor();
            if (mode === 'online') return await restoreInOpenFinal({ context, page, press, finish, profile, store, id, gate });
            fault = { chapter: n, seen: false };
            if (n === 3) claimFault = true;
            await press(finish);
            await until(() => fault.seen, 'No victory request at chapter ' + n);
            await page.waitForFunction(({ user, n }) => JSON.parse(localStorage.getItem('pmb_profile:' + user)).story === n, { user, n });
            if (mode === 'request' && (await profile()).usdt !== wallet)
                violations.push({ n, reason: 'credited before server acknowledgement', expectedBefore: wallet });
            await page.close();
            fault = null;
            wallet += chapter.reward;
            await reopen();
            async function settled() {
                const local = await profile(), rewards = await store.rewards(id), events = await store.events(id);
                return local.usdt === wallet && rewards['boss:' + n] === chapter.reward && Boolean(events['boss:' + chapter.opponent]);
            }
            try { await until(settled, 'Victory did not settle', 6500); }
            catch {
                const local = await profile();
                violations.push({ n, wallet: local.usdt, expected: wallet, rewards: await store.rewards(id), events: Object.keys(await store.events(id)) });
            }
            console.log(mode, viewport.width, 'chapter', n, 'wallet', (await profile()).usdt, 'rewards', await store.rewards(id));
        }
        if (!claimSeen) {
            await press(page.locator('.tile[data-go="chapters"]'));
            const retry = page.getByRole('button', { name: 'Проверить место' });
            if (await retry.isVisible() && await retry.isEnabled()) await press(retry);
        }
        await until(() => claimSeen, 'No first place check');
        const reserved = await store.place(id);
        claimFault = false;
        finalAttempt = false;
        await reopen();
        await until(() => finalAttempt, 'No claim retry after reopening');
        await press(page.locator('.tile[data-go="chapters"]'));
        if (await store.place(id)) await until(async () => (await profile()).place === 1, 'Assigned place was not saved');
        const finalProfile = await profile();
        const awarded = await store.place(id), taken = await store.taken();
        if (awarded !== 1 || taken !== 1 || finalProfile.place !== 1 || reserved !== (mode === 'response' ? 1 : 0))
            violations.push({ reserved, awarded, taken, savedPlace: finalProfile.place, state: finalProfile.placeClaim });
        if (awarded) assert.match(await page.locator('#chapter-place-status').innerText(), /№1\b/);
        await reopen();
        const stable = await profile();
        assert.equal(stable.usdt, finalProfile.usdt);
        assert.equal(await store.taken(), taken);
        assert.deepEqual(violations, [], 'Recovered chapter rewards and one final place: ' + JSON.stringify(violations));
        console.log('PASS', mode, viewport.width, 'balance', stable.usdt, 'place', stable.place, 'taken', taken);
    } catch (error) {
        console.error('Snapshot', mode, viewport.width, {
            rewards: await store.rewards(id), events: Object.keys(await store.events(id)), place: await store.place(id),
            claimSeen, finalAttempt, violations,
        });
        throw error;
    } finally { await context.close(); }
}

(async () => {
    const [{ handle }, { memoryStore }, { signInitData }] = await Promise.all([
        import('../api/_lib/prize.mjs'), import('../api/_lib/store.mjs'), import('../api/_lib/telegram.mjs'),
    ]);
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
    const errors = [];
    try {
        for (const [mobile, mode] of [[true, 'online'], [true, 'request'], [false, 'response'], [true, 'response'], [false, 'request']]) {
            try { await exercise(browser, mobile, mode, { handle, memoryStore, signInitData }); }
            catch (e) { errors.push(e); console.error(mode, e); }
        }
        assert.equal(errors.length, 0, 'Disconnected victories must recover');
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
