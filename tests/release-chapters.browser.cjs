const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const gameUrl = new URL(process.env.GAME_URL || 'http://127.0.0.1:8099/');
gameUrl.searchParams.set('test', '1'); // Settings exposes the archived activities in test mode.

async function menu(page) {
    await page.waitForFunction(() => window.game?.state === 'menu' && !game.heroLoading && !document.querySelector('#boot'),
        null, { timeout: 90000 });
}

async function balance(page) {
    return page.evaluate(() => {
        const d = game.profile.data;
        return { chapter: d.story || 0, finished: Boolean(d.exam), wallet: game.profile.usdt,
            paid: d.bossPaid || {}, history: d.storyRoutes || {}, cards: d.cards };
    });
}

async function onScreen(page, control) {
    await control.waitFor();
    const box = await control.boundingBox(), view = page.viewportSize();
    assert.ok(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= view.width + 1 &&
        box.y + box.height <= view.height + 1, 'Control outside the viewport: ' + JSON.stringify(box));
    return box;
}

async function drag(page, session, x, y, endX) {
    if (!session) {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(endX, y, { steps: 8 });
        await page.mouse.up();
        return;
    }
    const point = x => [{ x, y }];
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(x) });
    for (let i = 1; i <= 8; i++) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x + (endX - x) * i / 8) });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function chase(page, session) {
    await page.waitForFunction(() => game.state === 'playing' && game.chaseMission?.active);
    const slots = page.locator('[data-cm="slots"] .cm-slot');
    assert.deepEqual(await slots.allTextContents(), ['Чек', 'Ключ эфира']);
    async function approach(index) {
        // Shorten the empty stretch of road. The game still spawns the item on another lane,
        // detects the collision, handles the miss and refreshes the HUD in its ordinary update.
        await page.evaluate(() => { game.chaseMission.nextDropAt = game.distance; });
        await page.waitForFunction(index => game.chaseMission.clueObj?.userData.clueIdx === index, index);
    }
    await approach(0);
    await page.evaluate(() => { game.chaseMission.clueObj.position.z = 4; });
    await page.waitForFunction(() => !game.chaseMission.clueObj && game.chaseMission.nextClueIdx === 0);
    assert.equal(await page.locator('[data-cm="slots"] .is-got').count(), 0);
    assert.match(await page.locator('[data-cm="toast"]').innerText(), /Мимо/);
    for (const index of [0, 1]) {
        await approach(index);
        const delta = await page.evaluate(() => game.chaseMission.clueObj.userData.lane - game.lane);
        for (let i = 0; i < Math.abs(delta); i++) {
            if (session) await drag(page, session, 155, 390, 155 + Math.sign(delta) * 70);
            else await page.keyboard.press(delta > 0 ? 'ArrowRight' : 'ArrowLeft');
        }
        await page.waitForFunction(() => {
            const item = game.chaseMission.clueObj;
            return item && Math.abs(item.position.x - game.x) < 1;
        });
        await page.evaluate(() => { game.chaseMission.clueObj.position.z = -1; });
        await page.waitForFunction(n => game.chaseMission.collected === n, index + 1);
        assert.equal(await page.locator('[data-cm="slots"] .is-got').count(), index + 1);
    }
}

async function checkRelease(browser, mobile) {
    const viewport = mobile ? { width: 320, height: 568 } : { width: 1280, height: 800 };
    const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
    page.setDefaultTimeout(25000);
    const session = mobile ? await page.context().newCDPSession(page) : null;
    const frame = page.frameLocator('#chapter-activity');
    const station = state => frame.locator('#scene[data-state="' + state + '"]');
    const action = id => frame.locator('[data-action="' + id + '"]');
    const play = page.locator('#btn-play');
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));

    async function press(control) {
        await onScreen(page, control);
        if (mobile) await control.tap();
        else await control.click();
    }
    async function resume(step) {
        await page.waitForFunction(step => game.profile.data.storyRouteDraft?.step === step, step);
        await press(frame.locator('#btn-exit'));
        await menu(page);
        await page.reload({ waitUntil: 'domcontentloaded' });
        await menu(page);
        await press(play);
        await station(step).waitFor();
    }
    async function preview(index, route) {
        const launcher = page.locator('#view-settings [data-fight="' + index + '"]');
        await launcher.scrollIntoViewIfNeeded();
        await press(launcher);
        if (route) await press(page.locator('#story-route button[data-route="' + route + '"]'));
        return launcher;
    }
    async function backToSettings(launcher, expected) {
        await launcher.waitFor();
        assert.ok(await launcher.evaluate(el => el === document.activeElement));
        assert.deepEqual(await balance(page), expected, 'Preview altered the completed profile.');
    }
    async function archiveAction(id) {
        // Archived consoles reject a second tap on the same spot within 350 ms.
        await action(id).waitFor();
        await page.waitForTimeout(360);
        await press(action(id));
    }

    try {
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin !== gameUrl.origin) return route.abort();
            if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
            return route.continue();
        });
        await page.addInitScript(() => {
            if (self !== top || localStorage.getItem('pmb_profile')) return;
            localStorage.setItem('pmb_settings', JSON.stringify({ quality: 'low', modeChosen: true, music: false, sfx: false }));
            localStorage.setItem('pmb_profile', JSON.stringify({
                storyVersion: 2, introSeen: true, usdt: 100, cards: 12, guideVersion: 2, tipsOn: false,
                daily: { day: 1, last: new Date().toDateString() },
            }));
        });
        await page.goto(gameUrl.href, { waitUntil: 'domcontentloaded' });
        await menu(page);
        await press(play);
        await chase(page, session);
        await station('intro').waitFor();
        await page.locator('.cm-morph-layer.on').waitFor({ state: 'hidden' });
        await frame.locator('[data-k="cv"]').click({ trial: true });
        const initial = await balance(page);
        assert.equal(initial.finished, false);
        assert.deepEqual(initial.paid, {});
        const foil = await onScreen(page, frame.locator('[data-k="cv"]'));
        await drag(page, session, foil.x + 5, foil.y + foil.height / 2, foil.x + foil.width - 5);
        await station('single-result').waitFor();
        assert.match(await frame.locator('.slip-foil').innerText(), /−211\s*000 ₽[\s\S]*−27\s*000 ₽/);
        // First tap after the swipe must admit Pavel, including on touch WebViews.
        await press(frame.locator('#btn-accept-pavel'));
        await station('pair-ready').waitFor();
        await resume('pair-ready');
        assert.deepEqual(await balance(page), initial, 'Leaving before the calculation paid the reward.');
        assert.match(await frame.locator('.ld-grid').innerText(), /\+100 ₽[\s\S]*\+220 ₽/);
        assert.match(await frame.locator('.deal-result').innerText(), /\+320 ₽/);
        await press(frame.locator('[data-k="act"]'));
        await station('pair-result').waitFor();
        assert.match(await frame.locator('.deal-result').innerText(), /10 г × 320 ₽[\s\S]*\+3\s*200 ₽/);
        assert.match(await frame.locator('.cost-note').innerText(), /До комиссий/);
        await page.waitForFunction(() => game.profile.data.exam && game.profile.data.bossPaid?.[1] === 1);
        const completed = { ...initial, chapter: 1, finished: true, wallet: initial.wallet + 3000,
            paid: { 1: 1 }, history: { 1: { route: 'station', outcome: 'paired' } } };
        assert.deepEqual(await balance(page), completed, 'Final calculation should pay once, before choosing a destination.');
        await onScreen(page, frame.locator('[data-a="lead"]'));
        await press(frame.locator('.end-actions').getByRole('button', { name: 'В меню', exact: true }));
        await menu(page);
        await page.reload({ waitUntil: 'domcontentloaded' });
        await menu(page);
        assert.deepEqual(await balance(page), completed);
        assert.ok(await page.evaluate(() => !game.profile.data.storyRouteDraft && !game.profile.data.storyBoss && !game.story));
        assert.match(await play.innerText(), /Забег на рекорд/i);

        await press(page.locator('#btn-settings'));
        const replay = await preview(0);
        await press(frame.locator('[data-k="quick"]'));
        await press(frame.locator('#btn-accept-pavel'));
        await press(frame.locator('[data-k="act"]'));
        assert.equal(await frame.locator('#station-prize').count(), 0);
        await press(frame.getByRole('button', { name: 'Закрыть просмотр' }));
        await backToSettings(replay, completed);

        const night = await preview(1, 'margin');
        assert.match(await frame.locator('[data-venue="forex"]').innerText(), /40\s*₽/);
        await archiveAction(mobile ? 'trim' : 'close');
        const reserve = mobile ? /Свободно\s+60\s*₽/ : /Свободно\s+160\s*₽/;
        assert.match(await frame.locator('[data-venue="forex"]').innerText(), reserve);
        await archiveAction('finish');
        await backToSettings(night, completed);

        const exam = await preview(2, 'exam');
        for (const step of ['reveal', 'signal', 'open']) await archiveAction(step);
        assert.match(await frame.locator('#console').innerText(), /−1\s*₽/);
        await archiveAction('retry');
        await archiveAction('skip');
        assert.match(await frame.locator('#console').innerText(), /0\s*₽/);
        await archiveAction('finish');
        await backToSettings(exam, completed);
        assert.deepEqual(errors, []);
        console.log('PASS', viewport.width, 'miss/retry, station, resume, reward 3000, free run and three independent previews');
    } catch (error) {
        const activity = page.frames().find(f => f.parentFrame() && f.url().includes('/scenes/'));
        console.error('Viewport', viewport.width, 'errors', errors, 'visible screen', (await page.locator('body').innerText()).slice(0, 550));
        if (activity) console.error(activity.url(), (await activity.locator('body').innerText()).slice(0, 500));
        throw error;
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
    try {
        for (const mobile of [true, false]) await checkRelease(browser, mobile);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
