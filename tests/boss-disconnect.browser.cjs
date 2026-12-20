const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const gameUrl = process.env.GAME_URL || 'http://127.0.0.1:8099/';
const origin = new URL(gameUrl).origin;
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
    const status = page.frameLocator('#chapter-activity').locator('#station-prize');
    await status.waitFor();
    await until(() => gate.blocked > 0, 'No request attempted after winning while offline');
    let local = await profile();
    assert.equal(local.story, 1);
    assert.ok(local.exam && local.bossSync[1].air);
    assert.equal(local.usdt, 100, 'offline victory must wait for the reward receipt');
    assert.ok(!local.bossPaid?.[1] && !local.place);
    assert.deepEqual(await store.rewards(id), {});
    assert.equal(await store.taken(), 0);
    gate.offline = false;
    await context.setOffline(false);
    await until(async () => (await profile()).place === 1, 'Open final did not recover when the network returned');
    assert.equal(await page.evaluate(() => window.testOnlineCount), 1);
    local = await profile();
    assert.equal(local.usdt, 3100);
    assert.deepEqual(await store.rewards(id), { 'boss:1': 3000 });
    assert.equal(await store.place(id), 1);
    assert.equal(await store.taken(), 1);
    await status.filter({ hasText: '№1' }).waitFor();
    console.log('PASS online', page.viewportSize().width, 'same final, balance', local.usdt, 'place', local.place);
}

async function submitForm(page, press, first) {
    const form = page.locator('#pmb-anketa');
    const next = () => press(form.locator('[data-next]'));
    await next();
    await form.locator('#wz-name-in').fill('Тест');
    await next();
    await form.locator('#wz-phone-in').fill('+79000000000');
    await next();
    await press(form.locator('[data-cap="0"]'));
    await press(form.locator('[data-exp="0"]'));
    await press(form.locator('[data-submit]'));
    const reward = form.locator('.wz-done .wz-reward');
    await reward.waitFor();
    assert.match(await reward.innerText(), first ? /\+2\s?500 NSS/ : /уже начислен/i);
    assert.equal(await page.evaluate(() => game.hub.meta.nss), 2500);
    await press(form.locator('[data-finish]'));
}

async function exercise(browser, mobile, mode, modules) {
    const { handle, memoryStore, signInitData } = modules;
    const user = mobile ? 301 : 302;
    const env = { BOT_TOKEN: 'offline-only-fixture', TEST_CARDS: '0', LEADS_CHAT_ID: 'fixture', LEADS_COOLDOWN_SEC: '0' };
    const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: user, first_name: 'Тест' }) }, env.BOT_TOKEN);
    const store = memoryStore();
    const id = String(user);
    const viewport = mobile ? { width: 320, height: 568 } : { width: 1280, height: 800 };
    const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
    const gate = { offline: false, blocked: 0, dropFirstFormReply: !mobile && mode === 'online' };
    let page, fault, claimFault = false, claimSeen = false, finalAttempt = false;
    const dispatch = (body, now = Date.now()) => handle(body.action, body, {
        store, env, now, fetchImpl: async () => ({ json: async () => ({ ok: true }) }),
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
                ? body.action === 'event' && body.event === 'chapter:air'
                : body.action === 'reward' && body.key === 'boss:1');
            const loseClaim = claimFault && body.action === 'claim';
            if (loss || loseClaim) console.log('CUT', viewport.width, mode, body.action, body.event || body.key || '');
            if ((loss || loseClaim) && mode === 'request') {
                if (loss) fault.seen = true;
                if (loseClaim) claimSeen = true;
                return route.abort('internetdisconnected');
            }
            const result = await dispatch(body);
            if (body.action === 'apply' && gate.dropFirstFormReply) {
                assert.equal(result.json.nss, 2500);
                gate.dropFirstFormReply = false;
                return route.abort('internetdisconnected');
            }
            if (loss || loseClaim) {
                // Commit completed. Keep this response in transit until the player closes the page.
                if (loss) fault.seen = true;
                if (loseClaim) claimSeen = true;
                return;
            }
            if (body.action === 'claim') finalAttempt = true;
            return route.fulfill({ status: result.status, json: result.json });
        });
        await context.addInitScript(({ initData, user }) => {
            window.Telegram = { WebApp: { initData, initDataUnsafe: { user: { id: user } }, isVersionAtLeast: () => false, ready() {}, expand() {} } };
            const key = 'pmb_profile:' + user;
            if (localStorage.getItem(key)) return;
            localStorage.setItem('pmb_settings', JSON.stringify({ quality: 'low', modeChosen: true, music: false, sfx: false }));
            localStorage.setItem(key, JSON.stringify({
                storyVersion: 2, story: 0, beaten: 0, usdt: 100, storyBoss: 1,
                storyRouteDraft: { chapter: 1, route: 'station', step: 'pair-ready' },
                tipsOn: false, guideVersion: 2, introSeen: true, phoneSceneSeen: true,
                daily: { day: 1, last: new Date().toDateString() },
            }));
        }, { initData, user });
        async function reopen() {
            if (page && !page.isClosed()) await page.close();
            page = await context.newPage();
            await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => window.game?.state === 'menu' && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
        }
        const profile = () => page.evaluate(id => JSON.parse(localStorage.getItem('pmb_profile:' + id)), user);
        const press = button => mobile ? button.tap() : button.click();
        await reopen();
        // The player has arrived at the stream. Only the time already spent on the road is seeded.
        assert.equal((await dispatch({ action: 'event', event: 'run:1', initData }, Date.now() - 45000)).status, 200);
        await press(page.locator('#btn-play'));
        const frame = page.frameLocator('#chapter-activity');
        const finish = frame.locator('[data-k="act"]');
        await finish.waitFor();
        await until(async () => (await profile()).bossSync?.[1]?.runAck, 'Missing start acknowledgement');
        if (mode === 'online') {
            await restoreInOpenFinal({ context, page, press, finish, profile, store, id, gate });
            assert.equal(await page.evaluate(() => game.hub.meta?.nss), 0);
            await press(frame.locator('[data-a="lead"]'));
            await submitForm(page, press, mobile);
            assert.equal(gate.dropFirstFormReply, false);
            await reopen();
            await press(page.locator('.tile[data-go="chapters"]'));
            await press(page.locator('#btn-manager'));
            await submitForm(page, press, false);
            assert.equal(JSON.parse(await store.metaGet(id)).nss, 2500);
            assert.ok((await profile()).heroes.includes('pavel'));
        } else {
            fault = { seen: false };
            claimFault = true;
            await press(finish);
            await until(() => fault.seen, 'Victory write was not attempted');
            const local = await profile();
            assert.ok(local.exam && local.bossSync[1].air);
            assert.equal(local.usdt, mobile ? 3100 : 100);
            assert.equal(await store.taken(), 0);
            await page.close();
            fault = null;
            await reopen();
            await until(() => claimSeen, 'No place request on recovery');
            assert.equal(await store.place(id), mode === 'response' ? 1 : 0);
            claimFault = false;
            await reopen();
            await until(() => finalAttempt, 'No claim retry after reopening');
            await until(async () => (await profile()).place === 1, 'Assigned place was not saved');
        }
        await reopen();
        await press(page.locator('.tile[data-go="chapters"]'));
        assert.match(await page.locator('#chapter-place-status').innerText(), /№1\b/);
        assert.match(await page.locator('.air-gold').innerText(), /\+3\s?000 золота/);
        const stable = await profile();
        assert.equal(stable.usdt, 3100);
        assert.equal(stable.place, 1);
        assert.equal(await store.taken(), 1);
        assert.deepEqual(await store.rewards(id), { 'boss:1': 3000 });
        console.log('PASS', mode, viewport.width, 'balance', stable.usdt, 'place', stable.place);
    } catch (error) {
        console.error('Snapshot', mode, viewport.width, {
            rewards: await store.rewards(id), events: Object.keys(await store.events(id)), place: await store.place(id),
            claimSeen, finalAttempt,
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
        for (const [mobile, mode] of [[true, 'online'], [false, 'online'], [true, 'request'], [false, 'response'], [true, 'response'], [false, 'request']]) {
            try { await exercise(browser, mobile, mode, { handle, memoryStore, signInitData }); }
            catch (e) { errors.push(e); console.error(mode, e); }
        }
        assert.equal(errors.length, 0, 'Disconnected victories must recover');
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
