const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { readRoad, avoidObstacle } = require('./runner-touch.cjs');
const { playChapterRoute } = require('./story-route-steps.cjs');

const answers = {
    '3.1': 'Оставь деньги на аренду', '3.2': 'Убыток тоже возможен',
    '3.3': 'Конечно, решай в своём темпе', '3.4': 'За вход и выход по обеим сделкам',
};

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
    try {
        const page = await browser.newPage({ ...devices['Pixel 5'], viewport: { width: 390, height: 844 } });
        page.setDefaultTimeout(45000);
        const errors = [], seen = new Set();
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/telegram\.org/, r => r.abort());
        await page.route(/\/api\//, r => r.fulfill({ json: {} }));
        await page.addInitScript(() => {
            if (localStorage.getItem('pmb_profile')) return;
            localStorage.setItem('pmb_profile', JSON.stringify({
                story: 2, beaten: 2, bossPaid: { 1: 1, 2: 1 }, usdt: 30000,
                guideVersion: 2, tipsOn: false, phoneSceneSeen: true,
                chapterScenes: { arrival: true, 2: true }, daily: { last: new Date().toDateString(), day: 1 },
            }));
        });
        const session = await page.context().newCDPSession(page);
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
        await page.locator('#boot').waitFor({ state: 'detached', timeout: 90000 });
        await page.locator('#btn-play').tap();
        await page.waitForFunction(() => game.state === 'playing', null, { timeout: 90000 });
        const deadline = Date.now() + 12 * 60 * 1000;
        let lastSwipe = 0, retries = 0;
        while (Date.now() < deadline) {
            const road = await page.evaluate(readRoad);
            assert.notEqual(road.state, 'fight');
            if (road.state === 'storyroute') {
                assert.deepEqual([...seen].sort(), Object.keys(answers));
                await playChapterRoute(page, 3);
                await page.locator('#final').waitFor();
                assert.equal(await page.locator('#fn-title').textContent(), 'Три главы пройдены');
                assert.ok(await page.evaluate(() => game.profile.hasSet('gberserk')));
                await page.locator('#btn-fn-menu').tap();
                assert.match(await page.locator('#btn-play').innerText(), /забег на рекорд/i);
                await page.locator('#btn-play').tap();
                await page.waitForFunction(() => game.state === 'playing');
                assert.equal(await page.evaluate(() => Boolean(game.story)), false);
                await page.locator('#btn-pause').tap();
                await page.locator('#btn-menu').tap();
                await page.waitForFunction(() => game.state === 'menu');
                assert.deepEqual(errors, []);
                console.log('Четыре ответа, эфир, финальный набор и первый свободный забег проверены.');
                return;
            }
            if (await page.locator('#btn-cont').isVisible()) {
                await page.locator('#btn-cont').tap();
            } else if (await page.getByRole('button', { name: /К итогам забега/i }).isVisible()) {
                await page.getByRole('button', { name: /К итогам забега/i }).tap();
            } else if (await page.locator('#btn-again').isVisible()) {
                assert.ok(++retries <= 6, 'слишком много повторов третьей главы');
                await page.locator('#btn-again').tap();
            } else if (road.state === 'playing') {
                if (road.tapForWind) {
                    await page.touchscreen.tap(190, 450);
                } else if (road.question) {
                    const buttons = page.locator('#wq-ans button'), answer = answers[road.questionId];
                    const choices = await buttons.evaluateAll(els => els.map(el => el.lastChild.textContent.trim()));
                    assert.ok(choices.includes(answer), road.question);
                    await buttons.nth(choices.indexOf(answer)).tap();
                    console.log(road.meters, road.questionId, answer);
                    seen.add(road.questionId);
                } else lastSwipe = await avoidObstacle(session, road, lastSwipe);
            }
            await page.waitForTimeout(95);
        }
        throw Error('Не удалось завершить главу 3 и начать свободный забег');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
