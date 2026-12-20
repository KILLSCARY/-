const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined),
        args: ['--enable-unsafe-swiftshader'],
    });
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
        await page.route(/telegram\.org/, route => route.abort());
        await page.route('**/api/**', route => route.fulfill({ json: {} }));
        await page.addInitScript(() => {
            if (sessionStorage.getItem('restore3d')) return;
            const original = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(type, ...args) {
                return type.includes('webgl') ? null : original.call(this, type, ...args);
            };
        });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8150/');
        const retry = page.getByRole('button', { name: 'Повторить запуск' });
        await retry.waitFor();
        assert.equal(await page.locator('#boot-pct').isVisible(), false);
        await page.getByRole('link', { name: 'На учебную станцию' }).tap();
        await page.getByRole('button', { name: 'Стереть' }).tap();
        await page.getByText('Чек раскрыт', {exact:true}).waitFor();
        assert.equal(await page.locator('.slip-reveal-col.r b').innerText(), '−27 000 ₽');
        await page.getByRole('button', {name:'Подключить Павла к эфиру'}).waitFor();
        await page.goBack();
        await retry.waitFor();
        await page.evaluate(() => sessionStorage.setItem('restore3d', '1'));
        await retry.tap();
        await page.waitForFunction(() => window.game?.state === 'menu' && !document.getElementById('boot'), null, { timeout: 90000 });
        assert.equal(await page.locator('#journal-pg').textContent(), '01');
        assert.deepEqual(errors, []);
        console.log('3D startup failure, playable station, retry with working WebGL: passed');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
