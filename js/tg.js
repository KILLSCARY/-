// Тонкая прослойка над Telegram WebApp. В обычном браузере всё молча работает
// через заглушки и localStorage, поэтому игру можно тестить без Telegram.

const wa = typeof window !== "undefined" ? window.Telegram?.WebApp : null;
const inTelegram = Boolean(wa && wa.initData);
const atLeast = (v) => Boolean(inTelegram && wa.isVersionAtLeast?.(v));

// undefined — чтение не удалось, null — облако подтвердило отсутствие записи.
function cloudGet(key, timeout = 2500) {
    return new Promise((resolve) => {
        const timer = timeout && setTimeout(() => resolve(undefined), timeout);
        try {
            wa.CloudStorage.getItem(key, (err, value) => {
                clearTimeout(timer);
                resolve(err ? undefined : value || null);
            });
        } catch { clearTimeout(timer); resolve(undefined); }
    });
}

export const tg = {
    inTelegram,
    user: inTelegram ? wa.initDataUnsafe?.user ?? null : null,
    dev: inTelegram && (wa.initDataUnsafe?.user?.username || "").toLowerCase() === "killscary", // разработчик: все герои и кнопки «Для теста»
    initData: inTelegram ? wa.initData : "", // подписанная строка — для сервера наград (/api/prize)
    // параметр ссылки t.me/bot/app?startapp=… (q — с вопросами, noq — без); в браузере — ?startapp=… в адресе
    startParam: (inTelegram ? wa.initDataUnsafe?.start_param : null) || (typeof location !== "undefined" ? new URLSearchParams(location.search).get("startapp") : "") || "",

    // На телефоне — во весь экран (Bot API 8.0+): без шапки Telegram, вертикально, свайп вниз не закрывает игру.
    // Отступы под «чёлку» и кнопки Telegram страница берёт из CSS-переменных --tg-safe-area-inset-* и
    // --tg-content-safe-area-inset-*, которые выставляет telegram-web-app.js.
    init() {
        if (!inTelegram) return;
        const call = (method, ...args) => {
            if (typeof wa[method] !== "function") return false;
            try {
                wa[method](...args);
                return true;
            } catch (error) {
                console.warn(`Telegram WebApp: ${method}`, error);
                return false;
            }
        };
        if (window.__pmbReady !== wa && call("ready")) window.__pmbReady = wa;
        call("expand");
        if (atLeast("7.7")) call("disableVerticalSwipes");
        if (atLeast("6.1")) {
            call("setHeaderColor", atLeast("6.9") ? "#000000" : "bg_color");
            call("setBackgroundColor", "#000000");
        }
        if (atLeast("7.10")) call("setBottomBarColor", "#000000");
        const mobile = ["android", "ios"].includes(wa.platform);
        if (mobile && atLeast("8.0")) {
            call("requestFullscreen");
            call("lockOrientation");
            call("onEvent", "fullscreenFailed", () => call("expand"));
        }
        document.documentElement.classList.add("tg", mobile ? "tg-mobile" : "tg-desktop");
    },

    // Во время забега Telegram спросит подтверждение, если игрок случайно закрывает мини-приложение
    guardClose(on) {
        if (!atLeast("6.2")) return;
        if (on) wa.enableClosingConfirmation();
        else wa.disableClosingConfirmation();
    },

    vibro: true, // настройки: вибрация

    haptic(kind = "light") {
        if (!this.vibro) return;
        if (atLeast("6.1")) {
            if (kind === "error" || kind === "success" || kind === "warning") wa.HapticFeedback.notificationOccurred(kind);
            else wa.HapticFeedback.impactOccurred(kind);
        } else if (navigator.vibrate) {
            try { navigator.vibrate(kind === "heavy" || kind === "error" ? [40, 40, 40] : 15); } catch {}
        }
    },

    // системная кнопка «назад» в шапке Telegram: onBack — показать и повесить обработчик, false — спрятать
    backButton(onBack) {
        if (!atLeast("6.1")) return;
        const bb = wa.BackButton;
        if (this._onBack) bb.offClick(this._onBack);
        this._onBack = onBack || null;
        if (onBack) { bb.onClick(onBack); bb.show(); } else bb.hide();
    },

    localBest() {
        try { return Number(localStorage.getItem("pmb_best")) || 0; } catch { return 0; }
    },

    async getBest() {
        const local = this.localBest();
        if (!atLeast("6.9")) return local;
        const cloud = await cloudGet("pmb_best");
        return Math.max(local, Number(cloud ?? 0) || 0);
    },

    saveBest(score) {
        try { localStorage.setItem("pmb_best", String(score)); } catch {}
        if (atLeast("6.9")) {
            try { wa.CloudStorage.setItem("pmb_best", String(score), () => {}); } catch {}
        }
    },

    // Профиль игрока (кошелёк, покупки) — JSON с отметкой времени t; из локальной и облачной копии берём свежую
    // локальная копия — сразу, без ожидания; облачная — потом, если она свежее (см. Profile)
    localProfile() {
        try {
            const id = this.user?.id;
            if (!id) return JSON.parse(localStorage.getItem("pmb_profile") || "null");
            const key = "pmb_profile:" + id;
            let raw = localStorage.getItem(key);
            if (!raw && !localStorage.getItem("pmb_legacy_profile_owner")) {
                raw = localStorage.getItem("pmb_profile");
                try {
                    if (raw) localStorage.setItem(key, raw);
                    localStorage.setItem("pmb_legacy_profile_owner", String(id));
                } catch {}
            }
            return JSON.parse(raw || "null");
        } catch { return null; }
    },

    // undefined при таймауте оставляет облачные записи выключенными до успешного повторного чтения.
    async cloudProfile() {
        if (!atLeast("6.9")) return null;
        const raw = await cloudGet("pmb_profile");
        if (raw == null) return raw;
        try { return JSON.parse(raw); } catch { return undefined; }
    },

    // cloud: false — только в память телефона (пока облачная копия не прочитана).
    // Telegram CloudStorage жёстко режет значения > 4096 символов синхронным throw — ужимаем копию и оборачиваем в try/catch.
    saveProfile(data, { cloud = true } = {}) {
        const text = JSON.stringify(data);
        const key = this.user?.id ? "pmb_profile:" + this.user.id : "pmb_profile";
        try { localStorage.setItem(key, text); } catch {}
        if (cloud && atLeast("6.9")) {
            let cloudText = text;
            if (cloudText.length > 4000) {
                try {
                    const slim = { ...data };
                    if (slim.learn?.sent) slim.learn = { ...slim.learn, sent: undefined };
                    if (slim.tips) delete slim.tips;
                    cloudText = JSON.stringify(slim);
                } catch {}
            }
            if (cloudText.length <= 4096) {
                try { wa.CloudStorage.setItem("pmb_profile", cloudText, () => {}); } catch {}
            }
        }
    },

    share(text, url) {
        const link = `https://t.me/share/url?url=${encodeURIComponent(url || location.origin + location.pathname)}&text=${encodeURIComponent(text)}`;
        if (inTelegram) wa.openTelegramLink(link);
        else window.open(link, "_blank");
    },

    open(url) {
        if (inTelegram && url.startsWith("https://t.me/")) wa.openTelegramLink(url);
        else if (inTelegram) wa.openLink(url);
        else window.open(url, "_blank");
    },
};
