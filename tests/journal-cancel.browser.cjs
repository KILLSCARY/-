const assert = require("node:assert/strict");
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.GAME_URL || "http://127.0.0.1:8151/");

async function scenario(browser, hold) {
    const mobile = hold === "profile";
    const page = await browser.newPage({ viewport: mobile ? { width: 320, height: 568 } : { width: 1280, height: 800 }, hasTouch: mobile, isMobile: mobile });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
        if (message.text().includes("Не удалось перейти из комикса")) errors.push(message.text());
    });
    await page.route("**/*", route => {
        const url = new URL(route.request().url());
        return url.origin === base.origin && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
    });
    try {
        await page.goto(base.href, { waitUntil: "domcontentloaded" });
        const tap = selector => {
            const control = page.locator("#journal " + selector);
            return mobile ? control.tap() : control.click();
        };
        await tap('#journal-skip');
        await tap('#journal-foil');
        await tap('#journal-again');
        await tap('[data-check="1"]');
        await tap('#journal-trade');
        await tap('[data-side="0"]');
        await tap('[data-side="1"]');
        await tap('#journal-forward');
        await tap('#journal-fee');
        await tap('#journal-forward');
        await tap('[aria-label="Слиток Н"]');
        await tap('#journal-forward');
        await tap('#journal-forward');
        await tap('#journal-forward');
        await tap('#journal-forward');
        await tap('#journal-forward');
        await tap('#journal-edit');
        await tap('#journal-forward');
        await page.waitForFunction(() => window.game?.hub && !game.heroLoading && !document.getElementById("boot"), null, { timeout: 45000 });
        const snapshot = () => page.evaluate(() => ({
            run: game.runId || 0,
            gold: game.profile.data.usdt,
            perks: { ...game.profile.data.cardPerks },
            seen: !!game.profile.data.introSeen,
            exam: !!game.profile.data.exam,
            story: game.profile.data.story,
        }));
        await page.evaluate(async hold => {
            game.profile.data.cardPerks = { x2: 2 };
            const { activeJournal } = await import("/js/journal-entry.js");
            const gate = new Promise(resolve => { window.releaseJournalWait = resolve; });
            const profile = hold === "profile";
            Object.defineProperty(profile ? game.profile : activeJournal, profile ? "ready" : "outro", { configurable: true, get() {
                window.journalWaitObserved = true;
                return gate;
            } });
        }, hold);
        const before = await snapshot();
        await page.locator("#journal .road").focus();
        await page.keyboard.press("ArrowRight");
        await page.waitForFunction(() => window.journalWaitObserved);
        await tap("#journal-menu");
        // The menu must open even if the outstanding request or animation never finishes.
        await page.locator("#journal").waitFor({ state: "detached", timeout: 2000 });
        assert.ok(await page.locator("#menu").isVisible());
        await page.evaluate(() => window.releaseJournalWait());
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await page.evaluate(() => game.state), "menu");
        assert.deepEqual(await snapshot(), before);
        assert.deepEqual(errors, []);
        console.log("PASS cancellation while awaiting " + hold + ": menu, boost stock and story preserved");
    } finally { await page.close(); }
}

(async () => {
    const wk = process.env.ENGINE === "webkit";
    const browser = await (wk ? webkit : chromium).launch(wk ? {} : {
        executablePath: process.env.CHROMIUM_PATH,
        args: ["--enable-unsafe-swiftshader"],
    });
    try {
        await scenario(browser, "profile");
        await scenario(browser, "outro");
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
