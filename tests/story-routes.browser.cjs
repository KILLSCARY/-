const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const scenarios = [
    { wrongPath: 'screen', wrong: 'loss', path: 'kiosk', answer: 'sent', phrase: 'ЗОЛОТО', reward: 3000 },
    { wrongPath: 'ledger', wrong: 'assets', path: 'board', answer: 'bid', phrase: 'СИГНАЛ', reward: 6000, memory: /09:10/ },
    { wrongPath: 'mic', wrong: 'gross', path: 'desk', answer: 'pending', phrase: 'КАПИТАЛ', reward: 12000, memory: /98 ₽/ },
];

async function waitForMenu(page) {
    await page.waitForFunction(() => window.game?.state === 'menu' && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
}

async function checkChapter(browser, chapter, history) {
    const test = scenarios[chapter - 1], viewport = chapter === 2 ? { width: 390, height: 844 } : { width: 320, height: 568 };
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true });
    try {
        const errors = [], leads = [], fightFiles = [];
        page.setDefaultTimeout(15000);
        page.on('pageerror', e => errors.push(e.message));
        page.on('request', request => {
            const file = new URL(request.url()).pathname;
            if (['/js/fight.js', '/js/fightrules.js', '/js/maskscene.js'].includes(file)) fightFiles.push(file);
        });
        await page.route(/telegram\.org/, r => r.abort());
        await page.route(/\/api\//, r => {
            if (/lead|apply/i.test(r.request().url() + (r.request().postData() || ''))) leads.push(r.request().url());
            return r.fulfill({ json: {} });
        });
        await page.addInitScript(({ chapter, history }) => {
            if (localStorage.getItem('pmb_profile')) return;
            localStorage.setItem('pmb_profile', JSON.stringify({
                story: chapter - 1, beaten: chapter - 1, storyBoss: chapter, storyRoutes: history,
                guideVersion: 2, tipsOn: false, phoneSceneSeen: true, chapterScenes: { arrival: true, 2: true, 3: true },
                usdt: 100, cards: 12, cardPerks: { x2: 1 }, daily: { day: 1, last: new Date().toDateString() },
            }));
            localStorage.setItem('pmb_settings', JSON.stringify({ quality: 'low', music: false, sfx: false }));
        }, { chapter, history });
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
        const screen = page.locator('#story-route'), next = screen.locator('[data-route-action="continue"]');
        // Give a newly displayed control time to accept an intentional tap at the old control's coordinates.
        const tap = async locator => { await locator.waitFor(); await page.waitForTimeout(380); await locator.tap(); };
        const open = async from => {
            await waitForMenu(page);
            if (from === 'chapters') {
                await page.locator('.tile[data-go="chapters"]').tap();
                await page.locator('#chapter-play').tap();
            } else if (from === 'map') {
                await page.locator('.tile[data-go="map"]').tap();
                assert.match(await page.locator('#map-card').innerText(), /продолжи с места выбора/i);
                await page.locator('#map-story').tap();
            } else {
                await page.locator('#btn-play').tap();
            }
            await screen.waitFor();
        };
        const read = () => page.evaluate(() => {
            const d = game.profile.data;
            return { story: d.story, wallet: game.profile.usdt, cards: game.profile.cards, boost: d.cardPerks.x2,
                draft: d.storyRouteDraft, history: d.storyRoutes, checkpoint: d.storyBoss };
        });
        await open(['menu', 'chapters', 'map'][chapter - 1]);
        if (test.memory) assert.match(await screen.locator('#route-memory').innerText(), test.memory);
        assert.equal(await screen.locator('[data-route]').count(), 3);
        assert.equal((await read()).boost, 1);
        const choicesFor = id => screen.locator('[data-choice="' + id + '"]');
        await tap(screen.locator('[data-route="' + test.wrongPath + '"]'));
        await tap(choicesFor(test.wrong));
        const feedback = await screen.locator('#route-text').innerText();
        assert.ok(feedback.trim());
        await tap(screen.locator('[data-route-action="menu"]'));
        await open('menu');
        assert.equal(await screen.locator('#route-text').innerText(), feedback);
        await tap(screen.locator('[data-route-action="retry"]'));
        assert.equal(await screen.locator('[data-choice]').count(), 2);
        await tap(screen.locator('[data-route-action="paths"]'));
        await tap(screen.locator('[data-route="' + test.path + '"]'));
        await tap(choicesFor(test.answer));
        const outcome = await screen.locator('#route-text').innerText();
        assert.notEqual(outcome, feedback);
        const pending = await read();
        assert.deepEqual(pending.draft, { chapter, route: test.path, choice: test.answer });
        assert.deepEqual([pending.wallet, pending.story, pending.cards, pending.boost], [100, chapter - 1, 12, 1]);
        await page.reload({ waitUntil: 'domcontentloaded' });
        await open('menu');
        assert.equal(await screen.locator('#route-text').innerText(), outcome);
        await next.tap();
        const result = page.locator(chapter === 3 ? '#final' : '#story-win');
        await result.waitFor();
        if (chapter !== 3) assert.ok((await page.locator('#sw-title').textContent()).trim());
        await page.locator(chapter === 3 ? '#btn-fn-menu' : '#btn-sw-menu').tap();
        await page.reload({ waitUntil: 'domcontentloaded' });
        await waitForMenu(page);
        const done = await read();
        assert.deepEqual([done.wallet, done.story, done.cards, done.boost], [100 + test.reward, chapter, 12, 1]);
        assert.ok(!done.draft && !done.checkpoint);
        assert.deepEqual(done.history[chapter], { route: test.path, outcome: test.answer });
        await page.locator('.tile[data-go="chapters"]').tap();
        const card = page.locator('.chapter.st-done').nth(chapter - 1);
        assert.equal(await card.locator('.ch-phrase b').textContent(), test.phrase);
        assert.ok((await card.innerText()).includes(outcome), 'история главы хранит увиденное последствие');
        assert.deepEqual(errors, []);
        assert.deepEqual(leads, []);
        assert.deepEqual(fightFiles, [], 'во время сюжетного выбора боевые модули не загружаются');
        console.log(chapter, viewport.width, test.path, test.answer, done.wallet, test.phrase);
        return done.history;
    } finally { await page.close(); }
}

async function checkPreview(browser) {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
    try {
        const calls = [], errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/telegram\.org/, r => r.abort());
        await page.route('**/api/prize', r => {
            calls.push(r.request().postDataJSON()?.action);
            return r.fulfill({ json: {} });
        });
        await page.addInitScript(() => {
            localStorage.setItem('pmb_profile', JSON.stringify({
                storyVersion: 2, story: 1, beaten: 1, storyBoss: 2, storyRouteDraft: { chapter: 2, route: 'ledger', choice: 'assets' },
                storyRoutes: { 1: { route: 'kiosk', outcome: 'sent' } }, usdt: 630, cards: 17, chests: 1,
                cardPerks: { x2run: 1 }, guideVersion: 2, tipsOn: false, daily: { day: 1, last: new Date().toDateString() },
            }));
        });
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
        await waitForMenu(page);
        await page.locator('#btn-settings').tap();
        await page.evaluate(async () => { (await import('/js/tg.js')).tg.initData = 'preview-fixture'; });
        const profile = () => page.evaluate(() => [JSON.stringify(game.profile.data), localStorage.getItem('pmb_profile')]);
        const before = await profile();
        const startCalls = calls.length;
        const card = page.locator('#view-settings [data-fight="1"]'), route = page.locator('#story-route');
        await card.tap();
        assert.equal(await route.locator('[data-route]').count(), 3, 'просмотр начинается с игровой сцены и двух альтернатив, даже если у игрока есть черновик');
        await route.locator('[data-route="board"]').press('Enter');
        await route.locator('[data-choice="bid"]').press('Enter');
        await route.getByRole('button', { name: 'Закрыть просмотр' }).press('Enter');
        assert.ok(await card.evaluate(el => el === document.activeElement));
        await card.tap();
        await route.getByRole('button', { name: 'К настройкам' }).press('Enter');
        assert.equal(await page.evaluate(() => game.hub.current), 'settings');
        assert.deepEqual(await profile(), before);
        assert.deepEqual(calls.slice(startCalls), []);
        assert.deepEqual(errors, []);
        console.log('Предпросмотр и выход сохранили профиль целиком, серверных запросов нет.');
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
    try {
        await checkPreview(browser);
        let history = {};
        for (let chapter = 1; chapter <= 3; chapter++) history = await checkChapter(browser, chapter, history);
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
