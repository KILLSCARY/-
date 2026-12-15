// Chapter two: compare the same WebGL frame with recalculated and precomputed scenery transforms.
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
        await page.addInitScript(() => {
            let seed = 3487;
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
            localStorage.setItem('pmb_settings', JSON.stringify({ quality: 'low', music: false, sfx: false, location: 'street', modeChosen: true }));
            localStorage.setItem('pmb_profile', JSON.stringify({ story: 1, beaten: 1, guideVersion: 2,
                phoneSceneSeen: true, tipsOn: false, anketa: { test: true }, daily: { last: new Date().toDateString(), day: 1 } }));
        });
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.game?.hub && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
        await page.evaluate(() => {
            document.getElementById('daily').hidden = true;
            const canvas = game.renderer.domElement;
            const phase = () => {
                if (game.state === 'storyroute') return 'route';
                if (game.chapterScene?.key === 2) return 'opening';
                if (game.state === 'playing') return 'run';
            };
            const rows = window.nightFrames = {};
            const last = {};
            const sample = (kind, now) => {
                const key = phase(), prev = last[kind];
                last[kind] = { key, now };
                if (!key) return;
                const stats = rows[key] ||= { render: [], raf: [], renderCalls: 0, canvases: [] };
                if (kind === 'render') stats.renderCalls++;
                if (stats[kind].length < 40 && prev?.key === key) {
                    stats[kind].push(now - prev.now);
                    const size = canvas.width + '×' + canvas.height;
                    if (!stats.canvases.includes(size)) stats.canvases.push(size);
                }
            };
            const render = game.render;
            game.render = function(...args) { sample('render', performance.now()); return render.apply(this, args); };
            function observe(t) { sample('raf', t); requestAnimationFrame(observe); }
            requestAnimationFrame(observe);
        });
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => game.chapterScene?.key === 2 && nightFrames.opening?.render.length >= 40, null, { timeout: 60000 });
        const compare = async () => {
            const THREE = await import('/js/vendor/three.module.js');
            const w = game.world;
            const roots = new Set([...game.scene.children.filter(o => o.userData.city), ...w.lampGlows]);
            const parts = new Set([...roots].flatMap(root => root.children.filter(o =>
                o.isMesh && !o.children.length && !Object.keys(o.userData).length && o.material !== w.mat.facadeRelief)));
            if (!parts.size || [...parts].some(m => m.matrixAutoUpdate)) throw new Error('static night meshes missing');
            const gl = game.renderer.getContext(), update = THREE.Object3D.prototype.updateMatrix;
            let partCompositions = 0, allCompositions = 0;
            THREE.Object3D.prototype.updateMatrix = function() {
                allCompositions++;
                if (parts.has(this)) partCompositions++;
                return update.call(this);
            };
            const draw = auto => {
                for (const m of parts) m.matrixAutoUpdate = auto;
                partCompositions = allCompositions = 0;
                Object.getPrototypeOf(game).render.call(game);
                const data = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
                gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, data);
                return { data, partCompositions, allCompositions };
            };
            try {
                const before = draw(true), after = draw(false);
                let differences = 0;
                for (let i = 0; i < before.data.length; i++) if (before.data[i] !== after.data[i]) differences++;
                return { district: game.location, differences, parts: [before.partCompositions, after.partCompositions],
                    all: [before.allCompositions, after.allCompositions], lampPools: w.lampPools?.count, lampCones: w.lampCones?.count };
            } finally {
                for (const m of parts) m.matrixAutoUpdate = false;
                THREE.Object3D.prototype.updateMatrix = update;
            }
        };
        const opening = await page.evaluate(compare);
        await page.waitForFunction(() => game.state === 'playing' && nightFrames.run?.render.length >= 40, null, { timeout: 90000 });
        const running = await page.evaluate(compare);
        assert.equal(await page.evaluate(() => game.story.chapter), 2);
        await page.evaluate(() => game.enterStoryRoute(game.story));
        await page.waitForFunction(() => nightFrames.route?.raf.length >= 40);
        assert.ok(await page.locator('#story-route').isVisible());
        for (const frame of [opening, running]) {
            assert.equal(frame.district, 'street');
            assert.deepEqual(frame.parts.slice(1), [0]);
            assert.ok(frame.parts[0] > 20);
            assert.ok(frame.all[0] > frame.all[1]);
            assert.equal(frame.differences, 0);
            assert.equal(frame.lampCones, 0);
        }
        const timing = await page.evaluate(() => {
            const summarize = intervals => {
                const sorted = [...intervals].sort((a, b) => a - b);
                const percentile = p => sorted.length ? +sorted[Math.ceil(sorted.length * p) - 1].toFixed(1) : null;
                return { n: sorted.length, p50: percentile(.5), p95: percentile(.95) };
            };
            return Object.fromEntries(Object.entries(nightFrames).map(([phase, data]) =>
                [phase, { render: summarize(data.render), renderCalls: data.renderCalls, raf: summarize(data.raf), canvas: data.canvases }]));
        });
        assert.equal(timing.route.renderCalls, 0);
        console.log(JSON.stringify({ opening, running, timing }));
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
