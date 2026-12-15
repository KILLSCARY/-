const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function exercise(browser, options) {
    const page = await browser.newPage(options);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('response', r => { if (!r.ok()) errors.push(r.status() + ' ' + r.url()); });
    const el = id => page.locator('#' + id);
    const text = async id => (await el(id).innerText()).replace(/\s+/g, ' ').trim();
    const state = () => el('scene').getAttribute('data-state');
    const sceneText = () => text('scene');
    const next = () => options.hasTouch ? el('action').tap() : el('action').press('Enter');
    let buttonY;
    async function readRun() {
        const prices = [];
        for (let second = 0; second <= 5; second++) {
            await page.waitForFunction(tick => document.getElementById('clock').textContent === '23:47:0' + tick, second);
            assert.equal(await text('clock'), '23:47:0' + second);
            prices.push([await text('left-price'), await text('right-price')]);
        }
        return prices;
    }
    async function visibleControls() {
        for (const id of ['left-ticket', 'right-ticket', 'action']) {
            const box = await el(id).boundingBox();
            assert.ok(box && box.x >= 0 && box.x + box.width <= options.viewport.width + 1 &&
                box.y >= 0 && box.y + box.height <= options.viewport.height + 1, id + ' is outside viewport');
        }
        const { y } = await el('action').boundingBox();
        if (buttonY === undefined) buttonY = y;
        assert.ok(Math.abs(y - buttonY) <= 1, 'Action shifted from ' + buttonY + ' to ' + y);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    try {
        await page.goto(process.env.STATION_URL || 'http://127.0.0.1:8146/');
        await page.evaluate(() => document.fonts.ready);
        assert.match(await sceneText(), /трейдинг/i);
        assert.match(await sceneText(), /рост|раст[её]т/i);
        await visibleControls();
        await next();
        assert.equal(await state(), 'single-running');
        await visibleControls();
        const single = await readRun();
        assert.equal(await state(), 'single-result');
        assert.equal(await text('result-value'), '−200 ₽');
        assert.equal(await text('right-value'), '—');
        const firstResult = await sceneText();
        await visibleControls();
        await next();
        await page.locator('#scene[data-state="pair-ready"]').waitFor();
        assert.equal(await state(), 'pair-ready');
        assert.equal(await text('clock'), '23:47:00');
        const secondIntro = await sceneText();
        assert.match(secondIntro, /арбитраж/i);
        assert.match(firstResult + ' ' + secondIntro, /курс[а-я]*\s+«Покоритель Московской [Бб]иржи»/i);
        await visibleControls();
        if (options.hasTouch) {
            const cdp = await page.context().newCDPSession(page);
            const l = await el('left-price').boundingBox(), r = await el('right-price').boundingBox();
            const start = { x: l.x + l.width / 2, y: l.y + l.height / 2 };
            const end = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await cdp.detach();
        } else {
            await next();
        }
        assert.equal(await state(), 'pair-running');
        await visibleControls();
        assert.deepEqual(await readRun(), single);
        assert.equal(await state(), 'pair-result');
        assert.deepEqual(await Promise.all(['left-value','right-value','result-value'].map(text)), ['−200 ₽','+300 ₽','+100 ₽']);
        assert.match(await text('result-title'), /до расходов/);
        await visibleControls();
        await next();
        assert.equal(await state(), 'ready');
        assert.match(await sceneText(), /трейдинг/i);
        assert.equal(await text('clock'), '23:47:00');
        assert.deepEqual(errors, []);
        console.log('Both passes, equal prices, settlement and restart OK:', options.viewport);
    } finally {
        await page.close();
    }
}

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ||
        (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined) });
    try {
        await Promise.all([
            exercise(browser, { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }),
            exercise(browser, { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true }),
            exercise(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }),
        ]);
    } finally {
        await browser.close();
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
