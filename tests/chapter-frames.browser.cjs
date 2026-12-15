// A/B mobile WebGL probe. Run the same build settings and seed with one browser at a time.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || (process.platform === 'win32'
            ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/chromium'),
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
            userAgent: 'Mozilla/5.0 (Linux; Android 12; Mobile) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36' });
        await page.route('https://telegram.org/**', r => r.abort());
        await page.route('**/api/**', r => r.fulfill({ json: {} }));
        if (process.env.BASELINE_GAME_JS) await page.route(/\/js\/game\.js(?:\?|$)/, r =>
            r.fulfill({ path: process.env.BASELINE_GAME_JS, contentType: 'application/javascript' }));
        await page.addInitScript(() => {
            let seed = 3487;
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
            localStorage.setItem('pmb_settings', JSON.stringify({ quality: 'low', frameRate: 60,
                music: false, sfx: false, location: 'winter', modeChosen: true }));
            localStorage.setItem('pmb_profile', JSON.stringify({ guideVersion: 2, tipsOn: false, anketa: { test: true },
                daily: { last: new Date().toDateString(), day: 1 } }));
        });
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.game?.hub && !game.heroLoading && !document.querySelector('#boot') && game.world.winter?.assetsReady,
            null, { timeout: 90000 });
        await page.evaluate(() => {
            document.querySelector('#daily').hidden = true;
            const splash = document.querySelector('#boss-splash');
            const phase = () => {
                if (!splash.hidden) return 'bossSplash';
                if (game.state === 'fight' && game.fight?.phase === 'load') return 'loading';
                if (game.state === 'fight' && game.fight?.phase === 'fight') return 'round';
                if (game.state === 'storyroute') return 'route';
                if (game.phoneScene) return 'opening';
                if (game.state === 'playing') return 'winterRun';
            };
            const rows = window.phaseFrames = {};
            const row = key => rows[key] ||= { intervals: [], renders: 0, worldUpdates: 0, calls: 0, triangles: 0 };
            const render = game.render, update = game.world.update;
            game.render = function(...args) {
                const value = render.apply(this, args), key = phase();
                if (key) { const r = row(key); r.renders++; r.calls += this.renderer.info.render.calls; r.triangles += this.renderer.info.render.triangles; }
                return value;
            };
            game.world.update = function(...args) {
                const key = phase();
                if (key) row(key).worldUpdates++;
                return update.apply(this, args);
            };
            let lastPhase, lastTime;
            function sample(t) {
                const key = phase();
                if (key && key === lastPhase) row(key).intervals.push(t - lastTime);
                lastPhase = key; lastTime = t;
                requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
        });
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => phaseFrames.opening?.intervals.length >= 40, null, { timeout: 45000 });
        // The first viewing runs to its natural end; skip may be hidden for a new profile.
        await page.waitForFunction(() => phaseFrames.winterRun?.intervals.length >= 48, null, { timeout: 45000 });
        const overlays = await page.evaluate(() => {
            window.runWindow = structuredClone(phaseFrames.winterRun); // readPixels намеренно блокирует GPU; не включаем его в замер кадров.
            const { soft, halo } = game.world.winter.materials;
            if (!soft.forceSinglePass || !halo.forceSinglePass) throw new Error('winter overlays should use one pass');
            const drops = game.world.dropPoints;
            const gl = game.renderer.getContext();
            const draw = () => {
                Object.getPrototypeOf(game).render.call(game);
                const data = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
                gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, data);
                return { data, calls: game.renderer.info.render.calls };
            };
            const wasVisible = drops.visible;
            const camera = game.camera, pos = camera.position.clone(), rotation = camera.quaternion.clone();
            const checks = [];
            try {
                // Same camera, light, geometry and uniforms on both sides of each comparison.
                for (const view of ['road', 'reverse', 'side']) {
                    if (view === 'reverse') { camera.position.set(0, 2.4, -4); camera.lookAt(0, 1, 7); }
                    if (view === 'side') { camera.position.set(-4.5, 1.8, 3); camera.lookAt(0, 1.4, -4); }
                    soft.forceSinglePass = halo.forceSinglePass = false;
                    drops.visible = true;
                    const before = draw();
                    soft.forceSinglePass = halo.forceSinglePass = true;
                    drops.visible = wasVisible;
                    const after = draw();
                    let differences = 0;
                    for (let i = 0; i < before.data.length; i++) if (before.data[i] !== after.data[i]) differences++;
                    checks.push({ view, differences, before: before.calls, after: after.calls });
                }
            } finally {
                camera.position.copy(pos); camera.quaternion.copy(rotation);
                drops.visible = wasVisible;
                soft.forceSinglePass = halo.forceSinglePass = true;
            }
            return checks;
        });
        console.log(JSON.stringify({ overlays }));
        for (const frame of overlays) {
            assert.ok(frame.after < frame.before, JSON.stringify(frame));
            assert.equal(frame.differences, 0, JSON.stringify(frame));
        }
        await page.evaluate(() => {
            if (game.enterStoryRoute) game.enterStoryRoute(game.story);
            else void game.startStoryFight(true); // сравнение с версией до развилок
        });
        await page.waitForFunction(() => (phaseFrames.route || phaseFrames.round)?.intervals.length >= 40, null, { timeout: 60000 });
        const out = await page.evaluate(() => {
            const result = {};
            for (const [phase, f] of Object.entries({ ...phaseFrames, winterRun: runWindow })) {
                const values = [...f.intervals].sort((a, b) => a - b);
                const pct = k => values.length ? +values[Math.ceil(values.length * k) - 1].toFixed(1) : null;
                const lost = values.reduce((n, dt) => n + Math.max(0, Math.round(dt / (1000 / 60)) - 1), 0);
                result[phase] = { samples: values.length, p50: pct(.5), p95: pct(.95), missed60Hz: lost,
                    renders: f.renders, updates: f.worldUpdates, drawCalls: f.calls, triangles: f.triangles };
            }
            return result;
        });
        console.log(JSON.stringify(out, null, 2));
        assert.ok(out.opening.renders && out.winterRun.renders);
        if (process.env.BASELINE_GAME_JS) return;
        assert.equal(out.route.renders, 0, 'covered 3D scene suspended during route decisions');
        assert.equal(out.route.updates, 0);
        assert.equal(out.round, undefined);
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
