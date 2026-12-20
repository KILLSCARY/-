// Единые ссылки, расчёты и шторки воронки pmb-nss.com («Внести бронь» и «Подробнее о курсе»).
// Модуль лёгкий и не зависит от Three.js — безопасно импортируется и из комикса на старте, и из меню.

export const PMB_LINKS = {
    site: "https://pmb-nss.com/",
    yookassa: "https://yookassa.ru/my/i/axnPQGkMZxp5/l",
    lava: "https://app.lava.top/products/babb83ab-d842-4ded-a8da-ff42ebbc2f72/39ea22cf-d102-4f0b-ac8f-e9483263176e?currency=USD",
    supbot: "https://t.me/nss_supbot",
    support: "https://t.me/nss_supbot?text=%D0%9F%D1%80%D0%B8%D0%B2%D0%B5%D1%82%D1%81%D1%82%D0%B2%D1%83%D1%8E!%20%D0%A3%20%D0%BC%D0%B5%D0%BD%D1%8F%20%D0%B2%D0%BE%D0%BF%D1%80%D0%BE%D1%81%20%D0%BF%D0%BE%20%D0%BA%D1%83%D1%80%D1%81%D1%83%20%C2%AB%D0%9F%D0%BE%D0%BA%D0%BE%D1%80%D0%B8%D1%82%D0%B5%D0%BB%D1%8C%20%D0%9C%D0%BE%D1%81%D0%BA%D0%BE%D0%B2%D1%81%D0%BA%D0%BE%D0%B9%20%D0%91%D0%B8%D1%80%D0%B6%D0%B8%C2%BB",
};

// Расчётная модель с сайта pmb-nss.com (+20% в месяц с реинвестом, до расходов и налогов)
export const CALC_TIERS = [
    { id: "50k", label: "50к ₽", month: "+10 000 ₽", year1: "446 тыс. ₽", year2: "3,97 млн ₽" },
    { id: "100k", label: "100к ₽", month: "+20 000 ₽", year1: "892 тыс. ₽", year2: "7,95 млн ₽" },
    { id: "300k", label: "300к ₽", month: "+60 000 ₽", year1: "2,67 млн ₽", year2: "23,85 млн ₽" },
    { id: "500k", label: "500к ₽", month: "+100 000 ₽", year1: "4,46 млн ₽", year2: "39,75 млн ₽" },
];

export const PMB_MODULES = [
    ["01", "Фундамент и 0 ₽ свопы", "Регистрация на площадках со спецусловиями НСС, отключение свопов и работа полностью в белую."],
    ["02", "Математика арбитража", "Спецификации контрактов, расчёт комиссий и балансировка счетов без маржин-колла."],
    ["03", "Софт-сканер и риски", "Полная настройка сканера НСС, моделирование сделок и контроль каждого рубля."],
    ["04", "Первые сделки (7–10 день)", "Базовый арбитраж MOEX ↔ Forex и повторение реальных сделок команды."],
    ["05", "Мультирынок", "Валютные тройники MOEX–Forex и связка MOEX–Crypto для роста числа сделок."],
    ["06", "Арбитраж акций MOEX", "Поиск неэффективностей в акциях для ускоренного разгона небольшого депозита."],
    ["07", "Капитал инвесторов", "Подготовка статистики для фондов-партнёров и масштабирование без потолка депозита."],
];

const IC = {
    close: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
    ext: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>`,
    shield: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
    arrow: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
};

export function openExternalUrl(url) {
    const wa = window.Telegram?.WebApp;
    try {
        wa?.HapticFeedback?.impactOccurred?.("light");
    } catch {}
    try {
        if (/^https:\/\/t\.me\//i.test(url) && wa?.openTelegramLink) {
            wa.openTelegramLink(url);
            return;
        }
        if (wa?.openLink) {
            wa.openLink(url);
            return;
        }
    } catch {}
    window.open(url, "_blank", "noopener,noreferrer");
}

function mountModal({ label, body, onBind }) {
    document.getElementById("pmb-offer-modal")?.remove();
    const prevFocus = document.activeElement;
    const wrap = document.createElement("div");
    wrap.id = "pmb-offer-modal";
    wrap.className = "pmb-sh-wrap";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute("aria-label", label);
    wrap.tabIndex = -1;
    wrap.innerHTML = body;
    document.body.appendChild(wrap);

    const close = () => {
        window.removeEventListener("keydown", onKey, true);
        wrap.remove();
        if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true });
    };
    const onKey = (e) => {
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            close();
        }
    };
    window.addEventListener("keydown", onKey, true);
    wrap.addEventListener("click", (e) => {
        if (e.target === wrap || e.target.closest("[data-pmb-close]")) {
            close();
            return;
        }
        const urlBtn = e.target.closest("[data-pmb-url]");
        if (urlBtn) {
            openExternalUrl(urlBtn.dataset.pmbUrl);
            return;
        }
        onBind?.(e, close);
    });
    wrap.querySelector("[data-pmb-close]")?.focus({ preventScroll: true });
    return close;
}

export function openBookingSheet() {
    return mountModal({
        label: "Внести возвратную бронь — 9 900 ₽",
        body: `
            <div class="pmb-sh-card">
                <div class="pmb-sh-head">
                    <div>
                        <span class="pmb-sh-kicker">Возвратная бронь · pmb-nss.com</span>
                        <h3>Выбери способ оплаты</h3>
                    </div>
                    <button type="button" class="pmb-sh-x" data-pmb-close aria-label="Закрыть">${IC.close}</button>
                </div>
                <div class="pmb-sh-price-row">
                    <b class="pmb-sh-price">9 900 ₽</b>
                    <span>идёт в счёт курса</span>
                </div>
                <p class="pmb-sh-lead">Бронь закрепляет место в потоке, бонусы по очередности и приоритетный созвон с командой.</p>
                <div class="pmb-sh-safe">
                    ${IC.shield}
                    <span>Если курс не подойдёт, бронь можно вернуть полностью — в том числе после созвона.</span>
                </div>
                <div class="pmb-sh-pays">
                    <button type="button" class="pmb-sh-pay is-mint" data-pmb-url="${PMB_LINKS.yookassa}">
                        <span><b>Оплатить рублями</b><small>ЮKassa · карты РФ и СБП</small></span>
                        ${IC.ext}
                    </button>
                    <button type="button" class="pmb-sh-pay" data-pmb-url="${PMB_LINKS.lava}">
                        <span><b>Оплата в долларах и евро</b><small>Зарубежные карты, Apple Pay, PayPal</small></span>
                        ${IC.ext}
                    </button>
                </div>
                <div class="pmb-sh-foot">
                    <span>После оплаты отправь квитанцию в бот:</span>
                    <button type="button" class="pmb-sh-bot" data-pmb-url="${PMB_LINKS.supbot}">@nss_supbot</button>
                </div>
            </div>
        `,
    });
}

export function openDetailsSheet({ onAnketa = null } = {}) {
    return mountModal({
        label: "Подробнее о курсе «Покоритель Московской Биржи»",
        body: `
            <div class="pmb-sh-card is-tall">
                <div class="pmb-sh-head">
                    <div>
                        <span class="pmb-sh-kicker">3 месяца · 7 модулей · pmb-nss.com</span>
                        <h3>Подробнее о программе</h3>
                    </div>
                    <button type="button" class="pmb-sh-x" data-pmb-close aria-label="Закрыть">${IC.close}</button>
                </div>
                <div class="pmb-sh-scroll">
                    <div class="pmb-sh-safe">
                        ${IC.shield}
                        <span><b>Гарантия 100%:</b> делаешь всё по инструкции, повторяешь за нами, а плюса нет — возвращаем всю оплату.</span>
                    </div>
                    <div class="pmb-sh-sec">
                        <div class="pmb-sh-sec-t">Программа курса</div>
                        <div class="pmb-sh-mods">
                            ${PMB_MODULES.map(([n, t, d]) => `
                                <div class="pmb-sh-mod">
                                    <i>${n}</i>
                                    <div><b>${t}</b><p>${d}</p></div>
                                </div>
                            `).join("")}
                        </div>
                    </div>
                    <div class="pmb-sh-sec">
                        <div class="pmb-sh-sec-t">Бонусы очереди (всего 900 мест)</div>
                        <div class="pmb-sh-bonuses">
                            <div><b>1–100 место</b><span>Витамин D3, ежовик, анирацетам и любая книга Павла Инакова</span></div>
                            <div><b>101–300 место</b><span>Витамин D3 и ежовик</span></div>
                            <div><b>Подарок тарифа</b><span>Курс на выбор: ПН 7.0, Финансовый Ебобо 2.0 или Забыть бывшую 2.0</span></div>
                        </div>
                    </div>
                </div>
                <div class="pmb-sh-sticky">
                    <button type="button" class="pmb-sh-mint" data-pmb-book>
                        <span>Внести возвратную бронь · 9 900 ₽</span>
                        ${IC.arrow}
                    </button>
                    <div class="pmb-sh-links">
                        ${onAnketa ? `<button type="button" class="pmb-sh-ghost" data-pmb-anketa>Анкета · +2 500 NSS</button>` : ""}
                        <button type="button" class="pmb-sh-ghost" data-pmb-url="${PMB_LINKS.site}">Сайт pmb-nss.com ${IC.ext}</button>
                        <button type="button" class="pmb-sh-ghost" data-pmb-url="${PMB_LINKS.support}">Вопрос команде</button>
                    </div>
                </div>
            </div>
        `,
        onBind(e, close) {
            if (e.target.closest("[data-pmb-book]")) {
                close();
                openBookingSheet();
                return;
            }
            if (e.target.closest("[data-pmb-anketa]") && onAnketa) {
                close();
                onAnketa();
            }
        },
    });
}
