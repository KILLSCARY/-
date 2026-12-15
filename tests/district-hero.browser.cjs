const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined),
        args: ['--enable-unsafe-swiftshader'],
    });
    const url = process.env.GAME_URL || 'http://127.0.0.1:8124/';
    try {
        for (const finished of [false, true]) {
            const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.route(/telegram\.org/, route => route.abort());
            let cards = finished ? 250 : 0, buys = 0, owned = false;
            let releasePurchase;
            await page.route('**/api/prize', async route => {
                const { action } = route.request().postDataJSON() || {};
                if (action === 'cards') return route.fulfill({ json: { cards, heroes: owned ? ['dima'] : [] } });
                if (action !== 'cardbuy') return route.fulfill({ json: {} });
                buys++;
                if (buys === 1) {
                    await new Promise(resolve => { releasePurchase = resolve; });
                    return route.fulfill({ status: 503, json: { error: 'unavailable' } });
                }
                cards -= 250;
                owned = true;
                return route.fulfill({ json: { ok: true, cards } });
            });
            await page.addInitScript(({ finished, cards }) => {
                if (localStorage.getItem('pmb_profile')) return;
                localStorage.setItem('pmb_profile', JSON.stringify({
                    guideVersion: 2, tipsOn: false, phoneSceneSeen: true, exam: finished, cards,
                    chapterScenes: { arrival: true }, daily: { last: new Date().toDateString(), day: 1 },
                }));
                localStorage.setItem('pmb_settings', JSON.stringify({ music: false, sfx: false, location: 'winter' }));
            }, { finished, cards });
            await page.goto(url, { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => window.game?.hub && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
            if (finished) await page.evaluate(async () => { (await import('/js/tg.js')).tg.initData = 'test-fixture'; });
            await page.locator('.tile[data-go="map"]').tap();
            await page.locator('[data-label="dubai"] .name').tap();
            const openHero = page.locator('#map-heroes');
            const detail = page.locator('#hero-detail');
            const buy = detail.getByRole('button', { name: /Купить за 250/i });
            assert.match(await openHero.textContent(), /Дима Мент/);
            assert.match(await page.locator('#map-card').innerText(), /250 слитков/);
            await openHero.tap();
            assert.equal(await detail.locator('h3').textContent(), 'Дима Мент');
            if (!finished) {
                assert.match(await detail.innerText(), /После финала трёх глав/);
                assert.match(await detail.innerText(), /Не хватает ещё 250/);
                assert.equal(await buy.isDisabled(), true);
                await page.locator('#view-heroes [data-back]').tap();
                assert.equal(await page.evaluate(() => document.activeElement.id), 'map-heroes');
                await page.evaluate(() => game.profile.setCards(250));
                await openHero.tap();
                const hero = await page.evaluate(() => game.heroId);
                await buy.scrollIntoViewIfNeeded();
                const pos = await buy.boundingBox();
                const x = Math.round(pos.x + pos.width / 2), y = Math.round(pos.y + pos.height / 2);
                await page.touchscreen.tap(x, y);
                await page.touchscreen.tap(x, y);
                assert.deepEqual(await page.evaluate(() => [game.profile.cards, game.profile.data.heroes, game.heroId]), [0, ['dima'], hero]);
                assert.deepEqual(await page.evaluate(() => [game.hub.current, game.state]), ['heroes', 'menu']);
                assert.match(await detail.getByRole('status').textContent(), /Осталось слитков: 0/);
                await detail.getByRole('button', { name: 'Продолжить сюжет' }).tap();
                await page.waitForFunction(() => game.state === 'playing');
                assert.deepEqual(await page.evaluate(() => [game.story.id, game.location, game.heroId]), [1, 'winter', hero]);
            } else {
                await buy.tap();
                await detail.getByRole('button', { name: 'Покупаем…' }).waitFor();
                await page.evaluate(() => { game.hub.render(); document.querySelector('#hero-detail button').click(); });
                assert.equal(await detail.getByRole('button', { name: 'Покупаем…' }).isDisabled(), true);
                assert.equal(buys, 1);
                releasePurchase();
                await detail.getByRole('status').waitFor();
                assert.deepEqual(await page.evaluate(() => [game.profile.cards, game.profile.data.heroes]), [250, []]);
                await buy.tap();
                const toStart = detail.getByRole('button', { name: 'К старту в Дубае' });
                await toStart.waitFor();
                await toStart.press('Enter');
                await page.locator('#btn-play').tap();
                await page.waitForFunction(() => game.state === 'playing' && game.distance > 0);
                assert.deepEqual(await page.evaluate(() => [game.heroId, game.location, game.profile.cards, game.profile.data.heroes]), ['dima', 'vietnam', 0, ['dima']]);
                assert.equal(buys, 2);
            }
            assert.deepEqual(errors, []);
            await page.close();
        }
        console.log('Дубай: до финала пройден старт главы, после финала — покупка с повтором и старт забега за Диму.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
