import test from "node:test";
import assert from "node:assert/strict";

async function telegram(t, version, overrides = {}) {
    const calls = [];
    const [major, minor] = version.split(".").map(Number);
    const app = {
        initData: "local-fixture",
        platform: "ios",
        isVersionAtLeast(target) {
            const [a, b] = target.split(".").map(Number);
            return major > a || (major === a && minor >= b);
        },
        ready() { calls.push("ready"); },
        expand() { calls.push("expand"); },
        setHeaderColor(color) {
            if (!app.isVersionAtLeast("6.9") && color !== "bg_color") throw Error("WebAppHeaderColorKeyInvalid");
            calls.push("header:" + color);
        },
        setBackgroundColor(color) { calls.push("background:" + color); },
        setBottomBarColor(color) { calls.push("bottom:" + color); },
        requestFullscreen() { calls.push("fullscreen"); },
        lockOrientation() { calls.push("orientation"); },
        onEvent(name, fn) { app[name] = fn; },
        ...overrides,
    };
    const previousWindow = globalThis.window, previousDocument = globalThis.document;
    globalThis.window = { Telegram: { WebApp: app } };
    globalThis.document = { documentElement: { classList: { add: (...names) => calls.push(...names) } } };
    t.after(() => {
        if (previousWindow === undefined) delete globalThis.window;
        else globalThis.window = previousWindow;
        if (previousDocument === undefined) delete globalThis.document;
        else globalThis.document = previousDocument;
    });
    const { tg } = await import(`../js/tg.js?init-test=${encodeURIComponent(t.name)}`);
    return { tg, app, calls };
}

for (const version of ["6.1", "6.8", "6.9"]) {
    test(`Telegram ${version} принимает цвет шапки и завершает запуск`, async t => {
        const { tg, app, calls } = await telegram(t, version);
        tg.init();
        assert.deepEqual(calls, ["ready", "expand", version === "6.9" ? "header:#000000" : "header:bg_color", "background:#000000", "tg", "tg-mobile"]);
        assert.equal(window.__pmbReady, app);
    });
}

test("ранее отправленный ready сохраняется, ошибка необязательного метода не ломает настройки экрана", async t => {
    const { tg, app, calls } = await telegram(t, "8.0", {
        setHeaderColor() { throw Error("header unsupported"); },
        // disableVerticalSwipes отсутствует в этом клиенте.
    });
    t.mock.method(console, "warn", () => {});
    window.__pmbReady = app;
    tg.init();
    assert.deepEqual(calls, ["expand", "background:#000000", "bottom:#000000", "fullscreen", "orientation", "tg", "tg-mobile"]);
    app.fullscreenFailed();
    assert.equal(calls.at(-1), "expand");
});
