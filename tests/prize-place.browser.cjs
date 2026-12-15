const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const gameUrl = process.env.GAME_URL || 'http://127.0.0.1:8099/';
const origin = new URL(gameUrl).origin;
async function menu(page) {
    await page.waitForFunction(() => window.game?.state === 'menu' && !document.querySelector('#boot'), null, { timeout: 90000 });
}

async function exercise(browser, options, telegram = true) {
    const page = await browser.newPage(options);
    const errors = [], calls = [];
    const incoming = new EventEmitter();
    let reply, reserved, reservations = 0;
    page.on('pageerror', err => errors.push(err.message));
    try {
        await page.route('**/*', route => {
            const req = route.request(), url = new URL(req.url());
            if (url.origin !== origin) return route.abort();
            if (!url.pathname.startsWith('/api/')) return route.continue();
            const { action } = req.postDataJSON() || {};
            calls.push(action);
            if (action === 'claim') {
                // Сервер успел закрепить №17 ещё на первом запросе, ответ телефона потерялся.
                if (options.hasTouch && !reserved) { reserved = 17 + reservations; reservations++; }
                reply = status => {
                    reply = undefined;
                    const json = status !== 200 ? { error: 'temporarily_unavailable' } : reserved
                        ? { place: reserved, left: 83, total: 100, taken: 34 } : { place: 0, left: 0, soldOut: true };
                    return route.fulfill({ status, json });
                };
                incoming.emit('claim');
                return;
            }
            return route.fulfill({ json: action === 'rewards' ? { rewards: {} } : {} });
        });
        await page.addInitScript(telegram => {
            if (telegram) window.Telegram = { WebApp: { initData: 'local-fixture', isVersionAtLeast: () => false, ready() {}, expand() {} } };
            if (localStorage.getItem('pmb_profile')) return;
            localStorage.setItem('pmb_settings', JSON.stringify({ quality: 'low', modeChosen: true, music: false, sfx: false }));
            localStorage.setItem('pmb_profile', JSON.stringify({
                storyVersion: 2, story: 3, beaten: 3, exam: true, usdt: 21000, bossPaid: { 1: 1, 2: 1, 3: 1 },
                guideVersion: 2, daily: { day: 1, last: new Date().toDateString() },
            }));
        }, telegram);
        const claims = () => calls.filter(action => action === 'claim').length;
        const waitCalls = async n => {
            if (!reply) await once(incoming, 'claim', { signal: AbortSignal.timeout(10000) });
            assert.equal(claims(), n);
        };
        const openChapters = () => page.locator('.tile[data-go="chapters"]').click();
        const status = page.locator('#chapter-place-status');
        const retry = page.getByRole('button', { name: 'Проверить место' });
        await page.goto(gameUrl);
        await menu(page);
        await openChapters();
        if (!telegram) {
            assert.equal(await retry.count(), 0);
            await page.locator('#view-chapters [data-back]').click();
            await page.evaluate(() => game.showFinal());
            assert.equal(claims(), 0);
            console.log('Standalone season result did not request a real place.');
            return;
        }
        await retry.waitFor();
        assert.equal(claims(), 0, 'old save without a pending claim only checks on request');
        await page.locator('#view-chapters [data-back]').click();
        await page.locator('#btn-settings').click();
        await page.locator('#view-settings [data-fight="2"]').click();
        const preview = page.locator('#story-route');
        await preview.locator('[data-route]').filter({ hasText: 'Взять микрофон' }).click();
        await preview.locator('[data-choice]').filter({ hasText: 'Объявить итог −100 ₽' }).press('Enter');
        await preview.getByRole('button', { name: 'Закрыть просмотр' }).press('Enter');
        await page.locator('#view-settings [data-fight="2"]').waitFor();
        assert.equal(claims(), 0, 'preview does not request a real place');
        await page.locator('#view-settings [data-back]').click();
        await page.evaluate(() => {
            const recorded = new Promise(resolve => { window.confirmVictory = resolve; });
            window.pendingFinal = game.showFinal(recorded);
        });
        await page.locator('#final').waitFor();
        assert.equal(claims(), 0, 'must wait for both victory writes');
        await page.evaluate(() => confirmVictory());
        await waitCalls(1);
        await reply(503);
        await page.waitForFunction(() => /проверить/i.test(document.getElementById('fn-text').textContent));
        await page.locator('#btn-fn-menu').click();
        await openChapters();
        assert.match(await status.innerText(), /повтор|проверить/i);
        await retry.waitFor();
        await page.reload();
        await menu(page);
        await waitCalls(2);
        await openChapters();
        assert.ok(await retry.isDisabled());
        await page.evaluate(() => { game.checkPrizePlace(); game.checkPrizePlace(); });
        assert.equal(claims(), 2);
        await reply(503);
        await page.waitForFunction(() => !document.getElementById('chapter-place-btn').disabled);
        await retry.click();
        await waitCalls(3);
        await page.locator('#view-chapters [data-back]').click();
        await reply(200);
        await page.waitForFunction(soldOut => soldOut
            ? game.profile.data.placeClaim === 'soldOut' : game.profile.data.place === 17, !reserved);
        await page.reload();
        await menu(page);
        await openChapters();
        assert.match(await status.innerText(), reserved ? /№17/ : /места заняты/i);
        assert.equal(await retry.count(), 0);
        await page.locator('#view-chapters [data-back]').click();
        await page.evaluate(() => game.showFinal());
        assert.match(await page.locator('#fn-text').innerText(), reserved ? /66 из 100/ : /места заняты/i);
        assert.equal(claims(), 3);
        assert.equal(reservations, options.hasTouch ? 1 : 0);
        const state = await page.evaluate(() => ({ wallet: game.profile.usdt, paid: game.profile.data.bossPaid }));
        assert.deepEqual(state, { wallet: 21000, paid: { 1: 1, 2: 1, 3: 1 } });
        assert.ok(!calls.includes('reward') && !calls.includes('apply'));
        assert.deepEqual(errors, []);
        console.log('Final 503 → reload → manual retry; persistent', reserved ? 'place №17' : 'sold out', options.viewport);
    } catch (error) {
        console.error('Browser at failure:', await page.evaluate(() => ({
            state: window.game?.state, boot: document.getElementById('boot')?.innerText,
        })), errors);
        throw error;
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
    try {
        await exercise(browser, { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
        await exercise(browser, { viewport: { width: 1280, height: 800 } });
        await exercise(browser, { viewport: { width: 360, height: 640 } }, false);
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
