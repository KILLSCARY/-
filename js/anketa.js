// Предзапись на курс. Четыре вопроса, проверка ответов и отправка через prize.apply.

import { CLIENT_TYPES, GORILLA } from "./config.js";
import { prize } from "./prize.js";
import { tg } from "./tg.js";

import { CAPITAL_OPTIONS, EXPERIENCE_OPTIONS } from "./anketa-rules.mjs";
import { metaApi } from "./meta-client.js";
export { CAPITAL_OPTIONS, EXPERIENCE_OPTIONS };

const STEPS = [
    { label: "Предзапись", hint: "4 вопроса" },
    { label: "Вопрос 1 из 4", hint: "Имя" },
    { label: "Вопрос 2 из 4", hint: "Для связи" },
    { label: "Вопрос 3 из 4", hint: "Капитал" },
    { label: "Вопрос 4 из 4", hint: "Опыт" },
    { label: "Проверка", hint: "Все ответы готовы" },
];

const ICO_X = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>`;
const ICO_PENCIL = `<svg class="wz-rev-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>`;
const ICO_CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;

const fmtNum = (n) => Math.floor(n || 0).toLocaleString("ru-RU").replace(/\s/g, "\u00a0");

// Форматирование телефона: автоформат +7 900 000-00-00 для РФ/КЗ и поддержка международных номеров (+375, +998, +971 и др.)
export function normalizeRuPhoneDigits(raw) {
    let digits = String(raw || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits[0] === "8") digits = "7" + digits.slice(1);
    else if (digits[0] !== "7") digits = "7" + digits;
    return digits.slice(0, 11);
}

export function formatRuPhone(raw) {
    const s = String(raw || "").trim();
    const digits = s.replace(/\D/g, "");
    if (!digits) return s.startsWith("+") ? "+" : "";
    // Международный номер с явным «+» и не-российским кодом (+375, +998, +380, +971, +995, +49 и т.д.)
    if (s.startsWith("+") && digits[0] !== "7") {
        const d = digits.slice(0, 15);
        return "+" + d.replace(/^(\d{1,3})(\d{0,3})(\d{0,3})(\d{0,2})(\d{0,4})$/, (_, a, b, c, d2, e) =>
            [a, b, c, d2, e].filter(Boolean).join(" "));
    }
    const d = normalizeRuPhoneDigits(digits);
    const rest = d.slice(1);
    if (!rest.length) return "+7";
    let out = "+7 " + rest.slice(0, 3);
    if (rest.length > 3) out += " " + rest.slice(3, 6);
    if (rest.length > 6) out += "-" + rest.slice(6, 8);
    if (rest.length > 8) out += "-" + rest.slice(8, 10);
    return out;
}

export function isValidRuPhone(raw) {
    const s = String(raw || "").trim();
    const digits = s.replace(/\D/g, "");
    if (s.startsWith("+") && digits[0] !== "7") {
        return digits.length >= 10 && digits.length <= 15;
    }
    return normalizeRuPhoneDigits(digits).length === 11;
}

// Пары [вопрос, ответ] для заявки в Telegram и fallback-ссылки менеджеру (поддерживает и старые ключи анкеты)
export function formatAnketaPairs(ak) {
    if (!ak || typeof ak !== "object") return [];
    const pairs = [];
    if (ak.name) pairs.push(["Имя", ak.name]);
    if (ak.phone) pairs.push(["Телефон", ak.phone]);
    if (ak.capital) pairs.push(["Текущий капитал", ak.capital]);
    if (ak.experience) pairs.push(["Опыт в заработке", ak.experience]);
    if (!pairs.length && GORILLA?.anketa) {
        for (const q of GORILLA.anketa) {
            if (ak[q.id]) pairs.push([q.q, ak[q.id]]);
        }
    }
    return pairs;
}

function escapeHtml(s) {
    return String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

let activeClose = null;

export function openPmbAnketa(game, { extra = "", onDone = null, capital = "" } = {}) {
    if (activeClose) activeClose(false);

    const profile = game?.profile;
    const initData = profile?.data || {};
    const saved = initData.anketa || {};
    const tgUser = tg.user || {};

    const state = {
        name: (saved.name || tgUser.first_name || "").trim(),
        phone: formatRuPhone(saved.phone || (/\d{7,}/.test(initData.leadContact || "") ? initData.leadContact : "")),
        capital: CAPITAL_OPTIONS.includes(capital) ? capital : (CAPITAL_OPTIONS.includes(saved.capital) ? saved.capital : ""),
        experience: EXPERIENCE_OPTIONS.includes(saved.experience) ? saved.experience : "",
    };

    let step = 0; // 0..4 шаги, 5 проверка, 6 успешно отправлено
    let maxStep = 0;
    let returnToReview = false;
    let busy = false;
    let closed = false;
    let autoTimer = 0;
    let errMsg = "";
    let submitInfo = { points: 0, offline: false };

    const prevBack = tg._onBack || null;
    tg.guardClose(true);

    let root = document.getElementById("pmb-anketa");
    if (!root) {
        root = document.createElement("div");
        root.id = "pmb-anketa";
        root.className = "modal pmb-anketa";
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-modal", "true");
        root.setAttribute("aria-label", "Анкета предзаписи на курс «Покоритель Московской Биржи»");
        document.body.append(root);
    }

    // Подстраиваем нижний отступ под экранную клавиатуру на iOS/Android
    const onViewport = () => {
        const vv = window.visualViewport;
        if (!vv) return;
        const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        root.style.setProperty("--wz-kb", `${Math.round(kb)}px`);
    };
    window.visualViewport?.addEventListener("resize", onViewport);
    window.visualViewport?.addEventListener("scroll", onViewport);

    const onKeyDown = (e) => {
        if (e.key === "Escape" && !busy) {
            e.preventDefault();
            close(step === 6);
        }
    };

    const close = (completed = false) => {
        if (closed) return;
        closed = true;
        clearTimeout(autoTimer);
        document.removeEventListener("keydown", onKeyDown);
        window.visualViewport?.removeEventListener("resize", onViewport);
        window.visualViewport?.removeEventListener("scroll", onViewport);
        tg.backButton(prevBack);
        tg.guardClose(false);
        root.style.removeProperty("--wz-kb");
        root.hidden = true;
        root.innerHTML = "";
        if (activeClose === close) activeClose = null;
        game?.wakeLoop?.();
        onDone?.(Boolean(completed));
    };
    activeClose = close;
    document.addEventListener("keydown", onKeyDown);

    const syncBackBtn = () => {
        tg.backButton(() => {
            if (busy) return;
            if (step >= 1 && step <= 5) goBack();
            else close(step === 6);
        });
    };

    const go = (target) => {
        if (closed) return;
        clearTimeout(autoTimer);
        errMsg = "";
        step = Math.max(0, Math.min(6, target));
        if (step <= 5) maxStep = Math.max(maxStep, step);
        syncBackBtn();
        render();
        root.scrollTop = 0;
    };

    const advance = () => {
        if (returnToReview && step >= 1 && step <= 4) {
            returnToReview = false;
            go(5);
            return;
        }
        go(step + 1);
    };

    const goBack = () => {
        if (returnToReview && step >= 1 && step <= 4) {
            returnToReview = false;
            go(5);
            return;
        }
        if (step > 0) go(step - 1);
    };

    const accepted = (result, offline) => {
        const live = profile.data;
        live.anketa = { ...state, name: state.name.trim() };
        live.anketaOpen = false;
        live.leadContact = state.phone;
        (live.tasksDone ||= {}).razbor = 1;
        profile.unlockHero("pavel");
        profile.save();
        if (result.meta) game.hub.meta = result.meta;
        game.hub.task("anketa");
        game.hub.render();
        if (game.hub.current === "rating") game.hub.showRating();
        game.audio?.play("record");
        submitInfo = { ...result, offline };
        go(6);
    };

    const submit = async () => {
        if (busy) return;
        if (!state.name.trim()) { errMsg = "Укажи своё имя"; return render(); }
        if (!isValidRuPhone(state.phone)) { errMsg = "Укажи корректный номер телефона"; return render(); }
        if (!state.capital) { errMsg = "Выбери текущий капитал"; return render(); }
        if (!state.experience) { errMsg = "Выбери опыт в заработке"; return render(); }

        busy = true;
        errMsg = "";
        render();

        const pairs = formatAnketaPairs(state);
        const ch = profile?.chapter?.() || { done: false, index: 0 };
        const weak = profile?.weakType?.();
        const noteParts = [extra, `Имя: ${state.name.trim()}`].filter(Boolean);
        const curData = profile?.data || {};

        if (prize.online) {
            const firstApplication = game.hub.meta?.leadPaid === false;
            const r = await prize.apply({
                contact: state.phone,
                note: noteParts.join(" · "),
                anketa: pairs,
                phrases: profile?.phrases?.() || [],
                code: weak ? CLIENT_TYPES[weak]?.tag || "" : "",
                progress: `${ch.done ? "сюжет пройден" : `глава ${ch.index + 1}`}, заработано ${fmtNum(curData.earned)} золота, рекорд ${fmtNum(game?.best)}`,
                knowledge: game?.hub?.learn?.summary?.() || "",
            });
            // Если потерялся ответ на первую отправку, проверяем серверную отметку.
            // Для правок старой анкеты эта отметка не доказывает принятие новых ответов.
            if (!closed && firstApplication && navigator.onLine &&
                (!r?.status || r.status >= 500 || r.error === "too_often")) {
                await game.hub.loadMeta();
                if (!closed && game.hub.meta?.leadPaid) {
                    busy = false;
                    accepted({ meta: game.hub.meta }, false);
                    return;
                }
            }
            busy = false;
            if (closed) return;
            if (r?.status === 200 && r.ok) {
                accepted(r, false);
                if (r.bonusPending) {
                    await game.hub.loadMeta();
                    if (!closed && game.hub.meta?.leadPaid) {
                        submitInfo.meta = game.hub.meta;
                        render();
                    }
                }
                return;
            }
            if (r?.status === 429 && r?.error === "too_often") {
                errMsg = "Заявка уже отправлена — менеджер скоро напишет. Повторить можно через 10 минут.";
            } else if (r?.status === 429) {
                errMsg = "Сеть временно перегружена — нажми «Отправить анкету» ещё раз через пару секунд.";
            } else if (r?.status === 401) {
                errMsg = "Сессия Telegram устарела — закрой и открой игру заново.";
            } else if (r?.status === 503) {
                errMsg = "Приём заявок временно недоступен. Попробуй чуть позже.";
            } else {
                errMsg = "Не получилось отправить анкету. Попробуй ещё раз.";
            }
            render();
            return;
        }

        // Локальный предпросмотр / запуск вне Telegram
        busy = false;
        if (closed) return;
        accepted(metaApi.localAnketa(), true);
    };

    const renderProgress = () => {
        if (step === 6 || step === 0) return "";
        const m = STEPS[step];
        const segs = Array.from({ length: 4 }, (_, idx) => {
            const target = idx + 1;
            const clickable = target <= maxStep && target !== step;
            return `<button type="button" class="wz-seg${target <= step ? " is-done" : ""}" data-seg="${target}" ${clickable ? "" : "disabled"} aria-label="Вопрос ${target} из 4"><i></i></button>`;
        }).join("");
        return `
            <div class="wz-meta">
                <span class="wz-step-lbl">${m.label}</span>
                <span class="wz-step-hint">${m.hint}</span>
            </div>
            <div class="wz-prog">${segs}</div>
        `;
    };

    const renderBody = () => {
        const errHtml = errMsg ? `<p class="wz-err" role="alert">${escapeHtml(errMsg)}</p>` : "";

        if (step === 0) {
            return `
                <div class="wz-body">
                    <h2 class="wz-title">Разбор с Павлом</h2>
                    <p class="wz-intro-copy">Ответь на четыре вопроса. По указанному номеру с тобой свяжется команда курса.</p>
                    <p class="wz-reward">${game.hub.meta?.leadPaid ? "Бонус за анкету уже в кошельке" : "Павел и +2 500 NSS за первую анкету"}</p>
                    <div class="wz-actions">
                        <button type="button" class="wz-btn wz-btn-primary" data-next>Заполнить анкету</button>
                    </div>
                </div>
            `;
        }

        if (step === 1) {
            return `
                <div class="wz-body">
                    <h2 class="wz-title">КАК ТЕБЯ ЗОВУТ?</h2>
                    <label class="wz-field">
                        <input id="wz-name-in" class="wz-input${errMsg ? " is-err" : ""}" type="text" maxlength="60" autocomplete="given-name" placeholder="Имя" value="${escapeHtml(state.name)}">
                    </label>
                    ${errHtml}
                    <div class="wz-actions">
                        <button type="button" class="wz-btn wz-btn-back" data-back>НАЗАД</button>
                        <button type="button" class="wz-btn wz-btn-primary" data-next>${returnToReview ? "СОХРАНИТЬ" : "ДАЛЕЕ"}</button>
                    </div>
                </div>
            `;
        }

        if (step === 2) {
            return `
                <div class="wz-body">
                    <h2 class="wz-title">НОМЕР ТЕЛЕФОНА</h2>
                    <label class="wz-field">
                        <input id="wz-phone-in" class="wz-input${errMsg ? " is-err" : ""}" type="tel" inputmode="tel" maxlength="24" autocomplete="tel" placeholder="+7 900 000-00-00" value="${escapeHtml(state.phone)}">
                    </label>
                    <p class="wz-note">Телефон нужен команде для связи по предоставлению места. Без спама.</p>
                    ${errHtml}
                    <div class="wz-actions">
                        <button type="button" class="wz-btn wz-btn-back" data-back>НАЗАД</button>
                        <button type="button" class="wz-btn wz-btn-primary" data-next>${returnToReview ? "СОХРАНИТЬ" : "ДАЛЕЕ"}</button>
                    </div>
                </div>
            `;
        }

        if (step === 3) {
            const opts = CAPITAL_OPTIONS.map((opt, idx) => `
                <button type="button" class="wz-opt${state.capital === opt ? " is-picked" : ""}" data-cap="${idx}" role="radio" aria-checked="${state.capital === opt ? "true" : "false"}">
                    <span>${escapeHtml(opt)}</span>
                    <i class="wz-opt-dot" aria-hidden="true"></i>
                </button>
            `).join("");
            return `
                <div class="wz-body">
                    <h2 class="wz-title">ТВОЙ ТЕКУЩИЙ КАПИТАЛ</h2>
                    <div class="wz-opts" role="radiogroup" aria-label="Твой текущий капитал">${opts}</div>
                    ${errHtml}
                    <div class="wz-actions">
                        <button type="button" class="wz-btn wz-btn-back" data-back>НАЗАД</button>
                        <button type="button" class="wz-btn wz-btn-primary" data-next>${returnToReview ? "СОХРАНИТЬ" : "ДАЛЕЕ"}</button>
                    </div>
                </div>
            `;
        }

        if (step === 4) {
            const opts = EXPERIENCE_OPTIONS.map((opt, idx) => `
                <button type="button" class="wz-opt${state.experience === opt ? " is-picked" : ""}" data-exp="${idx}" role="radio" aria-checked="${state.experience === opt ? "true" : "false"}">
                    <span>${escapeHtml(opt)}</span>
                    <i class="wz-opt-dot" aria-hidden="true"></i>
                </button>
            `).join("");
            return `
                <div class="wz-body">
                    <h2 class="wz-title">КАКОЙ ТВОЙ ОПЫТ В ЗАРАБОТКЕ?</h2>
                    <div class="wz-opts" role="radiogroup" aria-label="Какой твой опыт в заработке?">${opts}</div>
                    ${errHtml}
                    <div class="wz-actions">
                        <button type="button" class="wz-btn wz-btn-back" data-back>НАЗАД</button>
                        <button type="button" class="wz-btn wz-btn-primary" data-next>${returnToReview ? "СОХРАНИТЬ" : "ДАЛЕЕ"}</button>
                    </div>
                </div>
            `;
        }

        if (step === 5) {
            const manager = game?.hub?.managerLink?.(extra);
            const fallbackBtn = errMsg && manager
                ? `<button type="button" class="wz-btn-link" data-mgr>Написать менеджеру напрямую</button>`
                : "";
            return `
                <div class="wz-body">
                    <h2 class="wz-title">ПРОВЕРЬ СВОИ ОТВЕТЫ</h2>
                    <div class="wz-review">
                        <button type="button" class="wz-rev-item" data-edit="1">
                            <span class="wz-rev-top"><span class="wz-rev-lbl">Имя</span>${ICO_PENCIL}</span>
                            <span class="wz-rev-val">${escapeHtml(state.name)}</span>
                        </button>
                        <button type="button" class="wz-rev-item is-right" data-edit="2">
                            <span class="wz-rev-top"><span class="wz-rev-lbl">Телефон</span>${ICO_PENCIL}</span>
                            <span class="wz-rev-val">${escapeHtml(state.phone)}</span>
                        </button>
                        <button type="button" class="wz-rev-item is-full" data-edit="3">
                            <span class="wz-rev-top"><span class="wz-rev-lbl">Текущий капитал</span>${ICO_PENCIL}</span>
                            <span class="wz-rev-val">${escapeHtml(state.capital)}</span>
                        </button>
                        <button type="button" class="wz-rev-item is-full" data-edit="4">
                            <span class="wz-rev-top"><span class="wz-rev-lbl">Опыт</span>${ICO_PENCIL}</span>
                            <span class="wz-rev-val">${escapeHtml(state.experience)}</span>
                        </button>
                    </div>
                    <p class="wz-note">Нажми на ответ, чтобы его изменить.</p>
                    ${errHtml}
                    <div class="wz-actions">
                        <button type="button" class="wz-btn wz-btn-back" data-back ${busy ? "disabled" : ""}>НАЗАД</button>
                        <button type="button" class="wz-btn wz-btn-primary" data-submit ${busy ? "disabled" : ""}>${busy ? "ОТПРАВЛЯЕМ…" : "ОТПРАВИТЬ АНКЕТУ"}</button>
                    </div>
                    ${fallbackBtn}
                </div>
            `;
        }

        // Step 6: Успешная отправка
        const manager = game?.hub?.managerLink?.(extra);
        return `
            <div class="wz-body wz-done">
                <div class="wz-done-badge">${ICO_CHECK}</div>
                <h2 class="wz-title">${submitInfo.offline ? "Анкета сохранена" : "Анкета принята"}</h2>
                <p class="wz-done-copy">${submitInfo.offline ? "Локальный просмотр. Ответы сохранены на этом устройстве." : `Команда курса свяжется с тобой по номеру <strong>${escapeHtml(state.phone)}</strong>.`}</p>
                <p class="wz-reward" role="status">${submitInfo.nss > 0 ? `+${fmtNum(submitInfo.nss)} NSS` : submitInfo.meta?.leadPaid ? "Бонус уже начислен" : "Подтверждаем бонус…"} · Павел в команде</p>
                ${submitInfo.points ? `<p class="wz-done-pts">+${submitInfo.points} в рейтинг</p>` : ""}
                <div class="wz-actions" style="width:100%">
                    <button type="button" class="wz-btn wz-btn-primary" data-finish>ВЕРНУТЬСЯ В ИГРУ</button>
                </div>
                ${submitInfo.offline && manager ? `<button type="button" class="wz-btn-link" data-mgr>Написать менеджеру в Telegram</button>` : ""}
            </div>
        `;
    };

    const render = () => {
        root.innerHTML = `
            <button type="button" class="wz-close" data-close aria-label="Закрыть анкету">${ICO_X}</button>
            <div class="wz-wrap">
                <header class="wz-brand">
                    <img src="img/heroes/pavel.jpg" alt="">
                    <div><h1>Покоритель Московской биржи</h1><p>Анкета предзаписи на курс</p></div>
                </header>
                <section class="wz-card">
                    ${renderProgress()}
                    ${renderBody()}
                </section>
            </div>
        `;

        root.querySelector("[data-close]")?.addEventListener("click", () => { if (!busy) close(step === 6); });
        root.querySelectorAll("[data-seg]").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (busy) return;
                const target = Number(btn.dataset.seg);
                if (!Number.isNaN(target) && target <= maxStep) {
                    returnToReview = false;
                    go(target);
                }
            });
        });

        root.querySelector("[data-back]")?.addEventListener("click", goBack);
        root.querySelector("[data-finish]")?.addEventListener("click", () => close(true));
        root.querySelector("[data-mgr]")?.addEventListener("click", () => {
            const url = game?.hub?.managerLink?.(extra);
            if (url) tg.open(url);
        });

        if (step === 0) {
            root.querySelector("[data-next]")?.addEventListener("click", () => go(1));
        }

        if (step === 1) {
            const input = root.querySelector("#wz-name-in");
            const validateNext = () => {
                state.name = (input.value || "").trim();
                if (state.name.length < 2) {
                    errMsg = "Введи своё имя";
                    render();
                    root.querySelector("#wz-name-in")?.focus();
                    return;
                }
                advance();
            };
            input?.addEventListener("input", () => {
                state.name = input.value;
                if (errMsg) {
                    errMsg = "";
                    input.classList.remove("is-err");
                    root.querySelector(".wz-err")?.remove();
                }
            });
            input?.addEventListener("keydown", (e) => {
                if (e.key === "Enter") { e.preventDefault(); validateNext(); }
            });
            root.querySelector("[data-next]")?.addEventListener("click", validateNext);
            requestAnimationFrame(() => input?.focus({ preventScroll: true }));
        }

        if (step === 2) {
            const input = root.querySelector("#wz-phone-in");
            const validateNext = () => {
                state.phone = formatRuPhone(input.value);
                if (!isValidRuPhone(state.phone)) {
                    errMsg = "Введи полный номер: +7 900 000-00-00";
                    render();
                    root.querySelector("#wz-phone-in")?.focus();
                    return;
                }
                advance();
            };
            input?.addEventListener("input", () => {
                const formatted = formatRuPhone(input.value);
                state.phone = formatted;
                input.value = formatted;
                if (errMsg) {
                    errMsg = "";
                    input.classList.remove("is-err");
                    root.querySelector(".wz-err")?.remove();
                }
            });
            input?.addEventListener("keydown", (e) => {
                if (e.key === "Enter") { e.preventDefault(); validateNext(); }
            });
            root.querySelector("[data-next]")?.addEventListener("click", validateNext);
            requestAnimationFrame(() => input?.focus({ preventScroll: true }));
        }

        if (step === 3) {
            let pickedLock = false;
            root.querySelectorAll("[data-cap]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    if (pickedLock) return;
                    pickedLock = true;
                    const idx = Number(btn.dataset.cap);
                    state.capital = CAPITAL_OPTIONS[idx] || "";
                    errMsg = "";
                    root.querySelectorAll("[data-cap]").forEach((b) => {
                        const on = b === btn;
                        b.classList.toggle("is-picked", on);
                        b.setAttribute("aria-checked", on ? "true" : "false");
                    });
                    clearTimeout(autoTimer);
                    autoTimer = setTimeout(advance, 170);
                });
            });
            root.querySelector("[data-next]")?.addEventListener("click", () => {
                if (pickedLock) return;
                if (!state.capital) { errMsg = "Выбери один из вариантов"; render(); return; }
                advance();
            });
        }

        if (step === 4) {
            let pickedLock = false;
            root.querySelectorAll("[data-exp]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    if (pickedLock) return;
                    pickedLock = true;
                    const idx = Number(btn.dataset.exp);
                    state.experience = EXPERIENCE_OPTIONS[idx] || "";
                    errMsg = "";
                    root.querySelectorAll("[data-exp]").forEach((b) => {
                        const on = b === btn;
                        b.classList.toggle("is-picked", on);
                        b.setAttribute("aria-checked", on ? "true" : "false");
                    });
                    clearTimeout(autoTimer);
                    autoTimer = setTimeout(advance, 170);
                });
            });
            root.querySelector("[data-next]")?.addEventListener("click", () => {
                if (pickedLock) return;
                if (!state.experience) { errMsg = "Выбери один из вариантов"; render(); return; }
                advance();
            });
        }

        if (step === 5) {
            root.querySelectorAll("[data-edit]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    if (busy) return;
                    const target = Number(btn.dataset.edit);
                    returnToReview = true;
                    go(target);
                });
            });
            root.querySelector("[data-submit]")?.addEventListener("click", submit);
        }
    };

    root.hidden = false;
    syncBackBtn();
    render();
    return { close };
}
