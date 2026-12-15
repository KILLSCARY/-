const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || (process.platform === 'win32'
            ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/chromium'),
        headless: true, args: ['--enable-unsafe-swiftshader'],
    });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/telegram\.org/, route => route.abort());
        await page.route(/\/api\//, route => route.fulfill({ json: { total: 100, taken: 0, left: 100 } }));
        await page.addInitScript(() => {
            localStorage.setItem('pmb_profile', JSON.stringify({ anketa: { test: true }, guideVersion: 2, tipsOn: false }));
            localStorage.setItem('pmb_settings', JSON.stringify({ modeChosen: true, music: false, sfx: false }));
        });
        await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8001/', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.game?.hub && !game.heroLoading && !document.querySelector('#boot'), null, { timeout: 90000 });
        const steps = await page.evaluate(async () => {
            const { LEARN } = await import('/js/config.js');
            const result = {};
            LEARN.steps.forEach((s, index) => {
                if (s.kind === 'lesson') game.hub.learn.d.done[s.id] = 1;
                else result[s.game] = { index, reward: s.reward };
            });
            game.hub.showDaily = () => {};
            document.getElementById('daily').hidden = true;
            const css = document.documentElement.style;
            css.setProperty('--tg-safe-area-inset-top', '47px');
            css.setProperty('--tg-content-safe-area-inset-top', '48px');
            css.setProperty('--tg-safe-area-inset-bottom', '34px');
            return result;
        });
        await page.locator('.tile[data-go="learn"]').click();
        await page.clock.install();
        await page.clock.runFor(700);
        const body = page.locator('#lp-body');
        const el = selector => body.locator(selector);
        const click = selector => el(selector).click();
        const number = async selector => Number((await el(selector).innerText()).replace(/−/g, '-').replace(/[^\d-]/g, ''));
        const wallet = () => page.evaluate(() => game.hub.p.usdt);
        const advance = async ms => { await page.clock.fastForward(ms); await page.clock.runFor(60); };
        async function geometry(selectors) {
            return body.evaluate((root, selectors) => {
                const scroll = root.closest('.lp');
                const box = scroll.getBoundingClientRect();
                const parts = selectors.map(s => {
                    const r = root.querySelector(s).getBoundingClientRect();
                    if (!r.width || !r.height || r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.left < 0 || r.right > innerWidth + 1)
                        throw Error(`${s} outside ${innerWidth}×${innerHeight}: ${JSON.stringify(r)} within ${JSON.stringify(box)}`);
                    return [r.x, r.y, r.width, r.height].map(Math.round);
                });
                if (scroll.scrollTop || scroll.scrollWidth > scroll.clientWidth + 1) throw Error('Mini-game scrolled or overflowed');
                return parts;
            }, selectors);
        }
        async function start(name, selectors) {
            await page.locator('#learn-picker').selectOption(String(steps[name].index));
            await page.locator('#learn-start').click();
            await el('.mg-intro .mg-cta').waitFor();
            await geometry(['.mg-intro .mg-cta']);
            await click('.mg-intro .mg-cta');
            await page.evaluate(() => document.fonts.ready);
            for (const [width, height] of [[390,844],[375,667],[320,568],[320,480]]) {
                await page.setViewportSize({ width, height });
                await page.clock.runFor(80);
                await geometry(selectors);
            }
        }
        async function reward(name, before) {
            await page.locator('#learn-start').waitFor();
            assert.equal(await wallet(), before + steps[name].reward);
            console.log(`${name}: controls fit, explanation and reward passed`);
        }
        const trade = ['canvas', '.trade-actions'];
        let before = await wallet();
        await start('longshort', trade);
        const layout = await geometry(trade), results = [];
        for (let i = 0; i < 3; i++) {
            const dir = i === 1 ? -1 : 1;
            await click(dir > 0 ? '.buy' : '.sell');
            if (i === 0) { await advance(2300); await click('[data-close]'); }
            else await advance(9200);
            await el('[data-next]').waitFor();
            const price = await number('[data-price]'), result = await number('[data-pl]');
            assert.equal(result, dir * (price - 10000) * 10);
            assert.ok((await el('.panel-note').textContent()).includes(price.toLocaleString('ru-RU').replace(/\s/g, ' ')));
            assert.deepEqual(await geometry(trade), layout);
            results.push(result); await click('[data-next]');
        }
        assert.equal(await number('.panel-value b'), results.reduce((a,b) => a+b,0));
        await geometry(['.mg-cta']); await click('.mg-cta'); await reward('longshort', before);

        before = await wallet();
        const arb = ['canvas', '.arb-venues', '[data-go]'];
        await start('arb', arb);
        const arbLayout = await geometry(arb);
        // Обе расстановки дают противоположный результат до вычета четырёх комиссий.
        for (const venue of ['forex','moex']) {
            await click(`[data-v="${venue}"]`); await click('[data-go]');
            for (const gross of [1000,1000,500,-1500]) {
                await advance(6200);
                assert.equal(await number('[data-total]'), (venue === 'moex' ? gross : -gross) - 40);
                assert.deepEqual(await geometry(arb), arbLayout);
                await click('[data-go]');
            }
            if (venue === 'forex') await click('[data-retry]');
        }
        async function answer() {
            const quiz = ['[data-ok="true"]','[data-continue]'];
            const bounds = await geometry(quiz);
            await el('[data-ok="false"]').first().click();
            assert.deepEqual(await geometry(quiz), bounds);
            await click('[data-continue]'); await click('[data-ok="true"]');
            assert.deepEqual(await geometry(quiz), bounds); await click('[data-continue]');
        }
        await answer(); await reward('arb', before);

        before = await wallet();
        const costs = ['.mg-fall', '.mg-acc', '.nights-controls', '[data-quiz]'];
        await start('costs', costs);
        const costsLayout = await geometry(costs);
        assert.equal(await number('[data-net]'), 480);
        await el('input').focus(); await page.keyboard.press('End');
        assert.equal(await number('[data-net]'), -120);
        assert.ok(await el('[data-quiz]').isDisabled());
        await click('[data-acc="noswap"]');
        assert.equal(await number('[data-net]'), 420);
        await click('[data-prev-night]'); assert.equal(await number('[data-n]'), 29);
        assert.deepEqual(await geometry(costs), costsLayout);
        await click('[data-quiz]'); await answer(); await reward('costs', before);

        before = await wallet();
        const scanner = ['.mg-scan','[data-signal]'];
        await start('scanner', scanner);
        const scanLayout = await geometry(scanner);
        await click('[data-a="0"]');
        assert.equal(await number('[data-x]'), 1);
        await advance(20500); assert.equal(await number('[data-c]'), 0);
        assert.deepEqual(await geometry(scanner), scanLayout);
        await click('[data-signal]'); await advance(2650);
        await click('.mg-note'); assert.equal(await number('[data-c]'), 1);
        assert.match(await el('.panel-note').textContent(), /62 ₽.*40 ₽.*\+22 ₽/);
        await click('[data-a="1"]'); assert.equal(await number('[data-c]'), 1);
        assert.deepEqual(await geometry(scanner), scanLayout);
        await advance(18000); await click('[data-signal]');
        assert.match(await el('.arb-ledger').textContent(), /Пропущено 5 · ошибок 1/);
        assert.match(await el('.arb-ledger').textContent(), /Пропущено 4 · ошибок 0/);
        await geometry(['.mg-cta']); await click('.mg-cta'); await reward('scanner', before);
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
