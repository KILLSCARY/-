const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const stationURL = process.env.STATION_URL || 'http://127.0.0.1:8146/';

async function exercise(browser, options) {
    const page = await browser.newPage(options);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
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
        await page.goto(stationURL);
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

async function exerciseEmbedded(browser) {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    const origin = new URL(stationURL).origin;
    page.on('request', req => assert.equal(new URL(req.url()).origin, origin));
    try {
        await page.goto(stationURL);
        await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1">' +
            '<style>*{box-sizing:border-box}body{margin:0}header{height:42px}iframe{display:block;width:100%;height:calc(100dvh - 42px);border:0}</style>' +
            '<header>В меню</header><iframe title="Станция"></iframe>');
        await page.evaluate(() => {
            window.messages = [];
            window.addEventListener('message', e => {
                if (e.origin === location.origin && e.source === document.querySelector('iframe').contentWindow) {
                    window.messages.push(e.data);
                }
            });
        });
        const sceneFrame = page.frameLocator('iframe');
        const button = sceneFrame.locator('#action');
        const currentState = step => sceneFrame.locator('#scene[data-state="' + step + '"]').waitFor();
        const waitMessages = n => page.waitForFunction(count => window.messages.length >= count, n);
        const messages = () => page.evaluate(() => window.messages);
        async function start(step, preview = false) {
            const url = new URL('/scenes/station/index.html?play=1', origin);
            if (step) url.searchParams.set('step', step);
            if (preview) url.searchParams.set('preview', '1');
            await page.evaluate(src => {
                window.messages.length = 0;
                document.querySelector('iframe').src = src;
            }, url.href);
            await page.waitForFunction(src => document.querySelector('iframe').contentWindow.location.href === src, url.href);
            await currentState(step || 'ready');
            await sceneFrame.locator('html[data-play]').evaluate(async root => {
                await root.ownerDocument.fonts.ready;
            });
        }
        let buttonY;
        async function controlsFit() {
            const box = await button.boundingBox();
            assert.ok(box.y >= 42 && box.height >= 44 && box.y + box.height <= 568, JSON.stringify(box));
            if (buttonY === undefined) buttonY = box.y;
            assert.ok(Math.abs(box.y - buttonY) <= 1, 'Embedded action shifted from ' + buttonY + ' to ' + box.y);
            const fits = await sceneFrame.locator('html').evaluate(root =>
                root.scrollHeight <= root.clientHeight && root.scrollWidth <= root.clientWidth);
            assert.ok(fits, 'Embedded terminal overflows its viewport');
        }
        await start();
        await controlsFit();
        await button.tap();
        await currentState('single-result');
        await controlsFit();
        assert.match(await sceneFrame.locator('#result-value').innerText(), /−200/);
        await button.tap();
        await currentState('pair-ready');
        await controlsFit();
        await button.tap();
        await currentState('pair-result');
        await controlsFit();
        await waitMessages(3);
        assert.deepEqual(await messages(), ['single-result', 'pair-ready', 'pair-result'].map(step => ({ type: 'chapter-step', step })));
        assert.equal(await button.innerText(), 'Завершить главу');
        await button.tap();
        await waitMessages(4);
        assert.deepEqual((await messages())[3], { type: 'chapter-complete', outcome: 'paired' });
        assert.ok(await button.isDisabled());
        for (const [step, clock] of [['single-result','05'], ['pair-ready','00'], ['pair-result','05']]) {
            await start(step);
            await controlsFit();
            assert.equal(await sceneFrame.locator('#clock').innerText(), '23:47:' + clock);
            if (step === 'pair-result') assert.match(await sceneFrame.locator('#result-value').innerText(), /\+100/);
            await button.press(step === 'single-result' ? 'Escape' : 'Backspace');
            await waitMessages(2);
            assert.deepEqual(await messages(), [{ type: 'chapter-step', step }, { type: 'chapter-exit' }]);
        }
        await start('pair-result', true);
        assert.equal(await button.innerText(), 'Закрыть просмотр');
        await button.tap();
        await waitMessages(1);
        assert.deepEqual(await messages(), [{ type: 'chapter-exit' }]);
        assert.deepEqual(errors, []);
        console.log('Embedded 320×568, all checkpoints, exit, confirmation and preview OK');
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
            exerciseEmbedded(browser),
        ]);
    } finally {
        await browser.close();
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
