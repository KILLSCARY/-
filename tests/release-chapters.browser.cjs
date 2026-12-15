const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const gameUrl = process.env.GAME_URL || 'http://127.0.0.1:8099/';
const routes = ['station', 'margin', 'exam'];
const rewards = [3000, 6000, 12000];

async function menu(page) {
    await page.waitForFunction(() => window.game?.state === 'menu' && !game.heroLoading && !document.querySelector('#boot'),
        null, { timeout: 90000 });
}

async function balance(page) {
    return page.evaluate(() => {
        const d = game.profile.data;
        return { chapter: d.story, wallet: game.profile.usdt, paid: d.bossPaid || {}, history: d.storyRoutes || {}, cards: d.cards };
    });
}

async function visibleOnScreen(page, control) {
    await control.waitFor();
    const box = await control.boundingBox(), view = page.viewportSize();
    assert.ok(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= view.width + 1 &&
        box.y + box.height <= view.height + 1, 'Control outside the viewport: ' + JSON.stringify(box));
}

async function playActivity(page, chapter, mobile, nightChoice) {
    const frame = page.frameLocator('iframe#chapter-activity');
    const station = frame.locator('#action');
    const action = id => frame.locator('[data-action="' + id + '"]');
    async function press(control) {
        await visibleOnScreen(page, control);
        // Consecutive screens reuse button coordinates; perform a new intentional press.
        await page.waitForTimeout(380);
        if (mobile) await control.tap();
        else await control.click();
    }
    if (chapter === 1) {
        await frame.locator('#scene[data-state="ready"]').waitFor();
        await press(station);
        await frame.locator('#scene[data-state="single-result"]').waitFor();
        assert.equal(await frame.locator('#result-value').innerText(), '−200 ₽');
        await press(station);
        await frame.locator('#scene[data-state="pair-ready"]').waitFor();
        await press(station);
        await frame.locator('#scene[data-state="pair-result"]').waitFor();
        assert.deepEqual(await Promise.all(['left-value','right-value','result-value'].map(id => frame.locator('#' + id).innerText())),
            ['−200 ₽', '+300 ₽', '+100 ₽']);
        return { step: 'pair-result', outcome: 'paired', finish: station };
    }
    if (chapter === 2) {
        assert.match(await frame.locator('[data-venue="forex"]').innerText(), /40\s*₽/);
        await press(action(nightChoice));
        const reserve = nightChoice === 'trim' ? /Свободно\s+60\s*₽/ : /Свободно\s+160\s*₽/;
        assert.match(await frame.locator('[data-venue="forex"]').innerText(), reserve);
        return { step: nightChoice, outcome: nightChoice, finish: action('finish') };
    }
    await press(action('reveal'));
    await press(action('signal'));
    await press(action('open'));
    assert.match(await frame.locator('#console').innerText(), /−1\s*₽/);
    await press(action('retry'));
    await press(action('skip'));
    assert.match(await frame.locator('#console').innerText(), /0\s*₽/);
    return { step: 'passed', outcome: 'skip', finish: action('finish') };
}

async function checkChapter(browser, chapter, mobile) {
    const viewport = mobile ? { width: 320, height: 568 } : { width: 1280, height: 800 };
    const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
    const select = control => mobile ? control.tap() : control.click();
    const route = routes[chapter - 1];
    const branch = page.locator('#story-route button[data-route="' + route + '"]');
    const exit = page.locator('#story-route [data-route-action="menu"]');
    const errors = [], failedRequests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('requestfailed', request => {
        if (request.url().startsWith(gameUrl)) failedRequests.push([new URL(request.url()).pathname, request.failure()?.errorText]);
    });
    page.setDefaultTimeout(15000);
    try {
        await page.route(/telegram\.org/, r => r.abort());
        await page.route('**/api/**', r => r.fulfill({ json: {} }));
        // Seed the encounter before the branch is chosen. Reloads use the game's own save.
        await page.addInitScript(chapter => {
            if (self !== top || localStorage.getItem('pmb_profile')) return;
            localStorage.setItem('pmb_settings', JSON.stringify({ quality: 'low', music: false, sfx: false }));
            localStorage.setItem('pmb_profile', JSON.stringify({
                storyVersion: 2, story: chapter - 1, beaten: chapter - 1, storyBoss: chapter,
                usdt: 100, cards: 12, guideVersion: 2, tipsOn: false, phoneSceneSeen: true,
                chapterScenes: { arrival: true, 2: true, 3: true }, daily: { day: 1, last: new Date().toDateString() },
            }));
        }, chapter);
        await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
        await menu(page);
        const initial = await balance(page);
        if (chapter === 1) {
            await select(page.locator('.tile[data-go="chapters"]'));
            await select(page.locator('#chapter-play'));
        } else {
            await select(page.locator('#btn-play'));
        }
        await select(branch);
        await visibleOnScreen(page, exit);
        const next = await playActivity(page, chapter, mobile, mobile ? 'trim' : 'close');
        await page.waitForFunction(step => game.profile.data.storyRouteDraft?.step === step, next.step);
        assert.deepEqual(await balance(page), initial, 'the activity pays only after confirmation');
        await select(exit);
        await menu(page);
        assert.deepEqual(await balance(page), initial, 'leaving the encounter paid a reward');
        await select(page.locator('#btn-play'));
        await visibleOnScreen(page, next.finish);
        await page.reload({ waitUntil: 'domcontentloaded' });
        await menu(page);
        await select(page.locator('#btn-play'));
        await visibleOnScreen(page, next.finish);
        assert.deepEqual(await balance(page), initial, 'reload changed story progress');
        await select(next.finish);
        await page.locator(chapter === 3 ? '#final' : '#story-win').waitFor();
        const completed = await balance(page);
        assert.deepEqual(completed, {
            chapter, wallet: initial.wallet + rewards[chapter - 1], cards: initial.cards,
            paid: { ...initial.paid, [chapter]: 1 },
            history: { ...initial.history, [chapter]: { route, outcome: next.outcome } },
        });
        await select(page.locator(chapter === 3 ? '#btn-fn-menu' : '#btn-sw-menu'));
        await page.reload({ waitUntil: 'domcontentloaded' });
        await menu(page);
        assert.deepEqual(await balance(page), completed);
        assert.ok(await page.evaluate(() => !game.profile.data.storyRouteDraft && !game.profile.data.storyBoss));

        await select(page.locator('#btn-settings'));
        const preview = page.locator('#view-settings [data-fight="' + (chapter - 1) + '"]');
        await select(preview);
        await select(branch);
        const demo = await playActivity(page, chapter, mobile, mobile ? 'close' : 'trim');
        // The confirmation may replace the previous decision at the same coordinates.
        await page.waitForTimeout(380);
        await select(demo.finish);
        await preview.waitFor();
        assert.ok(await preview.evaluate(el => el === document.activeElement));
        assert.deepEqual(await balance(page), completed, 'replaying the chapter in Settings must not award it twice');
        assert.deepEqual(errors, []);
        console.log('PASS', viewport.width, 'chapter', chapter, next.step, completed.wallet, 'preview', demo.step);
    } catch (error) {
        const screen = await page.locator('body').innerText({ timeout: 2000 });
        console.error('Chapter', chapter, viewport.width, 'browser errors:', errors, 'requests:', failedRequests, 'screen:', screen.slice(0, 360));
        throw error;
    } finally { await page.close(); }
}

async function checkRoadCard(browser, chapter, mobile) {
    const viewport = mobile ? { width: 320, height: 568 } : { width: 1280, height: 800 };
    const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
    const press = control => mobile ? control.tap() : control.click();
    try {
        await page.route(/telegram\.org/, route => route.abort());
        await page.route('**/api/**', route => route.fulfill({ json: {} }));
        await page.addInitScript(chapter => {
            if (self !== top || localStorage.getItem('pmb_profile')) return;
            localStorage.setItem('pmb_best', '1000000');
            localStorage.setItem('pmb_settings', JSON.stringify({ quality: 'low', music: false, sfx: false }));
            localStorage.setItem('pmb_profile', JSON.stringify({
                storyVersion: 2, story: chapter - 1, beaten: chapter - 1, earned: 100000, guideVersion: 2, tipsOn: false,
                phoneSceneSeen: true, chapterScenes: { arrival: true, 2: true, 3: true },
                daily: { day: 1, last: new Date().toDateString() },
            }));
        }, chapter);
        await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
        await menu(page);
        await press(page.locator('#btn-play'));
        await page.waitForFunction(() => game.state === 'playing', null, { timeout: 60000 });
        const { question, count } = await page.evaluate(() => {
            // Shorten the approach to the normal first question without choosing an answer.
            const first = game.story.questions[0];
            const wall = game.walls.find(wall => wall.story?.id === first.id);
            if (wall) {
                for (const plate of wall.plates) plate.position.z = -66;
            } else game.nextWallAt = game.distance + 66;
            return { question: first, count: game.story.questions.length };
        });
        const card = page.locator('#wall-q');
        const prompt = card.locator('#wq-text');
        await visibleOnScreen(page, card);
        assert.equal(await prompt.innerText(), question.q);
        assert.equal(await card.locator('#wq-type').innerText(), 'Вопрос 1 из ' + count);
        const options = card.locator('#wq-ans button');
        assert.equal(await options.count(), 3);
        for (const button of await options.all()) await visibleOnScreen(page, button);
        const correct = chapter === 2 ? !mobile : mobile;
        await press(options.filter({ hasText: question.a[correct ? 0 : 1] }));
        assert.equal(await prompt.innerText(), question.explain);
        assert.equal(await card.locator('#wq-hint').innerText(), correct ? 'Верно' : 'Разбор ответа');
        assert.match(await options.filter({ hasText: question.a[0] }).innerText(), /ВЕРНО/i);
        if (!correct) assert.match(await options.filter({ hasText: question.a[1] }).innerText(), /ТВОЙ ВЫБОР/i);
        await visibleOnScreen(page, prompt);
        await page.waitForFunction(id => game.wqShown?.story?.id === id && game.wqShown.answered, question.id);
        const signed = await page.evaluate(id => Boolean(JSON.parse(localStorage.getItem('pmb_profile')).quiz?.[id]), question.id);
        assert.equal(signed, correct);
        // Isolate a loss immediately after this answer, before any future question or prize.
        await page.evaluate(() => { if (game.state === 'playing') game.gameOver('wall'); });
        const lastReply = page.locator('#over-road-reply p');
        await lastReply.waitFor();
        await page.locator('.over-card').evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)));
        await visibleOnScreen(page, lastReply);
        assert.equal(await lastReply.innerText(), question.explain);
        console.log('PASS', viewport.width, 'road', question.id, correct ? 'correct' : 'wrong', 'inline and result');
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
    try {
        for (const mobile of [true, false]) {
            for (const chapter of [1, 2, 3]) {
                await checkChapter(browser, chapter, mobile);
                await checkRoadCard(browser, chapter, mobile);
            }
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
