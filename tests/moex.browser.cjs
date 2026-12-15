// Run against a static server as for cpu.browser.cjs.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || (process.platform === 'win32'
            ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/chromium'),
        headless: true,
    });
    try {
        const page = await browser.newPage();
        await page.route('**/js/game.js', route => route.abort());
        await page.route('https://telegram.org/**', route => route.abort());
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8001/');
        await page.clock.install();
        const saved = await page.evaluate(async () => {
            const cloud = new Map([['best', '9000'], ['profile', '{"exam":true}']]);
            window.Telegram = { WebApp: {
                initData: 'test', isVersionAtLeast: () => true,
                CloudStorage: {
                    getItem: (key, cb) => cb(null, cloud.get(key)),
                    setItem: (key, value, cb) => { cloud.set(key, value); cb(); },
                },
            } };
            localStorage.setItem('p2p_best', '8000');
            localStorage.setItem('p2p_profile', '{"exam":true}');
            const { tg } = await import('/js/tg.js');
            const before = [await tg.getBest(), tg.localProfile(), await tg.cloudProfile()];
            tg.saveBest(25);
            tg.saveProfile({ earned: 10 });
            return { before, after: [await tg.getBest(), tg.localProfile(), await tg.cloudProfile()],
                old: [cloud.get('best'), cloud.get('profile'), localStorage.p2p_best, localStorage.p2p_profile] };
        });
        assert.deepEqual(saved.before, [0, null, null]);
        assert.deepEqual(saved.after, [25, { earned: 10 }, { earned: 10 }]);
        assert.deepEqual(saved.old, ['9000', '{"exam":true}', '8000', '{"exam":true}']);

        const form = await page.evaluate(async () => {
            const { Hub } = await import('/js/hub.js');
            const { prize } = await import('/js/prize.js');
            prize.apply = async () => ({ status: 503 });
            const hub = Object.assign(Object.create(Hub.prototype), {
                p: { data: {}, chapter: () => ({ index: 0 }), weakType: () => null, phrases: () => [] },
                learn: { summary: () => '' }, game: { best: 0 },
            });
            hub.razbor();
            const el = id => document.getElementById(id);
            el('lead-contact').value = '@player';
            el('lead-note').value = 'Мой вопрос';
            await el('btn-lead').onclick();
            return [el('lead').hidden, el('lead-contact').value, el('lead-note').value, el('btn-lead').disabled, el('lead-err').hidden];
        });
        assert.deepEqual(form, [false, '@player', 'Мой вопрос', false, false]);

        await page.evaluate(async () => {
            const { GAMES } = await import('/js/minigames.js');
            const root = document.body.appendChild(document.createElement('section'));
            const game = new GAMES.scanner(root, {});
            game.round('scan');
            window.scanner = game;
            window.switchVisibility = hidden => {
                Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
                document.dispatchEvent(new Event('visibilitychange'));
            };
        });
        await page.clock.runFor(2700);
        const note = page.locator('.mg-note');
        assert.equal(await note.count(), 1);
        await page.locator('[data-a="0"]').evaluate(el => el.click());
        assert.equal(await page.locator('[data-c]').textContent(), '0');
        assert.equal(await page.locator('[data-x]').textContent(), '1');
        await page.evaluate(() => switchVisibility(true));
        assert.equal(await page.evaluate(() => scanner.raf), null);
        await page.clock.fastForward(30000);
        await page.evaluate(() => switchVisibility(false));
        await page.clock.runFor(50);
        assert.equal(await note.count(), 1);
        await note.evaluate(el => el.click());
        assert.equal(await page.locator('[data-c]').textContent(), '1');
        await page.evaluate(() => { scanner.stop(); switchVisibility(true); switchVisibility(false); });
        assert.equal(await page.evaluate(() => scanner.raf), null);
        // Выбор направления и результат сделки ждут ввода, цена в сделке обновляется.
        await page.evaluate(async () => {
            const { GAMES } = await import('/js/minigames.js');
            const root = document.body.appendChild(document.createElement('section'));
            const game = new GAMES.longshort(root, {});
            root.querySelector('.mg-cta').click();
            window.tradeGame = game;
            window.canvasDraws = 0;
            const ctx = root.querySelector('canvas').getContext('2d');
            const clear = ctx.clearRect.bind(ctx);
            ctx.clearRect = (...args) => { canvasDraws++; clear(...args); };
        });
        await page.clock.runFor(100);
        const idleDraws = await page.evaluate(() => canvasDraws);
        await page.clock.runFor(1000);
        assert.equal(await page.evaluate(() => canvasDraws), idleDraws);
        await page.locator('.mg-trade.buy').evaluate(el => el.click());
        await page.clock.runFor(500);
        assert.ok(await page.evaluate(() => canvasDraws) > idleDraws);
        await page.locator('[data-close]').evaluate(el => el.click());
        assert.equal(await page.evaluate(() => tradeGame.raf), null);
        await page.evaluate(() => tradeGame.stop());
        await page.setViewportSize({ width: 320, height: 568 });
        await page.evaluate(async () => {
            const { GAMES } = await import('/js/minigames.js');
            const screen = document.querySelector('#learn-play');
            screen.hidden = false;
            screen.classList.add('playing-lever');
            document.documentElement.style.setProperty('--tg-safe-area-inset-top', '47px');
            document.documentElement.style.setProperty('--tg-content-safe-area-inset-top', '48px');
            document.documentElement.style.setProperty('--tg-safe-area-inset-bottom', '34px');
            window.leverGame = new GAMES.lever(document.querySelector('#lp-body'), {});
            screen.querySelector('.mg-intro button').click();
            screen.querySelector('[data-l="20"]').click();
            await document.fonts.ready;
        });
        await page.clock.runFor(400);
        const panel = page.locator('#lp-body .lever');
        const action = panel.locator('[data-go]');
        const geometry = async () => ({
            button: await action.boundingBox(),
            chart: await panel.locator('canvas').boundingBox(),
            scroll: await page.locator('#learn-play .lp').evaluate(el => el.scrollTop),
        });
        const ready = await geometry();
        assert.equal(ready.scroll, 0);
        assert.ok(ready.button.y + ready.button.height <= 568 - 34);
        await action.evaluate(el => el.click());
        await page.clock.runFor(640);
        assert.deepEqual(await geometry(), ready);
        // Пропущенные кадры не сдвигают цену закрытия и не прокручивают панель.
        await page.clock.fastForward(8000);
        await page.clock.runFor(80);
        assert.deepEqual(await geometry(), ready);
        assert.equal(await panel.locator('[data-pl]').textContent(), '−8 000 ₽');
        assert.equal(await panel.locator('[data-eq]').textContent(), '2 000 ₽');
        assert.match(await panel.locator('[data-ex]').textContent(), /4% от 200 000 ₽/);
        assert.equal(await page.evaluate(() => leverGame.raf), null);
        await page.evaluate(() => leverGame.stop());
        console.log('MOEX browser checks passed');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
