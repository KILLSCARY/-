// Start a static server, then run with PLAYWRIGHT_MODULE and CHROMIUM_PATH if needed.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.GAME_URL || 'http://127.0.0.1:8001/';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || (process.platform === 'win32'
            ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/chromium'),
        headless: true, args: ['--enable-unsafe-swiftshader'],
    });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        page.on('console', m => { if (m.type() === 'error' && /THREE\.|WebGL|Shader Error/.test(m.text())) errors.push(m.text()); });
        await page.route('https://telegram.org/**', route => route.abort());
        await page.addInitScript(() => {
            if (!localStorage.getItem('pmb_settings')) localStorage.setItem('pmb_settings', JSON.stringify({ music: false, sfx: false, modeChosen: true }));
            if (!localStorage.getItem('pmb_profile')) localStorage.setItem('pmb_profile', JSON.stringify({ exam: true, anketa: { test: true }, guideVersion: 2 }));
        });
        await page.goto(base);
        await page.waitForFunction(() => window.game?.hub && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
        await page.evaluate(() => {
            document.querySelector('#daily').hidden = true;
            game.hub.showDaily = () => {};
            window.cpuCounts = { ticks: 0, renders: 0 };
            const tick = game.tick, render = game.render;
            game.tick = (...args) => { cpuCounts.ticks++; return tick(...args); };
            game.render = function(...args) { cpuCounts.renders++; return render.apply(this, args); };
        });
        const checkIdle = async () => {
            await delay(180); // allow the last scheduled frame / MutationObserver to finish
            const before = await page.evaluate(() => ({ ...cpuCounts, t: game.t, distance: game.distance }));
            await delay(550);
            const after = await page.evaluate(() => ({ ...cpuCounts, t: game.t, distance: game.distance, pending: game.frameRequest }));
            assert.equal(after.ticks, before.ticks, 'idle scene must not schedule RAF');
            assert.equal(after.renders, before.renders, 'idle scene must not render');
            assert.equal(after.t, before.t, 'idle scene must not advance time');
            assert.equal(after.distance, before.distance);
            assert.equal(after.pending, null);
        };

        await page.evaluate(() => game.hub.tab('settings'));
        await checkIdle();
        await page.locator('[data-rate="30"]').click();
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pmb_settings')).frameRate), 30);
        await page.reload();
        await page.waitForFunction(() => window.game?.hub && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
        assert.equal(await page.evaluate(() => game.frameRate()), 30, 'economy choice persists');
        await page.evaluate(() => {
            document.querySelector('#daily').hidden = true;
            game.hub.showDaily = () => {};
            window.cpuCounts = { ticks: 0, renders: 0 };
            const tick = game.tick, render = game.render;
            game.tick = (...args) => { cpuCounts.ticks++; return tick(...args); };
            game.render = function(...args) { cpuCounts.renders++; return render.apply(this, args); };
        });
        await page.evaluate(() => game.hub.tab('run'));
        await page.waitForFunction(() => cpuCounts.renders > 2);
        await page.evaluate(() => { document.querySelector('#daily').hidden = false; });
        await checkIdle();
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => game.state), 'menu', 'Enter must not launch a run behind the daily window');
        const menuTime = await page.evaluate(() => { document.querySelector('#daily').hidden = true; return game.t; });
        await page.waitForFunction(t => game.t > t + .1, menuTime);

        await page.locator('#btn-play').click();
        await page.waitForFunction(() => game.state === 'playing' && game.runTime > .2, null, { timeout: 20000 });
        await page.evaluate(() => game.pause());
        await checkIdle();
        await page.setViewportSize({ width: 400, height: 850 });
        await checkIdle();
        const distance = await page.evaluate(() => { game.resume(); return game.distance; });
        await page.waitForFunction(d => game.distance > d + 1, distance);

        await page.evaluate(() => {
            game.freeBossAt = 0;
            game.watchFreeBoss();
        });
        await page.locator('#free-boss').waitFor();
        await checkIdle();
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => game.state), 'paused', 'only the free-boss choices may resume the run');
        await page.locator('#btn-fb-no').click();
        const afterOffer = await page.evaluate(() => game.distance);
        await page.waitForFunction(d => game.distance > d + 1, afterOffer);

        // Simulate the browser visibility event: hidden tabs park; return keeps the run paused.
        await page.evaluate(() => {
            window.cpuHidden = true;
            Object.defineProperty(document, 'hidden', { configurable: true, get: () => cpuHidden });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await checkIdle();
        assert.equal(await page.evaluate(() => game.state), 'paused');
        await page.evaluate(() => { cpuHidden = false; document.dispatchEvent(new Event('visibilitychange')); });
        await checkIdle();
        const resumed = await page.evaluate(() => { game.resume(); return game.distance; });
        await page.waitForFunction(d => game.distance > d + 1, resumed);
        await page.evaluate(() => game.pause());

        const matrices = await page.evaluate(async () => {
            const THREE = await import('/js/vendor/three.module.js');
            const scene = game.scene, optimized = scene.updateMatrixWorld;
            const count = fn => {
                let n = 0;
                const original = THREE.Matrix4.prototype.multiplyMatrices;
                THREE.Matrix4.prototype.multiplyMatrices = function(...args) { n++; return original.apply(this, args); };
                try { fn(); } finally { THREE.Matrix4.prototype.multiplyMatrices = original; }
                return n;
            };
            const native = count(() => THREE.Scene.prototype.updateMatrixWorld.call(scene));
            const culled = count(() => optimized.call(scene));
            // Compare WebGL pixels on the same frozen frame, including high-quality shadows/postprocessing.
            const pixels = () => {
                game.render();
                const gl = game.renderer.getContext(), data = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
                gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, data);
                return data;
            };
            const comparisons = [];
            try {
                for (const location of ['winter', 'street', 'vietnam']) {
                    game.setLocation(location);
                    for (const quality of ['medium', 'high']) {
                        game.setQuality(quality);
                        scene.updateMatrixWorld = THREE.Scene.prototype.updateMatrixWorld;
                        pixels(); pixels(); // settle new shadow targets and postprocessing buffers
                        const before = pixels();
                        scene.updateMatrixWorld = optimized;
                        const after = pixels();
                        let differences = 0;
                        for (let i = 0; i < before.length; i++) if (before[i] !== after[i]) differences++;
                        comparisons.push({ location, quality, differences });
                    }
                }
            } finally { scene.updateMatrixWorld = optimized; }
            return { native, culled, comparisons };
        });
        assert.ok(matrices.culled < matrices.native, 'hidden districts reduce matrix calculations');
        for (const result of matrices.comparisons) assert.equal(result.differences, 0, JSON.stringify(result));
        await page.evaluate(() => {
            game.setQuality('medium');
            game.hub.tab('run');
            game.state = 'menu'; game.show('menu');
        });
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => game.state === 'playing' && !game.story);
        const offer = () => { game.freeBossAt = 0; game.freeBossAsked = false; game.watchFreeBoss(); };
        await page.evaluate(offer);
        await page.getByRole('button', { name: 'Бежать дальше' }).click();
        assert.equal(await page.evaluate(() => game.state), 'playing');
        await page.evaluate(offer);
        await page.getByRole('button', { name: 'В бой', exact: true }).click();
        await page.waitForFunction(() => game.state === 'fight' && game.fight?.phase === 'fight', null, { timeout: 40000 });
        assert.ok(await page.evaluate(() => game.fight.f.every(f => !!f.model)), 'both fighter models loaded');
        const fightTime = await page.evaluate(() => game.fight.timeLeft);
        await page.waitForFunction(t => game.fight.timeLeft < t - .3, fightTime);
        // A delayed reward confirms the visible win, but must not reopen a dismissed result.
        await page.evaluate(async () => {
            const { metaApi } = await import('/js/meta-client.js');
            metaApi.bossWin = () => new Promise(resolve => { window.resolveBossReward = resolve; });
            const fight = game.fight;
            fight.dispose();
            game.endStoryFight(true);
        });
        await page.locator('#free-boss').waitFor();
        await page.locator('#btn-fb-no').click();
        await page.evaluate(() => resolveBossReward({ status: 200, nss: 30 }));
        assert.ok(await page.locator('#free-boss').isHidden());
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ idleCallbacks: 0, ...matrices, fight: 'running', errors }, null, 2));
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
