// Start the game server and set GAME_URL, PLAYWRIGHT_MODULE and CHROMIUM_PATH if needed.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || (process.platform === 'win32'
            ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/chromium'),
        headless: true, args: ['--enable-unsafe-swiftshader'],
    });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        await page.route('https://telegram.org/**', route => route.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pmb_settings', JSON.stringify({ music: false, sfx: false, modeChosen: true }));
            localStorage.setItem('pmb_profile', JSON.stringify({ exam: true, anketa: { test: true }, guideVersion: 2 }));
        });
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8001/');
        await page.waitForFunction(() => window.game?.hub && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
        await page.evaluate(() => {
            document.querySelector('#daily').hidden = true;
            game.setQuality('medium');
            game.freeBoss = { name: 'Проверка', opponent: 'mizulina', free: true };
            void game.startStoryFight(true);
        });
        await page.waitForFunction(() => game.fight?.phase === 'fight', null, { timeout: 40000 });
        await page.evaluate(() => {
            const fight = game.fight, input = fight.input.bind(fight);
            window.pressedMoves = [];
            fight.input = (move, buffered) => {
                if (!buffered) pressedMoves.push(move);
                return input(move, buffered);
            };
        });
        await page.locator('#fb-dodge').press('Enter');
        await page.locator('#fb-block').focus();
        await page.keyboard.down('Space');
        assert.equal(await page.evaluate(() => game.fight.holdBlock), true);
        await page.keyboard.up('Space');
        assert.equal(await page.evaluate(() => game.fight.holdBlock), false);
        assert.deepEqual(await page.evaluate(() => pressedMoves), ['dodge', 'block']);
        const result = await page.evaluate(async () => {
            const fight = game.fight;
            const geometry = new Set(), textures = new Set(), shared = new Set();
            fight.group.traverse(o => {
                if (o.isSkinnedMesh) {
                    geometry.add(o.geometry);
                    for (const m of [].concat(o.material)) {
                        for (const t of Object.values(m)) if (t?.isTexture) textures.add(t);
                    }
                }
                if (o.isSprite) { shared.add(o.geometry); shared.add(o.material.map); }
            });
            const observe = resources => {
                let disposed = 0;
                for (const r of resources) r.addEventListener('dispose', () => disposed++);
                return () => ({ count: resources.size, disposed });
            };
            const meshes = observe(geometry), surfaces = observe(textures), effects = observe(shared);
            let completions = 0, projectileError = null;
            fight.opts.onEnd = () => { completions++; };
            // The first Nikita projectile must work while its detailed model is still loading.
            try { fight.tomato(...fight.f, fight.f[1].root.position.clone()); }
            catch (e) { projectileError = e.message; }
            game.render();
            const before = game.renderer.info.memory.geometries;
            fight.fast = true;
            fight.finish();
            fight.dispose();
            game.abortFight();
            await new Promise(resolve => setTimeout(resolve, 120));
            return { meshes: meshes(), surfaces: surfaces(), sharedEffects: effects(), before,
                after: game.renderer.info.memory.geometries, completions, projectileError,
                resultVisible: !!document.querySelector('#fight .f-result') };
        });
        console.log(JSON.stringify(result));
        assert.ok(result.meshes.count > 0);
        assert.equal(result.meshes.disposed, result.meshes.count, 'all fighter geometries released exactly once');
        assert.equal(result.surfaces.disposed, result.surfaces.count, 'all fighter textures released exactly once');
        assert.equal(result.sharedEffects.disposed, 0, 'global spark texture and Three.js sprite geometry preserved');
        assert.equal(result.completions, 0, 'leaving the result cancels its automatic transition');
        assert.equal(result.resultVisible, false);
        assert.equal(result.projectileError, null);
        const start = (opponent) => {
            game.freeBoss = { name: 'Проверка', opponent, free: true };
            void game.startStoryFight(true);
        };
        await page.evaluate(start, 'mizulina');
        await page.waitForFunction(() => game.fight?.phase === 'intro', null, { timeout: 40000 });
        const wins = await page.evaluate(() => {
            const fight = game.fight, received = [];
            fight.opts.onEnd = (won, details) => received.push({ won, rounds: details.rounds });
            fight.wins = [2, 1];
            fight.finish();
            document.querySelector('#fight .f-result button').click();
            fight.finish();
            game.abortFight();
            return received;
        });
        assert.deepEqual(wins, [{ won: true, rounds: [2, 1] }], 'rematch and result delivered once');
        // Simulate an unavailable opponent model before its first load.
        await page.route('**/models/cop_fight.glb*', route => route.abort());
        await page.evaluate(start, 'cop');
        await page.locator('#f-load-back').waitFor({ timeout: 12000 });
        assert.equal(await page.evaluate(() => game.fight.round), 0, 'round stays closed when a fighter is missing');
        await page.locator('#f-load-back').click();
        assert.equal(await page.evaluate(() => game.state), 'menu');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
