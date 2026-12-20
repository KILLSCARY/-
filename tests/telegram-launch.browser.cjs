// Проверка старта без настоящего аккаунта Telegram и без обращений к серверу наград.
const assert = require("node:assert/strict");
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.GAME_URL || "http://127.0.0.1:8151/");
const init = new URLSearchParams({
    tgWebAppPlatform: "ios", tgWebAppVersion: "9.0",
    tgWebAppData: "user=" + encodeURIComponent(JSON.stringify({ id: 777, first_name: "Test" })),
});

async function check(browser, mode) {
    const phone = mode !== "desktop";
    const page = await browser.newPage({
        viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 },
        hasTouch: phone, isMobile: phone,
    });
    const telegram = mode !== "safari" && phone;
    const failures = [];
    let hold, disconnected = true;
    const release = new Promise(resolve => { hold = resolve; });
    try {
        await page.addInitScript(telegram => {
            window.events = [];
            if (telegram) window.TelegramWebviewProxy = { postEvent: key => window.events.push(key) };
        }, telegram);
        await page.route("**/*", async r => {
            const u = new URL(r.request().url());
            if (u.origin !== base.origin || u.pathname.startsWith("/api/")) return r.abort();
            if (mode === "stalled" && /\/(three\.module\.js|telegram-web-app[^/]*\.js|style\.css)$/.test(u.pathname)) await release;
            if (disconnected && mode === "module" && u.pathname === "/js/game.js") return r.abort();
            if (disconnected && mode === "sdk" && /telegram-web-app.*\.js$/.test(u.pathname)) return r.abort();
            return r.continue();
        });
        page.on("pageerror", e => failures.push(e.message));
        await page.goto(base.href + (telegram ? "#" + init : ""), { waitUntil: "commit" });
        if (telegram) {
            await page.waitForFunction(() => window.events?.includes("web_app_ready"), null, { timeout: 3500 });
            assert.equal(await page.evaluate(() => window.events.filter(t => t === "web_app_ready").length), 1);
        }
        if (mode === "stalled") {
            await page.locator("#boot").waitFor({ timeout: 3000 });
            assert.equal(await page.evaluate(() => window.game === document.querySelector("canvas#game")), true);
        } else if (mode === "module" || mode === "sdk") {
            await page.locator("#boot-retry").waitFor({ timeout: 5500 });
            assert.equal(await page.evaluate(() => window.game === document.querySelector("canvas#game")), true);
            assert.match(await page.locator("#boot-sub").innerText(), mode === "sdk" ? /Telegram/ : /игр/i);
            disconnected = false;
            await Promise.all([page.waitForNavigation({waitUntil:"domcontentloaded"}), page.locator("#boot-retry").tap()]);
            await page.waitForFunction(() => window.game?.hub || document.getElementById("boot-recovery")?.hidden === false, null, {timeout: 20000});
            assert.equal(await page.evaluate(() => !!window.game?.hub), true, "Повторный вход после восстановления сети");
            assert.equal(await page.evaluate(() => window.Telegram?.WebApp?.initDataUnsafe?.user?.id), 777);
        } else {
            await page.waitForFunction(() => !document.querySelector("#boot") || document.querySelector("#boot-recovery")?.hidden === false, null, { timeout: 60000 });
            if (await page.locator("#boot").count()) {
                assert.match(await page.locator("#boot-sub").innerText(), /3D-графику/);
                console.log("WebGL unavailable, recovery controls visible");
            } else {
                await page.locator('#journal [data-bet="up"]').waitFor({timeout: 10000});
                assert.equal(await page.locator("#journal-pg").textContent(), "01");
                assert.equal(await page.locator("#journal").count(), 1);
                assert.equal(await page.locator("#daily").isVisible(), false);
                assert.equal(await page.evaluate(() => !!window.game?.hub), true);
                assert.equal(await page.evaluate(() => window.Telegram?.WebApp?.initDataUnsafe?.user?.id), telegram ? 777 : undefined);
            }
            if (telegram) assert.equal(await page.evaluate(() => window.events.filter(t => t === "web_app_ready").length), 1);
        }
        assert.deepEqual(failures, []);
        console.log("PASS", mode);
    } finally { hold(); await page.close(); }
}

(async () => {
    const wk = process.env.ENGINE === "webkit";
    const b = await (wk ? webkit : chromium).launch(wk ? {} : {args:["--enable-unsafe-swiftshader"]});
    try {
        for (const mode of (process.env.MODES || "stalled,module,sdk,safari,telegram,desktop").split(",")) await check(b, mode);
    } finally { await b.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
