const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { readRoad, avoidObstacle } = require('./runner-touch.cjs');
const { playChapterRoute } = require('./story-route-steps.cjs');

const answers = {
    '1.4': 'Пересчитай по своим ценам', '2.1': 'Сегодня пропустим',
    '2.2': 'И покупку, и продажу', '2.3': 'Закрыть по два на каждой', '2.4': 'На Forex не хватает 40 ₽',
};

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined),
        args: ['--enable-unsafe-swiftshader'],
    });
    try {
        const page = await browser.newPage({ ...devices['Pixel 5'], viewport: { width: 390, height: 844 } });
        page.setDefaultTimeout(80000);
        const errors = [];
        page.on('pageerror', err => { errors.push(err.message); console.error(err.message); });
        await page.route(/telegram\.org/, route => route.abort());
        await page.route(/\/api\//, route => route.fulfill({ json: {} }));
        // Only chapter one's completion is seeded. All signs, travel and decisions use normal input.
        await page.addInitScript(() => {
            if (localStorage.getItem('pmb_profile')) return;
            localStorage.setItem('pmb_profile', JSON.stringify({
                story: 1, beaten: 1, mizBeaten: true, usdt: 3750, earned: 750, afterPending: 1,
                quiz: { '1.1': 1, '1.2': 1, '1.3': 1 }, bossPaid: { 1: 1 }, chapterScenes: { arrival: true },
                guideVersion: 2, phoneSceneSeen: true, daily: { last: new Date().toDateString(), day: 1 },
            }));
        });
        const session = await page.context().newCDPSession(page);
        const captured = new Set();
        async function capture(key) {
            if (!process.env.CHAPTER_CAPTURES || captured.has(key)) return;
            captured.add(key);
            await page.screenshot({ path: path.join(process.env.CHAPTER_CAPTURES, 'chapter-two-' + key + '.png'), scale: 'css' });
        }
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
        await page.locator('#phone-cutscene-text').waitFor({ state: 'attached' });
        await page.evaluate(() => {
            const caption = document.querySelector('#phone-cutscene-text');
            const spoken = window.chapterCaptions = [];
            new MutationObserver(() => spoken.push(caption.textContent)).observe(caption, { childList: true });
            const wall = document.querySelector('#wall-q'), fan = document.querySelector('#vent-q');
            const observeSigns = new MutationObserver(() => {
                if (!wall.hidden && !fan.hidden) window.overlappingRoadPrompts = true;
            });
            for (const panel of [wall, fan]) observeSigns.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
        });
        await page.locator('#boot').waitFor({ state: 'detached', timeout: 150000 });
        await page.locator('#btn-play').tap();
        await page.locator('#phone-cutscene').waitFor();
        await page.locator('#phone-cutscene-text').filter({ hasText: /\S/ }).waitFor();
        await capture('intro');
        await page.waitForFunction(() => game.state === 'playing', null, { timeout: 150000 });
        assert.deepEqual(await page.evaluate(() => [game.location, game.story.id]), ['street', 2]);
        const captions = await page.evaluate(() => window.chapterCaptions.filter(Boolean));
        assert.equal(captions.length, 3, 'each subtitle is announced once');
        assert.equal(new Set(captions).size, 3);
        console.log('Ночное вступление просмотрено. Забег начался.');
        let retries = 0, lastSwipe = 0, lastProgress = '';
        const seen = new Set();
        const deadline = Date.now() + 15 * 60 * 1000;
        while (Date.now() < deadline) {
            const r = await page.evaluate(readRoad);
            const progress = [r.state, Math.floor(r.meters / 200), r.charges, r.phase].join('/');
            if (progress !== lastProgress) { console.log(progress); lastProgress = progress; }
            assert.notEqual(r.state, 'fight', 'на кордоне должен появиться выбор пути');
            if (r.state === 'storyroute') {
                await capture('route');
                assert.deepEqual([...seen].sort(), Object.keys(answers));
                const result = await page.evaluate(() => ({
                    charges: game.charges(),
                    saved: game.profile.data.storyBoss, quiz: Object.keys(game.profile.data.quiz),
                }));
                const explanation = await page.evaluate(() => game.story.questions.at(-1).explain);
                const review = page.locator('#route-review');
                const paths = await page.locator('#route-actions [data-route]').allTextContents();
                await review.locator('summary').tap();
                assert.ok((await review.locator('p').innerText()).includes(explanation));
                await review.locator('summary').tap();
                assert.deepEqual(await page.locator('#route-actions [data-route]').allTextContents(), paths);
                assert.equal(result.charges, 4);
                assert.equal(result.saved, 2);
                assert.ok(Object.keys(answers).every(id => result.quiz.includes(id)));
                assert.equal(await page.evaluate(() => !!window.overlappingRoadPrompts), false);
                await playChapterRoute(page, 2);
                await page.locator('#story-win').waitFor();
                await page.locator('#btn-sw-menu').tap();
                assert.deepEqual(errors, []);
                console.log('Ночной маршрут завершён:', JSON.stringify(result));
                return;
            }
            if (await page.locator('#btn-cont').isVisible()) {
                await page.locator('#btn-cont').tap();
            } else if (await page.getByRole('button', { name: /К итогам забега/i }).isVisible()) {
                await page.getByRole('button', { name: /К итогам забега/i }).tap();
            } else if (await page.locator('#btn-again').isVisible()) {
                assert.ok(++retries <= 5, 'Слишком много поражений по дороге');
                console.log('Повтор:', await page.locator('#over-cause').innerText());
                await page.locator('#btn-again').tap();
            } else if (r.state === 'playing') {
                if (r.tapForWind) await page.touchscreen.tap(190, 450);
                else if (r.question) {
                    const value = answers[r.questionId];
                    assert.ok(value, r.question);
                    const heading = await page.locator('#wq-type').textContent();
                    assert.equal(heading, r.questionId === '1.4' ? 'Бонус главы 1' : 'Вопрос ' + r.questionId.split('.')[1] + ' из 4');
                    console.log(r.meters, r.questionId, r.question.replaceAll('\n', ' '));
                    await capture(r.questionId);
                    // The lane arrow is a separate element. Compare the answer text exactly (4 vs 104, 200 vs 1 200).
                    const buttons = page.locator('#wq-ans button');
                    const choices = await buttons.evaluateAll(els => els.map(b => b.lastChild.textContent.trim()));
                    assert.ok(choices.includes(value), JSON.stringify(choices));
                    await buttons.nth(choices.indexOf(value)).tap();
                    seen.add(r.questionId);
                } else lastSwipe = await avoidObstacle(session, r, lastSwipe);
            }
            await page.waitForTimeout(95);
        }
        throw Error('Не удалось дойти до развилки: ' + lastProgress);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
