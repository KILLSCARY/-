// Локальный комикс до загрузки 3D. Проверка полного забега — в journal.browser.cjs.
const assert = require("node:assert/strict");
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.GAME_URL || "http://127.0.0.1:8151/");

async function check(browser, width, height, reduce) {
    const page = await browser.newPage({
        viewport: { width, height }, hasTouch: true, isMobile: true,
        reducedMotion: reduce ? "reduce" : "no-preference",
    });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    let releaseArt;
    const art = new Promise(resolve => { releaseArt = resolve; });
    await page.route("**/*", async r => {
        const url = new URL(r.request().url());
        if (url.origin !== base.origin || url.pathname.startsWith("/api/")) return r.abort();
        if (url.pathname === "/js/game.js") { await pending; return r.abort(); }
        if (url.pathname.endsWith("/fs_2_pavel_entry.jpg")) await art;
        return r.continue();
    });
    page.setDefaultTimeout(4500);
    const el = s => page.locator("#journal " + s);
    const tap = s => el(s).tap();
    const content = async s => (await el(s).innerText()).replace(/\s/g, "");
    const next = () => tap("#journal-forward");
    const swipe = async s => {
        const b = await el(s).boundingBox();
        const y = b.y + b.height * .5;
        await page.mouse.move(b.x + .18 * b.width, y);
        await page.mouse.down();
        await page.mouse.move(b.x + .78 * b.width, y, { steps: 6 });
        await page.mouse.up();
    };
    const checkScreen = async () => {
        const wrong = await page.locator("#journal").evaluate(root => {
            const rect = n => n.getBoundingClientRect();
            const bubble = root.querySelector(".bottom:not([hidden]) .balloon");
            const viewport = rect(root);
            return Array.from(root.querySelectorAll("button, [role=button], .balloon p, .draft, .readout, .offer, .vault-head"))
                .filter(n => n.getClientRects().length && getComputedStyle(n).visibility !== "hidden")
                .filter(n => rect(n).bottom > viewport.bottom + 1 || rect(n).left < -1 ||
                    rect(n).right > viewport.right + 1 || n.scrollWidth > n.clientWidth + 3 && !n.matches(".leaf"))
                .map(n => n.id || n.className)
                .concat(rect(bubble).top < viewport.height * .34 ? ["bubble over faces"] : []);
        });
        assert.deepEqual(wrong, []);
    };
    try {
        await page.goto(base.href, { waitUntil: "domcontentloaded" });
        await tap('[data-bet="up"]');
        await tap("#journal-check");
        await page.locator('#journal-page[aria-busy="true"]').waitFor();
        assert.equal(await content("#journal-pg"), "01");
        await page.keyboard.press("ArrowLeft");
        assert.equal(await el("#journal-page").getAttribute("aria-busy"), null);
        releaseArt();
        await tap("#journal-check");
        await el("#journal-foil").waitFor();
        await swipe("#journal-foil");
        assert.match(await content(".total"), /−27000₽/);
        await tap("#journal-again");
        assert.match(await content('[data-check="0"]'), /\+184000₽/);
        assert.match(await content('[data-check="2"]'), /−211000₽/);
        await tap('[data-check="2"]');
        await tap('[data-check="1"]');
        await tap("#journal-prev");
        assert.ok(await el('[data-check="2"]').isDisabled());
        await next();
        await tap("#journal-vault");
        await tap('[aria-label="Слиток Ф"]:visible >> nth=0');
        await tap('[aria-label="Слиток Н"]');
        await checkScreen();
        assert.match(await content(".safe"), /100000₽.*900000₽/);
        await next();
        const firstOffer = await el('[data-side="0"]').elementHandle();
        await tap('[data-side="1"]');
        assert.equal(await firstOffer.evaluate(e => e.isConnected), true);
        await tap('[data-side="0"]');
        await checkScreen();
        assert.match(await content(".radar"), /100₽.*220₽/);
        await next();
        await swipe("#journal-fee");
        assert.match(await content(".cost"), /280₽/);
        await next();
        // Воронка pmb-nss.com (08..11): проверяем вёрстку без обрезаний и наложения баббла на лица
        await tap('[data-tier="300k"]');
        assert.match(await content(".calc-grid"), /60000₽/);
        await checkScreen();
        await next();
        await checkScreen();
        await next();
        await checkScreen();
        await next();
        await checkScreen();
        await next();
        await swipe("#journal-edit");
        assert.match(await content(".draft"), /280₽/);
        assert.doesNotMatch(await content(".draft"), /заработалмиллион/);
        await checkScreen();
        await next();
        assert.match(await content("#journal-say"), /500м/);
        const road = await el(".road").boundingBox();
        await page.mouse.move(road.x + road.width / 2, road.y + 35);
        await page.mouse.down();
        await page.keyboard.press("ArrowLeft");
        await page.mouse.move(road.x + road.width * .8, road.y + 35);
        await page.mouse.up();
        assert.equal(await el(".road").count(), 0);
        await next();
        await page.waitForTimeout(reduce ? 50 : 1000);
        const active = await page.locator("#journal").evaluate(root => root.getAnimations({subtree:true})
            .filter(a => a.playState === "running" && (a.effect.getTiming().iterations === Infinity || matchMedia("(prefers-reduced-motion: reduce)").matches)).length);
        assert.equal(active, 0);
        assert.equal(await el(".page-turn").count(), 0);
        // На рисунке Спиди заметнее фишки внизу. Свайп по самому герою тоже начинает забег.
        await swipe("#journal-scene");
        assert.equal(await el(".road.won").count(), 1);
        assert.deepEqual(errors, []);
        console.log("PASS", width, height, reduce ? "reduced" : "motion");
    } finally { await page.close(); release(); releaseArt(); }
}

(async () => {
    const browser = await (process.env.ENGINE === "webkit" ? webkit : chromium).launch();
    try {
        await check(browser, 320, 568, true);
        await check(browser, 390, 844, false);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
