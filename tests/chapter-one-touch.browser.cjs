const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

// Fresh profile, real game clock. Read the visible road geometry to place touch gestures.
// No save fixtures, teleports, invulnerability or skipped scenes.
const answers = ['Давай на учебных рублях', 'Расчёт на сближение цен', 'Вторую сделку и комиссии'];

const { readRoad, avoidObstacle } = require('./runner-touch.cjs');
const { playChapterRoute } = require('./story-route-steps.cjs');

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined),
        args: ['--enable-unsafe-swiftshader'],
    });
    try {
        const page = await browser.newPage({ ...devices['Pixel 5'], viewport: { width: 390, height: 844 } });
        page.setDefaultTimeout(90000);
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        await page.route(/telegram\.org/, route => route.abort());
        await page.route(/\/api\//, route => route.fulfill({ json: {} }));
        const session = await page.context().newCDPSession(page);
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
        // Новый игрок сначала видит интро с перепиской — здесь проверяем обычный вход, поэтому пропускаем его
        await page.getByRole('button', { name: 'Пропустить интро' }).tap();
        await page.locator('#pmb-intro').waitFor({ state: 'detached' });
        await page.locator('#guide-next').waitFor();
        for (let i = 0; i < 3; i++) {
            console.log('Обучение:', await page.locator('#guide-title').innerText());
            await page.locator('#guide-next').tap();
        }
        const claim = page.getByRole('dialog', { name: /День 1/ }).locator('#btn-daily');
        assert.ok(await claim.evaluate(el => el === document.activeElement));
        for (const key of ['Tab', 'Shift+Tab']) {
            await page.keyboard.press(key);
            assert.ok(await claim.evaluate(el => el === document.activeElement));
        }
        await claim.tap();
        await page.locator('#daily').waitFor({ state: 'hidden', timeout: 3000 });
        assert.deepEqual(await page.evaluate(() => [game.state, game.profile.data.daily.day, game.profile.usdt, document.activeElement.id]), ['menu', 1, 100, 'btn-play']);
        await page.locator('#btn-play').tap();
        await page.locator('#phone-cutscene').waitFor();
        await page.waitForFunction(() => game.state === 'playing', null, { timeout: 120000 });
        console.log('Вступление просмотрено. Начался зимний забег.');
        const deadline = Date.now() + 12 * 60 * 1000;
        let lastLog = '', lastSwipe = 0, retries = 0;
        const answered = new Set();
        const captured = new Set();
        async function capture(name) {
            if (process.env.CHAPTER_CAPTURES && !captured.has(name)) {
                captured.add(name);
                await page.screenshot({ path: path.join(process.env.CHAPTER_CAPTURES, 'chapter-one-' + name + '.png') });
            }
        }
        while (Date.now() < deadline) {
            const r = await page.evaluate(readRoad);
            const key = [r.state, Math.floor(r.meters / 100), r.charges].join('/');
            if (key !== lastLog) { console.log(key); lastLog = key; }
            assert.notEqual(r.state, 'fight', 'история должна открыть выбор пути');
            if (r.state === 'storyroute') {
                assert.equal(answered.size, 3);
                await capture('route');
                await playChapterRoute(page, 1);
                await page.locator('#story-win').waitFor();
                assert.match(await page.locator('#sw-label').innerText(), /1/);
                await capture('result');
                await page.locator('#btn-sw-meet').tap();
                await page.locator('#ak-a button').first().tap();
                await page.waitForFunction(() => document.querySelector('#ak-step').textContent.includes('2'));
                const second = await page.locator('#ak-q').textContent();
                await page.locator('#btn-ak-skip').tap();
                await page.waitForFunction(() => game.state === 'playing' && game.story?.id === 2);
                assert.equal(await page.locator('#anketa').isVisible(), false);
                await page.reload({ waitUntil: 'domcontentloaded' });
                await page.locator('#boot').waitFor({ state: 'detached' });
                await page.locator('.tile[data-go="tasks"]').tap();
                await page.getByRole('button', { name: /Анкета Гориллы/i }).tap();
                assert.equal(await page.locator('#ak-q').textContent(), second);
                await page.locator('#btn-ak-skip').tap();
                assert.ok(await page.locator('#view-tasks').isVisible());
                assert.equal(await page.locator('#anketa').isVisible(), false);
                const survey = await page.evaluate(() => ({ count: Object.keys(game.profile.data.anketa || {}).length, done: !!game.profile.data.tasksDone?.anketa }));
                assert.deepEqual(survey, { count: 1, done: false });
                await page.locator('#view-tasks [data-back]').tap();
                await page.locator('#btn-play').waitFor();
                assert.deepEqual(errors, []);
                console.log('Первая глава пройдена.', await page.locator('#sw-title').innerText());
                return;
            }
            if (await page.locator('#btn-cont-no').isVisible()) {
                await page.locator('#btn-cont-no').tap();
            } else if (await page.getByRole('button', { name: /К итогам забега/i }).isVisible()) {
                await page.getByRole('button', { name: /К итогам забега/i }).tap();
            } else if (await page.locator('#btn-again').isVisible()) {
                if (++retries > 4) throw Error('Не удалось пройти главу за пять попыток: ' + key);
                console.log('Повтор:', await page.locator('#over-cause').innerText());
                await page.locator('#btn-again').tap();
                await page.waitForFunction(() => !['menu','over'].includes(game.state));
            } else if (r.state === 'playing') {
                if (r.tapForWind) {
                    await page.touchscreen.tap(190, 450);
                } else if (r.question) {
                    await capture('question');
                    const answer = answers.find(text => r.question.includes(text));
                    assert.ok(answer, r.question);
                    await page.getByRole('button', { name: new RegExp(answer) }).tap();
                    answered.add(answer);
                } else {
                    lastSwipe = await avoidObstacle(session, r, lastSwipe);
                }
            }
            await page.waitForTimeout(90);
        }
        throw Error('Глава не завершилась: ' + lastLog);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
