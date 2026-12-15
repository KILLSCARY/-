const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { playChapterRoute } = require('./story-route-steps.cjs');

async function finishChapterAtCheckpoint(page, chapter) {
    // Skip the road here; the chapter touch tests drive it end to end. Use the
    // ordinary checkpoint and confirmation controls to advance the save.
    const road = await page.evaluate(() => {
        const wallet = game.profile.usdt, outstanding = game.usdt - game.credited.usdt;
        game.storyQ = game.storyList(game.story).length;
        game.walls.length = 0;
        game.pendingInput = null;
        game.distance = Math.max(game.distance, game.story.noqDistance || 450);
        game.watchStory();
        return { expected: wallet + outstanding, wallet: game.profile.usdt };
    });
    assert.equal(road.wallet, road.expected, 'золото с дороги сохраняется до первого решения');
    await playChapterRoute(page, chapter);
}

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || (process.platform === 'win32'
            ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/chromium'),
        args: ['--enable-unsafe-swiftshader'],
    });
    try {
        const page = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true });
        const errors = [];
        const caseVideos = [];
        page.on('request', request => { if (/\/video\/case_[^/]+\.mp4/.test(new URL(request.url()).pathname)) caseVideos.push(request.url()); });
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/telegram\.org/, route => route.abort());
        await page.route(/\/api\//, route => route.fulfill({ json: { total: 100, taken: 0, left: 100 } }));
        await page.addInitScript(() => {
            if (localStorage.getItem('pmb_profile')) return;
            localStorage.setItem('pmb_settings', JSON.stringify({ music: false, sfx: false, location: 'winter', modeChosen: true }));
            localStorage.setItem('pmb_profile', JSON.stringify({
                guideVersion: 2, tipsOn: false, phoneSceneSeen: true,
                chapterScenes: { arrival: true, 2: true, 3: true }, daily: { last: new Date().toDateString(), day: 1 },
            }));
        });
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.game?.hub && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
        await page.locator('.tile[data-go="rating"]').click();
        await page.locator('.rate-rules summary').click();
        const rules = page.locator('#rate-rules');
        assert.match(await page.locator('#rate-list').innerText(), /Рейтинг работает в Telegram/);
        assert.match(await rules.innerText(), /золото × 10 \+ метры/);
        const offlineRules = await rules.innerText();
        await page.evaluate(async () => {
            const { prize } = await import('/js/prize.js');
            const top = prize.top;
            const me = { id: '7', rank: 1, name: 'Игрок', score: 500 };
            try {
                prize.top = async () => ({ status: 200, me, top: [me], friends: [me], rules: { kind: 'run' } });
                await game.hub.showRating();
            } finally { prize.top = top; }
        });
        const rankedPlayer = page.locator('#rate-list .rate-row .nm b');
        await rankedPlayer.scrollIntoViewIfNeeded();
        assert.match(await rankedPlayer.textContent(), /Игрок/);
        assert.equal(await page.locator('#rate-score').textContent(), '500');
        await page.getByRole('button', { name: 'Друзья', exact: true }).click();
        assert.equal(await rules.innerText(), offlineRules);
        await page.locator('#view-rating [data-back]').click();
        await page.locator('.tile[data-go="tasks"]').click();
        await page.getByRole('button', { name: /К урокам/ }).click();
        await page.locator('#view-learn [data-back]').click();
        const learnQuest = page.getByRole('button', { name: /К урокам/ });
        assert.equal(await page.evaluate(() => game.hub.current), 'tasks');
        assert.ok(await learnQuest.evaluate(el => el === document.activeElement));
        await learnQuest.press('Enter');
        await page.locator('#learn-start').click();
        await page.locator('.lesson-next').click();
        await page.locator('.lesson-answer[data-ok="true"]').click();
        await page.locator('.lp-fb button').click();
        assert.match(await page.locator('#learn-receipt').innerText(), /Актив/);
        await page.keyboard.press('Escape');
        const readyQuest = page.locator('#quest-list .ready').filter({ hasText: /тренажёр/i });
        assert.ok(await readyQuest.evaluate(el => el === document.activeElement));
        await readyQuest.press('Enter');
        assert.ok(await page.locator('#quest-list .done').filter({ hasText: /тренажёр/i }).isDisabled());
        await page.locator('#view-tasks [data-back]').click();
        await page.locator('.tile[data-go="learn"]').click();
        await page.locator('#view-learn [data-back]').click();
        assert.equal(await page.evaluate(() => game.hub.current), 'run');
        await page.evaluate(() => { game.profile.setCards(210); });
        await page.locator('.tile[data-go="shop"]').click();
        await page.getByRole('button', { name: 'Отправить на смену' }).click();
        assert.ok(await page.getByRole('button', { name: /Забрать через/ }).isDisabled());
        await page.locator('.shift-up button').evaluate(button => { button.click(); button.click(); });
        await page.waitForFunction(() => !game.hub.shiftBuying && game.hub.meta.shift.lvl === 1);
        assert.equal(await page.evaluate(() => game.profile.cards), 160);
        await page.locator('[data-seg="promo"]').click();
        assert.match(await page.locator('#shop-list').innerText(), /обмен NSS на промокоды пока закрыт/i);
        await page.locator('#view-shop [data-back]').click();
        await page.locator('.tile[data-go="map"]').click();
        await page.locator('.map-plate.poi').filter({ hasText: 'БИРЖА' }).tap();
        assert.equal(await page.locator('#map-card h3').textContent(), 'Ночной район');
        await page.locator('#map-go').click();
        assert.match(await page.locator('#map-card').innerText(), /Выход со вклада/);
        assert.equal(await page.evaluate(() => game.hub.cityMap.current()), 'street');
        await page.locator('#map-run').click();
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.game?.hub && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
        assert.match(await page.locator('#tile-map-sub').textContent(), /Ночной район/);
        await page.locator('.tile[data-go="chapters"]').click();
        assert.match(await page.locator('#chapter-list .st-now').innerText(), /0 из 3/);
        await page.evaluate(() => {
            game.profile.data.quiz = { '1.2': 1 };
            game.profile.data.storyBoss = 1;
            game.hub.renderChapters();
        });
        assert.match(await page.locator('#chapter-list .st-now').innerText(), /встреча сохранена/i);
        assert.equal(await page.locator('#chapter-play').textContent(), 'Продолжить сцену');
        await page.evaluate(() => {
            delete game.profile.data.storyBoss;
            delete game.profile.data.quiz['1.2'];
            game.hub.renderChapters();
        });
        await page.locator('#chapter-play').click();
        await page.waitForFunction(() => game.state === 'playing', null, { timeout: 60000 });
        assert.deepEqual(await page.evaluate(() => [game.location, game.story.id]), ['street', 1]);

        // Early card activation and swiping away must grade exactly the selected answer.
        const correct = await page.evaluate(() => {
            if (!game.walls.length) game.spawnStoryWall();
            const wall = game.walls[0];
            for (const plate of wall.plates) plate.position.z = -65;
            game.watchWall();
            return wall.story.a[0];
        });
        const choice = page.locator('#wq-ans button').filter({ hasText: correct });
        await choice.waitFor();
        assert.ok(await choice.evaluate(el => getComputedStyle(el).pointerEvents !== 'none'));
        await choice.press('Enter');
        assert.equal(await page.locator('#wq-hint').textContent(), 'Верно');
        assert.equal(await page.locator('#wq-text').textContent(), await page.evaluate(() => game.walls[0].story.explain));
        assert.equal(await page.locator('#wq-ans .hint i').textContent(), '✓ ВЕРНО');
        const credited = await page.evaluate(() => {
            const wall = game.walls[0];
            game.move(wall.chosenLane === 2 ? -1 : 1);
            const passed = wall.plates.find(p => p.userData.lane === game.lane);
            game.answer(passed);
            return [passed.userData.correct, game.profile.data.quiz[wall.story.id]];
        });
        assert.deepEqual(credited, [false, 1]);

        // A second collision ends the run. The result keeps the correction after the HUD disappears.
        const nextAnswer = await page.evaluate(() => {
            game.spawnStoryWall();
            const wall = game.walls.at(-1);
            game.fx.safe = 0;
            game.stumble = 1;
            game.answer(wall.plates.find(p => !p.userData.correct));
            return wall.story.a[0];
        });
        await page.locator('#record .btn-ghost').waitFor();
        await page.waitForFunction(() => game.recordScreen?.armed);
        await page.locator('#record .btn-ghost').click();
        assert.ok((await page.locator('#over-cause').innerText()).includes(nextAnswer));
        await page.locator('#btn-again').click();
        await page.waitForFunction(() => game.state === 'playing', null, { timeout: 30000 });

        await finishChapterAtCheckpoint(page, 1);
        await page.locator('#story-win').waitFor();
        assert.equal(await page.evaluate(() => game.profile.data.afterPending), 1);
        assert.equal(await page.locator('#btn-razbor').textContent(), 'Начать главу 2');
        await page.locator('#btn-razbor').click();
        await page.waitForFunction(() => game.state === 'playing', null, { timeout: 60000 });
        assert.equal(await page.locator('#anketa').isVisible(), false);
        assert.ok(!await page.evaluate(() => game.profile.data.anketa || game.profile.data.tasksDone?.anketa));
        const followUp = await page.evaluate(() => {
            const firstSign = () => {
                const existing = game.walls.find(w => w.story?.id === '1.4' && !w.answered);
                if (existing) return existing;
                game.spawnWall();
                return game.walls.at(-1);
            };
            const missed = firstSign();
            game.answer(null, missed);
            const pendingAfterMiss = game.profile.data.afterPending;
            // Simulate a fresh attempt; verify both sign selection and one-time payment.
            game.afterSpawned = false;
            const retry = firstSign(), before = game.usdt;
            game.answer(retry.plates.find(p => p.userData.correct));
            const earned = game.usdt - before;
            game.storyAnswer(retry.story, true, retry.storyOf);
            return { sign: retry.story.id, pendingAfterMiss, done: game.profile.data.quiz['1.4'],
                cleared: !game.profile.data.afterPending, earned, afterRepeat: game.usdt - before,
                expected: retry.storyOf.answerUsdt, location: game.location };
        });
        assert.deepEqual(followUp, { sign: '1.4', pendingAfterMiss: 1, done: 1, cleared: true, earned: followUp.expected,
            afterRepeat: followUp.expected, expected: followUp.expected, location: 'street' });
        assert.ok(followUp.earned > 0);
        await finishChapterAtCheckpoint(page, 2);
        await page.locator('#btn-razbor').click();
        await page.waitForFunction(() => game.state === 'playing', null, { timeout: 60000 });
        await finishChapterAtCheckpoint(page, 3);
        await page.locator('#final').waitFor();
        assert.equal(await page.locator('#fn-title').textContent(), 'Три главы пройдены');
        assert.equal(await page.locator('#fn-ph b').isVisible(), false);
        assert.deepEqual(await page.evaluate(() => [game.profile.data.story, game.storyDone, game.profile.hasSet('gberserk')]), [3, true, true]);
        await page.locator('#btn-fn-menu').click();

        // Delayed prize confirmations can update the saved place after leaving the result.
        await page.evaluate(async () => {
            const { prize } = await import('/js/prize.js');
            const orig = Object.getOwnPropertyDescriptor(prize, 'online'), claim = prize.claim;
            Object.defineProperty(prize, 'online', { configurable: true, value: true });
            prize.claim = () => new Promise(resolve => { window.confirmTestPrize = resolve; });
            const recorded = new Promise(resolve => { window.recordTestVictory = resolve; });
            window.testFinal = game.showFinal(recorded).finally(() => {
                Object.defineProperty(prize, 'online', orig);
                prize.claim = claim;
            });
        });
        await page.locator('#final').waitFor();
        assert.match(await page.locator('#fn-text').innerText(), /Проверяем/);
        assert.equal(await page.evaluate(() => typeof window.confirmTestPrize), 'undefined');
        await page.locator('#btn-fn-menu').click();
        await page.evaluate(() => recordTestVictory());
        await page.evaluate(async () => { confirmTestPrize({ place: 17, left: 83 }); await testFinal; });
        assert.equal(await page.locator('#final').isVisible(), false);
        assert.equal(await page.evaluate(() => game.profile.data.place), 17);
        await page.evaluate(() => game.showFinal());
        assert.match(await page.locator('#fn-text').innerText(), /№17/);
        assert.equal(await page.locator('#fn-ph b').isVisible(), true);
        await page.locator('#btn-fn-menu').click();
        await page.locator('.tile[data-go="chapters"]').click();
        assert.deepEqual(await page.locator('.st-done .ch-phrase b').allTextContents(), ['ЗОЛОТО', 'СИГНАЛ', 'КАПИТАЛ']);
        await page.locator('#view-chapters [data-back]').click();
        await page.locator('.tile[data-go="cases"]').click();
        assert.deepEqual(caseVideos, [], 'browsing the case catalogue does not download videos');
        assert.match(await page.locator('.cs-prizes').innerText(), /800–1\s500 золота/);
        const funds = await page.evaluate(() => {
            const hub = game.hub;
            game.profile.gift(150000);
            hub.render();
            const ask = hub.askCase;
            hub.askCase = () => new Promise(resolve => { window.answerCase = resolve; });
            window.restoreCase = () => { hub.askCase = ask; };
            return [game.profile.usdt, game.profile.data.chests];
        });
        const buttons = ['.cs-open', '.cs-x5', '.cs-chest'];
        for (const first of buttons) {
            await page.locator(first).click();
            const pending = await page.evaluate(() => [game.profile.usdt, game.profile.data.chests]);
            const repeated = await page.evaluate(selectors => {
                for (const sel of selectors) document.querySelector(sel)?.click();
                return [game.profile.usdt, game.profile.data.chests];
            }, buttons);
            assert.deepEqual(repeated, pending, 'pending case purchase cannot debit gold or chests again');
            for (const sel of buttons) assert.ok(await page.locator(sel).isDisabled());
            await page.evaluate(() => answerCase({ status: 503 }));
            await page.waitForFunction(() => !game.hub.opening);
            assert.deepEqual(await page.evaluate(() => [game.profile.usdt, game.profile.data.chests]), funds);
        }
        await page.locator('.cs-open').click();
        await page.locator('#view-cases [data-back]').click();
        await page.evaluate(() => { answerCase({ status: 0 }); restoreCase(); });
        await page.waitForFunction(() => !game.hub.opening);
        assert.equal(await page.locator('#case-open').isVisible(), false, 'late prize keeps the current screen');
        await page.locator('.tile[data-go="cases"]').click();
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.locator('.cs-open').click();
        await page.locator('#btn-case-ok').click();
        const beforeBatch = await page.evaluate(() => {
            game.profile.data.up.x2 = 5;
            game.hub.askCase = async () => ({ status: 200, index: 3, r: 'rare', amount: 0, meta: game.hub.meta });
            return game.profile.usdt;
        });
        await page.locator('.cs-x5').tap();
        assert.equal(await page.locator('.many-grid .cell').filter({ hasText: /уровень 6/ }).count(), 1);
        assert.equal(await page.locator('.many-grid .cell').filter({ hasText: /3\s000 золота.*вместо уровня/ }).count(), 4);
        assert.equal(await page.evaluate(() => game.profile.usdt), beforeBatch - 12500 + 12000);
        await page.getByRole('button', { name: 'Готово', exact: true }).tap();
        assert.equal(await page.evaluate(() => game.profile.usdt), beforeBatch - 500);
        await page.locator('[data-ct="boosts"]').tap();
        await page.evaluate(async () => {
            const { prize } = await import('/js/prize.js');
            const online = Object.getOwnPropertyDescriptor(prize, 'online'), buy = prize.cardBuy;
            game.profile.setCards(7);
            Object.defineProperty(prize, 'online', { configurable: true, value: true });
            prize.cardBuy = () => new Promise(resolve => { window.rejectPerk = resolve; });
            window.restorePerk = () => { Object.defineProperty(prize, 'online', online); prize.cardBuy = buy; };
            game.hub.render();
        });
        const boost = page.locator('.card-store').filter({ has: page.getByRole('heading', { name: 'Двойное золото' }) });
        assert.match(await boost.innerText(), /останется 2/);
        await boost.getByRole('button', { name: 'Купить за 5 слитков' }).tap();
        await page.evaluate(() => game.hub.render());
        assert.ok(await boost.locator('button').isDisabled());
        await page.evaluate(() => rejectPerk({ status: 503 }));
        await page.waitForFunction(() => !game.hub.buyingPerk);
        assert.equal(await page.evaluate(() => game.profile.cards), 7);
        assert.doesNotMatch(await boost.innerText(), /В запасе:/);
        await page.evaluate(() => restorePerk());
        await page.locator('#view-cases [data-back]').click();
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => game.state === 'playing', null, { timeout: 30000 });
        const score = await page.evaluate(() => {
            game.distance = 100;
            game.usdt = 100;
            game.best = 0;
            const before = game.profile.usdt;
            game.gameOver('caught');
            return { best: game.best, score: game.score(), wallet: game.profile.usdt - before, route: game.location };
        });
        assert.deepEqual(score, { best: 900, score: 900, wallet: 80, route: 'street' });
        assert.match(await page.locator('#over-wallet').textContent(), /потеряно 20 золота/);
        assert.deepEqual(errors, []);
        console.log('Verified map selection, three chapters, sign 1.4, delayed prize, single/batch/chest purchases and net score.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
