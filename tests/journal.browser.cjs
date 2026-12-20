// Запуск с комиксом против реального движка. Сеть ограничена локальной сборкой.
const assert = require("node:assert/strict");
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.GAME_URL || "http://127.0.0.1:8151/");

async function scenario(browser, { width, height, hold, replay }) {
    const mobile = width < 600;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
    const errors = [];
    let release;
    const engine = new Promise(resolve => { release = resolve; });
    await page.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin !== base.origin || url.pathname.startsWith("/api/")) return route.abort();
        if (hold && url.pathname === "/js/game.js") await engine;
        return route.continue();
    });
    page.on("pageerror", e => errors.push(e.message));
    const tap = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
    const snap = async name => {
        if (!process.env.JOURNAL_SHOTS) return;
        await page.waitForTimeout(500);
        await page.screenshot({path: process.env.JOURNAL_SHOTS + "/" + width + "-" + name + ".png"});
    };
    const swipe = async (selector, dx) => {
        const box = await page.locator(selector).boundingBox();
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y, {steps: 8});
        await page.mouse.up();
    };
    const next = () => tap("#journal-forward");
    const vault = async () => {
        await tap('#journal [aria-label="Слиток Н"]');
        await next();
    };
    const trade = async () => {
        await tap('#journal [data-side="0"]');
        await tap('#journal [data-side="1"]');
        await next();
        await tap("#journal-fee");
        assert.match(await page.locator("#journal-say").innerText(), /280/);
        await next();
    };
    try {
        if (replay) await page.addInitScript(() => {
            localStorage.setItem("pmb_profile", JSON.stringify({
                storyVersion: 2, story: 1, storyBoss: 1, storyRouteDraft: { id: "keep" },
                introSeen: true, guideVersion: 2, tipsOn: false, exam: false, place: 17,
            }));
        });
        page.setDefaultTimeout(10000);
        const t0 = Date.now();
        await page.goto(base.href, { waitUntil: "domcontentloaded" });
        await page.locator('#journal [data-bet="up"]').waitFor();
        await page.locator("#journal-scene").evaluate(img => img.decode());
        const first = Date.now() - t0;
        assert.equal(await page.locator("#journal-pg").textContent(), "01");
        assert.equal(await page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest("#journal") !== null), true);
        if (hold) assert.equal(await page.evaluate(() => !!window.game?.hub), false);
        await snap("cover");
        if (replay) {
            await tap("#journal-menu");
            await page.locator("#journal").waitFor({state:"detached", timeout:45000});
            await tap("#btn-daily");
            await tap('[data-go="chapters"]');
            await tap("#chapter-play");
            assert.equal(await page.locator("#journal-pg").textContent(), "01");
        }
        await tap('#journal [data-bet="down"]');
        await tap("#journal-check");
        await tap("#journal-foil");
        await tap("#journal-again");
        await tap('#journal [data-check="1"]');
        await tap(replay ? "#journal-vault" : "#journal-trade");
        if (replay) { await vault(); await trade(); }
        else { await trade(); await vault(); }
        // Воронка pmb-nss.com: калькулятор (08) → бонусы (09) → гарантия (10) → бронь (11)
        await tap('#journal [data-tier="300k"]');
        await next();
        await next();
        await next();
        await next();
        await tap("#journal-edit");
        await next();
        await page.locator("#journal .road").waitFor();
        await snap("road");
        await swipe("#journal .road", -70);
        assert.equal(await page.locator("#journal .road.won").count(), 0);
        await swipe("#journal .road", 85);
        if (hold) {
            await page.locator("#journal-status").waitFor();
            await page.locator("#journal-retry").waitFor({timeout: 20000});
            assert.equal(await page.locator("#journal-pg").textContent(), "12");
            await page.keyboard.press("ArrowRight");
            release();
        }
        await page.waitForFunction(() => window.game?.state === "playing" && window.game.distance > 3 && !document.querySelector("#journal"), null, {timeout: 50000});
        const run = await page.evaluate(() => {
            const g = window.game, d = g.profile.data;
            return { id:g.runId, lane:g.lane, seen:d.introSeen, boss:d.storyBoss, draft:d.storyRouteDraft,
                exam:d.exam, place:d.place, questions:g.questions, hud: !document.querySelector("#hud").hidden,
                menu: !document.querySelector("#menu").hidden, daily: !document.querySelector("#daily").hidden };
        });
        assert.equal(run.id, 1);
        assert.equal(run.lane, 2);
        assert.equal(run.seen, true);
        assert.equal(run.questions, false);
        assert.ok(run.hud && !run.menu && !run.daily);
        assert.ok(!run.exam);
        if (replay) {
            assert.equal(run.boss, 1);
            assert.deepEqual(run.draft, {id:"keep"});
            assert.equal(run.place, 17);
        }
        await snap("run");
        await page.waitForFunction(() => window.game.distance > 12);
        await page.keyboard.press("ArrowLeft");
        assert.equal(await page.evaluate(() => window.game.lane), 1);
        await page.reload({waitUntil:"domcontentloaded"});
        await page.locator('#journal [data-bet="up"]').waitFor();
        assert.equal(await page.locator("#journal-pg").textContent(), "01");
        assert.deepEqual(errors, []);
        console.log("PASS", width, height, "first frame (ms)", first, JSON.stringify(run));
    } catch (error) {
        console.error(width, errors, await page.evaluate(() => ({state:window.game?.state, frame:document.getElementById("journal-pg")?.textContent,
            boot:document.getElementById("boot-sub")?.textContent, excerpt:document.querySelector("#journal")?.innerText.slice(-240)})));
        throw error;
    } finally { release(); await page.close(); }
}

(async () => {
    const wk = process.env.ENGINE === "webkit";
    const browser = await (wk ? webkit : chromium).launch(wk ? {} : {args:["--enable-unsafe-swiftshader"]});
    try {
        await scenario(browser, { width:390, height:844, hold:true });
        await scenario(browser, { width:320, height:568, replay:true });
        await scenario(browser, { width:1280, height:800 });
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
