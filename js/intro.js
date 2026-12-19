// Интро при первом запуске игры: заставка с названием → экран блокировки с уведомлением → переписка.
// Наташа Инфокоуч (SCAM) зовёт угадывать направление и показывает обрезанный скрин, Павел Инаков объясняет связку,
// Горилла зовёт на станцию «Биржа». Итог промиса: "run" — игрок нажал «Начать забег», "skip" — пропустил.
// Стили — css/intro.css, все классы с префиксом pi-, чтобы не пересекаться со стилями игры.

const SKYLINE = "img/intro/skyline.jpg";
// Ролик для заставки: положите файл и укажите путь, например "video/intro.mp4". Пока его нет — панорама Москвы
const INTRO_VIDEO = null;

const PEOPLE = {
    natasha: { name: "Наташа Инфокоуч", ava: "img/heroes/mizulina.webp", status: "Telegram: много жалоб на мошенничество", scam: true },
    pavel: { name: "Павел Инаков", ava: "img/heroes/pavel.jpg", status: "команда арбитража" },
    gorilla: { name: "Горилла", ava: "img/heroes/gorilla.jpg", status: "команда арбитража" },
};

const ICONS = {
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    chevUp: '<path d="m18 15-6-6-6 6"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
};
const icon = (n, cls = "") => `<svg class="pi-i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;
const html = (s) => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild; };
const fmt = (n) => (n < 0 ? "−" : "") + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
const signed = (n) => (n > 0 ? "+" : "") + fmt(n);
const scam = (p) => (p.scam ? `<span class="pi-scam">SCAM</span>` : "");
const nameRow = (p) => `<span class="pi-name"><span class="pi-name-txt">${p.name}</span>${scam(p)}</span>`;

export function showIntro({ onBeat } = {}) {
    return new Promise((resolve) => {
        let alive = true;
        const timers = [];
        const later = (fn, ms) => { const id = setTimeout(() => alive && fn(), ms); timers.push(id); return id; };
        const wait = (ms) => new Promise((r) => later(r, ms));
        const beat = (name) => { try { onBeat?.(name); } catch {} };

        const root = html(`<div id="pmb-intro" role="dialog" aria-modal="true" aria-label="Интро">
            <section class="pi-scene pi-title pi-on" data-s="title">
                <div class="pi-media">
                    <img src="${SKYLINE}" alt="">
                    <video muted playsinline preload="auto"></video>
                    <canvas class="pi-dust" aria-hidden="true"></canvas>
                </div>
                <div class="pi-shade"></div>
                <div class="pi-col">
                    <div class="pi-title-top">
                        <span class="pi-stamp"><i></i>MOEX · XAU · FOREX</span>
                        <button class="pi-skip" type="button">Пропустить интро</button>
                    </div>
                    <div class="pi-copy">
                        <span class="pi-kicker">Москва, 23:47</span>
                        <span class="pi-rule" aria-hidden="true"></span>
                        <h1>Покоритель Московской биржи</h1>
                        <p>Тебе пишут. Не все, кто пишет про биржу, на твоей стороне</p>
                        <div class="pi-title-foot">
                            <span class="pi-title-tap">Нажми, чтобы продолжить</span>
                            <span class="pi-title-bar"><i></i></span>
                        </div>
                    </div>
                </div>
            </section>

            <section class="pi-scene pi-lock" data-s="lock">
                <div class="pi-lock-bg" style="background-image:url(${SKYLINE})"></div>
                <div class="pi-lock-vignette"></div>
                <div class="pi-col">
                    <div class="pi-status">
                        <span>23:47</span>
                        <div class="pi-status-r">
                            <span class="pi-sig" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
                            <span>5G</span>
                            <span class="pi-bat" aria-hidden="true"><i></i></span>
                        </div>
                    </div>
                    <div class="pi-padlock" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                            <path class="pi-shackle" d="M7 11V7a5 5 0 0 1 10 0v4"/>
                            <rect x="4" y="11" width="16" height="10" rx="2.5"/>
                        </svg>
                    </div>
                    <div class="pi-time"><span>${dateLabel()}</span><b>23:47</b></div>
                    <div class="pi-notes" data-k="notes"></div>
                    <button class="pi-swipe" type="button" data-k="swipe">
                        <span class="pi-swipe-chev">${icon("chevUp", "pi-lg")}</span>
                        <span>Смахни вверх, чтобы открыть</span>
                        <i></i>
                    </button>
                </div>
            </section>

            <section class="pi-scene pi-chat" data-s="chat">
                <div class="pi-chat-backdrop" style="background-image:url(${SKYLINE})"></div>
                <div class="pi-col">
                    <div class="pi-view pi-list">
                        <div class="pi-list-head"><b>Чаты</b></div>
                        <div class="pi-search">${icon("search")} Поиск</div>
                        <div data-k="dialogs"></div>
                    </div>
                    <div class="pi-view pi-room">
                        <div class="pi-head">
                            <button class="pi-back" type="button" aria-label="Назад">${icon("back", "pi-lg")}<span class="pi-back-cnt" data-k="backcnt"></span></button>
                            <div class="pi-ava" data-k="rava"></div>
                            <div class="pi-t"><span data-k="rname"></span><small data-k="rstatus"></small></div>
                        </div>
                        <div class="pi-host"></div>
                        <div class="pi-replies" data-k="replies"></div>
                    </div>
                    <button class="pi-notif" type="button" data-k="notif">
                        <div class="pi-ava" data-k="nava"></div>
                        <div class="pi-t"><span data-k="nname"></span><span data-k="ntext"></span></div>
                        <span class="pi-notif-cta" data-k="ncta">Открыть</span>
                    </button>
                </div>
            </section>
        </div>`);
        document.body.append(root);
        const k = (n) => root.querySelector(`[data-k="${n}"]`);
        const titleSec = root.querySelector('[data-s="title"]');
        const lockSec = root.querySelector('[data-s="lock"]');
        const chatSec = root.querySelector('[data-s="chat"]');

        // ---------- 1. Заставка + лёгкие золотые огни на canvas ----------
        const video = root.querySelector("video");
        if (INTRO_VIDEO) {
            video.addEventListener("loadeddata", () => { root.querySelector(".pi-media").classList.add("pi-video"); video.play().catch(() => {}); }, { once: true });
            video.src = INTRO_VIDEO;
        }
        const dust = startDust(root.querySelector(".pi-dust"));
        requestAnimationFrame(() => requestAnimationFrame(() => titleSec.classList.add("pi-play")));

        let titleDone = false;
        const toLock = () => {
            if (titleDone || !alive) return;
            titleDone = true;
            video.pause();
            dust.stop();
            lockSec.classList.add("pi-on");
            titleSec.classList.add("pi-exit");
            later(() => titleSec.classList.remove("pi-on"), 500);
            lockScreen();
        };
        later(toLock, 5200);
        titleSec.addEventListener("click", (e) => { if (!e.target.closest(".pi-skip")) toLock(); });
        root.querySelector(".pi-skip").onclick = (e) => { e.stopPropagation(); finish("skip"); };
        beat("title");

        // ---------- 2. Экран блокировки + живой свайп вверх ----------
        const C = {};
        let order = 0, current = null, notifTimer = 0;
        const blocked = new Set();
        const typingWho = new Set();
        for (const id of Object.keys(PEOPLE)) {
            const box = document.createElement("div"); box.className = "pi-msgs";
            C[id] = { id, box, unread: 0, last: "", t: 0, pending: null, jump: null, waiters: [] };
        }
        const list = root.querySelector(".pi-list"), room = root.querySelector(".pi-room"), host = root.querySelector(".pi-host");

        function seedNatasha() {
            if (C.natasha.t > 0) return;
            C.natasha.box.append(textNode("pi-sys", "сегодня"));
            push("natasha", textNode("pi-them", "Привет, видела, ты заинтересовался биржей", true), "Привет, видела, ты заинтересовался биржей", false);
            push("natasha", textNode("pi-them", "У меня ученики делают +40% в неделю на золоте", true), "У меня ученики делают +40% в неделю на золоте", false);
            C.natasha.unread = 2;
            renderDialogs();
        }

        function lockScreen() {
            beat("lock");
            seedNatasha();
            chatSec.classList.add("pi-under"); // список чатов уже готов под экраном блокировки

            const p = PEOPLE.natasha;
            const note = (text, delay) => later(() => {
                k("notes").prepend(html(`<div class="pi-note"><div class="pi-ava" style="background-image:url(${p.ava})"></div>
                    <div class="pi-t"><div class="pi-note-h">${nameRow(p)}<small>сейчас</small></div><span>${text}</span></div></div>`));
            }, delay);
            note("Привет, видела, ты заинтересовался биржей", 600);
            note("У меня ученики делают +40% в неделю на золоте", 1800);
            later(() => k("swipe").classList.add("pi-ready"), 2300);

            let y0 = null, dragging = false, opened = false;
            const unlock = () => {
                if (opened || !alive) return;
                opened = true;
                lockSec.classList.remove("pi-dragging");
                lockSec.classList.add("pi-unlocking");
                try { navigator.vibrate?.(18); } catch {}
                later(() => {
                    lockSec.style.transform = "";
                    chatSec.style.transform = "";
                    lockSec.classList.add("pi-unlocked");
                    chatSec.classList.remove("pi-under");
                    chatSec.classList.add("pi-on");
                    later(() => lockSec.classList.remove("pi-on"), 500);
                    chat();
                }, 170);
            };

            const col = lockSec.querySelector(".pi-col");
            col.addEventListener("pointerdown", (e) => {
                if (opened) return;
                y0 = e.clientY; dragging = true;
                lockSec.classList.add("pi-dragging");
            });
            col.addEventListener("pointermove", (e) => {
                if (!dragging || opened || y0 === null) return;
                const dy = Math.max(0, y0 - e.clientY);
                if (dy > 4) {
                    const pNorm = Math.min(1, dy / 220);
                    lockSec.style.transform = `translateY(${-dy}px)`;
                    chatSec.style.transform = `scale(${(0.95 + 0.05 * pNorm).toFixed(3)})`;
                }
            });
            const endDrag = (e) => {
                if (!dragging || opened) return;
                dragging = false;
                const dy = y0 !== null ? y0 - e.clientY : 0;
                y0 = null;
                if (dy > 48) unlock();
                else {
                    lockSec.classList.remove("pi-dragging");
                    lockSec.style.transform = "";
                    chatSec.style.transform = "";
                }
            };
            col.addEventListener("pointerup", endDrag);
            col.addEventListener("pointercancel", endDrag);
            k("swipe").onclick = unlock;
        }

        // ---------- 3. Переписка ----------
        function totalUnread(exclude) {
            return Object.values(C).reduce((sum, c) => sum + (c.id === exclude ? 0 : c.unread), 0);
        }
        function updateBackCount() {
            const n = totalUnread(current);
            k("backcnt").textContent = n > 0 ? String(n) : "";
        }
        function updateHeaderStatus(id) {
            if (current !== id) return;
            const p = PEOPLE[id];
            const el = k("rstatus");
            if (blocked.has(id)) {
                el.textContent = "Заблокирована";
                el.className = "pi-warn";
            } else if (typingWho.has(id)) {
                el.textContent = "печатает…";
                el.className = "pi-live";
            } else {
                el.textContent = p.status;
                el.className = p.scam ? "pi-warn" : "";
            }
            k("rava").classList.toggle("pi-blocked", blocked.has(id));
        }
        function renderDialogs() {
            const items = Object.values(C).filter((c) => c.t > 0).sort((a, b) => b.t - a.t);
            k("dialogs").innerHTML = items.map((c) => `<button class="pi-dlg ${c.unread ? "pi-unread" : ""}" type="button" data-c="${c.id}">
                <div class="pi-ava ${blocked.has(c.id) ? "pi-blocked" : ""}" style="background-image:url(${PEOPLE[c.id].ava})"></div>
                <div class="pi-t">${nameRow(PEOPLE[c.id])}<span></span></div>
                <div class="pi-m"><span>23:47</span><span class="pi-badge ${c.unread ? "" : "pi-off"}">${c.unread}</span></div></button>`).join("");
            k("dialogs").querySelectorAll("[data-c]").forEach((b) => {
                b.querySelector(".pi-t > span:last-child").textContent = C[b.dataset.c].last;
                b.onclick = () => openChat(b.dataset.c);
            });
            updateBackCount();
        }
        function openChat(id) {
            const c = C[id]; current = id; c.unread = 0;
            const p = PEOPLE[id];
            k("rava").style.backgroundImage = `url(${p.ava})`;
            k("rname").innerHTML = nameRow(p);
            updateHeaderStatus(id);
            host.replaceChildren(c.box);
            room.classList.add("pi-on"); list.classList.add("pi-away");
            renderReplies(); scroll();
            if (k("notif").dataset.for === id) hideNotif();
            c.waiters.splice(0).forEach((r) => r());
            renderDialogs();
            onChatChange.forEach((fn) => fn(id));
        }
        const onChatChange = new Set();
        root.querySelector(".pi-back").onclick = () => {
            current = null;
            room.classList.remove("pi-on");
            list.classList.remove("pi-away");
            renderReplies();
            renderDialogs();
            onChatChange.forEach((fn) => fn(null));
        };
        const scroll = () => { const c = current && C[current]; if (c) requestAnimationFrame(() => { c.box.scrollTop = c.box.scrollHeight; }); };
        function hideNotif() {
            clearTimeout(notifTimer);
            k("notif").classList.remove("pi-show");
            k("notif").dataset.for = "";
        }
        function notify(id, text, { sticky = false, cta = "Открыть", onTap = null } = {}) {
            const p = PEOPLE[id];
            const el = k("notif");
            k("nava").style.backgroundImage = `url(${p.ava})`;
            k("nname").innerHTML = nameRow(p);
            k("ntext").textContent = text;
            k("ncta").textContent = cta;
            el.dataset.for = id;
            el.onclick = () => {
                if (onTap) onTap();
                else openChat(id);
            };
            el.classList.add("pi-show");
            try { navigator.vibrate?.(20); } catch {}
            clearTimeout(notifTimer);
            if (!sticky) notifTimer = setTimeout(hideNotif, 4500);
        }
        const waitOpen = (id) => (current === id ? Promise.resolve() : new Promise((r) => C[id].waiters.push(r)));
        function push(id, node, preview, notifyIfAway = true, notifyOpts = {}) {
            const c = C[id]; c.box.append(node); c.last = preview; c.t = ++order;
            if (current !== id && notifyIfAway) {
                c.unread++;
                notify(id, preview, notifyOpts);
            }
            if (current === id) scroll();
            renderDialogs();
        }
        function textNode(cls, text, withTime = false) {
            const n = html(`<div class="pi-msg ${cls}"></div>`);
            n.textContent = text;
            if (withTime) {
                const t = document.createElement("span");
                t.className = "pi-msg-t";
                t.textContent = "23:47";
                n.append(t);
            }
            return n;
        }
        async function say(id, text, { typing = 750, sticky = false, cta = "Открыть", onTap = null } = {}) {
            if (!alive) return;
            typingWho.add(id);
            updateHeaderStatus(id);
            if (current === id) {
                const t = html(`<div class="pi-typing"><i></i><i></i><i></i></div>`); C[id].box.append(t); scroll();
                await wait(typing + Math.min(900, text.length * 10));
                t.remove();
            } else {
                await wait(Math.round(typing * 0.55));
            }
            typingWho.delete(id);
            updateHeaderStatus(id);
            push(id, textNode("pi-them", text, true), text, true, { sticky, cta, onTap });
        }
        const me = (id, text) => push(id, textNode("pi-me", text, true), "Вы: " + text, false);
        const sys = (id, text) => push(id, textNode("pi-sys", text), text, false);

        function setJump(chatId, cfg) {
            C[chatId].jump = cfg;
            if (current === chatId) renderReplies();
        }
        function clearJumps() {
            for (const c of Object.values(C)) c.jump = null;
            renderReplies();
        }
        function choose(id, options) {
            return new Promise((done) => {
                C[id].pending = {
                    options,
                    resolve: (i) => {
                        const opt = options[i];
                        const label = typeof opt === "string" ? opt : opt.label;
                        C[id].pending = null;
                        renderReplies();
                        if (typeof opt === "string" || opt.echo !== false) me(id, label);
                        done(i);
                    },
                };
                if (current === id) { renderReplies(); scroll(); }
            });
        }
        function renderReplies() {
            const box = k("replies"), c = current && C[current];
            box.replaceChildren();
            if (!c) return;
            if (c.pending) {
                c.pending.options.forEach((opt, i) => {
                    const o = typeof opt === "string" ? { label: opt } : opt;
                    const cls = o.danger ? "pi-btn-danger" : o.gold ? "pi-btn-gold" : "pi-btn-ghost";
                    const b = html(`<button class="pi-btn ${cls}" type="button">${o.icon ? icon(o.icon) : ""}<span></span></button>`);
                    b.querySelector("span").textContent = o.label;
                    b.onclick = () => c.pending.resolve(i);
                    box.append(b);
                });
                return;
            }
            if (c.jump) {
                const j = c.jump;
                const b = html(`<button class="pi-btn pi-btn-gold" type="button"><span></span>${icon("arrow")}</button>`);
                b.querySelector("span").textContent = j.label;
                b.onclick = () => j.onClick();
                box.append(b);
            }
        }

        // ---------- Виджеты ----------
        function shot(id) {
            let flipped = false, onFlip = null, flipBtn = null;
            const n = html(`<div class="pi-shotwrap">
                <div class="pi-shot"><div class="pi-shot-in">
                    <div class="pi-face">
                        <small>Сделка закрыта · золото</small>
                        <div class="pi-big">+184 000 ₽</div>
                        <div class="pi-ln"><span>Покупка XAU</span><span>+184 000 ₽</span></div>
                        <div class="pi-ln pi-meta"><span>Объём 2 лота</span><span>18:40</span></div>
                        <div class="pi-cut"></div>
                    </div>
                    <div class="pi-face pi-back-face">
                        <small>Что обрезали на скрине</small>
                        <div class="pi-ln"><span>Покупка XAU</span><span class="pi-p">+184 000 ₽</span></div>
                        <div class="pi-ln"><span>Вторая сделка в тот же день</span><span class="pi-n">−211 000 ₽</span></div>
                        <div class="pi-ln" style="margin-top:auto;padding-top:8px;border-top:1px solid var(--pi-line)"><span>Итог недели</span><span class="pi-n">−27 000 ₽</span></div>
                    </div>
                </div></div>
            </div>`);
            push(id, n, "Фото", false);
            const focusShot = () => {
                if (current !== id) openChat(id);
                requestAnimationFrame(() => {
                    n.scrollIntoView({ behavior: "smooth", block: "center" });
                    if (flipBtn) {
                        flipBtn.classList.remove("pi-pulse-once");
                        void flipBtn.offsetWidth;
                        flipBtn.classList.add("pi-pulse-once");
                    }
                });
            };
            return {
                focus: focusShot,
                enable() {
                    if (flipBtn) return;
                    flipBtn = html(`<button class="pi-btn pi-btn-gold pi-sm pi-flipbtn" type="button">${icon("rotate")} Перевернуть скрин</button>`);
                    flipBtn.onclick = () => {
                        flipped = !flipped;
                        n.querySelector(".pi-shot").classList.toggle("pi-flip", flipped);
                        flipBtn.className = "pi-btn pi-btn-ghost pi-sm pi-flipbtn";
                        flipBtn.innerHTML = `${icon("rotate")} ${flipped ? "Лицевая сторона" : "Перевернуть скрин"}`;
                        if (flipped && onFlip) { onFlip(); onFlip = null; }
                    };
                    n.append(flipBtn);
                    focusShot();
                },
                flipped: () => new Promise((r) => (flipped ? r() : (onFlip = r))),
            };
        }

        // 100% проигрыш в ставке Наташи: рынок делает короткий обманный тик в сторону игрока и резко разворачивается против него
        function guessWidget(id) {
            return new Promise((done) => {
                const n = html(`<div class="pi-widget">
                    <span class="pi-cap">Ставка Наташи · 15 000 ₽ · золото через минуту</span>
                    <div class="pi-guess">
                        <svg viewBox="0 0 256 92" preserveAspectRatio="none" aria-hidden="true">
                            <path class="pi-g-grid" d="M0 24 L256 24 M0 46 L256 46 M0 68 L256 68"/>
                            <path class="pi-g-now" d="M128 4 L128 88"/>
                            <path class="pi-g-base" d="M0 50 L32 45 L64 52 L96 41 L128 46"/>
                            <path class="pi-g-move"/>
                        </svg>
                        <span class="pi-guess-q">куда дальше?</span>
                    </div>
                    <div class="pi-two">
                        <button class="pi-btn pi-btn-ghost pi-sm" type="button" data-g="1">Вверх</button>
                        <button class="pi-btn pi-btn-ghost pi-sm" type="button" data-g="-1">Вниз</button>
                    </div>
                    <div class="pi-g-res"></div>
                </div>`);
                n.querySelectorAll("[data-g]").forEach((b) => b.onclick = () => {
                    n.querySelectorAll("[data-g]").forEach((x) => { x.disabled = true; });
                    b.classList.add("pi-picked"); b.disabled = false; b.style.pointerEvents = "none";
                    const pick = +b.dataset.g;
                    const real = -pick; // всегда против ставки игрока — гарантированный проигрыш у инфокоуча
                    // 2 коротких шага в сторону выбора (ложная надежда), затем резкий разворот в real
                    const steps = [
                        144, 46 - pick * 5,
                        160, 46 - pick * 3,
                        176, 46 - real * 7,
                        192, 46 - real * 14,
                        208, 46 - real * 22,
                        224, 46 - real * 26,
                        240, 46 - real * 31,
                        256, 46 - real * 34,
                    ];
                    let d = "M128 46";
                    for (let i = 0; i < steps.length; i += 2) d += ` L${steps[i]} ${steps[i + 1]}`;
                    const mv = n.querySelector(".pi-g-move");
                    mv.setAttribute("d", d);
                    mv.classList.add(real > 0 ? "pi-up" : "pi-down");
                    n.querySelector(".pi-guess").classList.add("pi-going");
                    requestAnimationFrame(() => requestAnimationFrame(() => mv.classList.add("pi-draw")));
                    later(() => {
                        b.classList.remove("pi-picked");
                        b.classList.add("pi-lost");
                        n.classList.add("pi-shake");
                        const r = n.querySelector(".pi-g-res");
                        const dirText = real > 0 ? "Золото пошло вверх" : "Золото пошло вниз";
                        r.innerHTML = `<div class="pi-sum"><span class="pi-cap">${dirText} · не угадал</span><b class="pi-n">−15 000 ₽</b></div>
                            <span class="pi-cap">Это угадайка: вверх или вниз, 50 на 50. Так выглядит обычный трейдинг</span>`;
                        r.classList.add("pi-on");
                        scroll();
                        done(false);
                    }, 1450);
                });
                push(id, n, "Ставка на золото", false);
            });
        }

        // Красивый интерактивный калькулятор арбитражной связки MOEX / Forex (не зависает ни при каких действиях)
        function legsWidget(id) {
            return new Promise((done) => {
                const n = html(`<div class="pi-widget pi-calc">
                    <div class="pi-calc-head">
                        <div class="pi-calc-title">
                            <b>Связка · Золото XAU</b>
                            <small>Открой обе площадки одновременно</small>
                        </div>
                        <span class="pi-pill" data-k="pill">Спред +100 ₽</span>
                    </div>

                    <div class="pi-venues">
                        <div class="pi-venue" data-venue="m">
                            <div class="pi-v-top"><span class="pi-v-tag">MOEX</span><span class="pi-v-hint">дешевле</span></div>
                            <div class="pi-v-px">10 000 ₽</div>
                            <button class="pi-btn pi-btn-ghost pi-sm" type="button" data-l="m">Купить MOEX</button>
                        </div>
                        <div class="pi-venue" data-venue="f">
                            <div class="pi-v-top"><span class="pi-v-tag">FOREX</span><span class="pi-v-hint">дороже</span></div>
                            <div class="pi-v-px">10 100 ₽</div>
                            <button class="pi-btn pi-btn-ghost pi-sm" type="button" data-l="f">Продать Forex</button>
                        </div>
                    </div>

                    <div class="pi-sim" data-k="after">
                        <div class="pi-sim-top">
                            <span class="pi-cap">Подвигай цену золота</span>
                            <b class="pi-sim-price" data-pnl="p">10 050 ₽</b>
                        </div>

                        <div class="pi-presets">
                            <button class="pi-preset" type="button" data-p="9750">Обвал 9 750</button>
                            <button class="pi-preset pi-on" type="button" data-p="10050">10 050</button>
                            <button class="pi-preset" type="button" data-p="10250">Рост 10 250</button>
                        </div>

                        <div class="pi-range-wrap">
                            <input class="pi-range" type="range" min="9700" max="10300" step="10" value="10050" aria-label="Цена золота">
                            <div class="pi-range-scale"><span>9 700 ₽</span><span>10 000 ₽</span><span>10 300 ₽</span></div>
                        </div>

                        <div class="pi-legs-pnl">
                            <div class="pi-leg-row">
                                <div class="pi-wl"><span>Нога MOEX (покупка)</span><b data-pnl="m">+50 ₽</b></div>
                                <div class="pi-leg-bar"><i data-bar="m"></i></div>
                            </div>
                            <div class="pi-leg-row">
                                <div class="pi-wl"><span>Нога Forex (продажа)</span><b data-pnl="f">+50 ₽</b></div>
                                <div class="pi-leg-bar"><i data-bar="f"></i></div>
                            </div>
                        </div>

                        <div class="pi-net-box" data-k="netbox">
                            <span>Итог связки</span>
                            <b>+100 ₽</b>
                        </div>

                        <button class="pi-btn pi-btn-gold pi-sm pi-calc-next" type="button" data-k="next">Понятно, дальше ${icon("arrow")}</button>
                    </div>
                </div>`);

                const got = new Set();
                const range = n.querySelector(".pi-range");
                const presets = [...n.querySelectorAll(".pi-preset")];
                const netBox = n.querySelector('[data-k="netbox"]');
                const nextBtn = n.querySelector('[data-k="next"]');
                let fired = false, touched = false, distinct = new Set(), autoTimer = 0;

                const finishCalc = () => {
                    if (fired) return;
                    fired = true;
                    clearTimeout(autoTimer);
                    onChatChange.delete(watchLeave);
                    nextBtn.classList.remove("pi-on");
                    done();
                };
                // Если игрок подвигал калькулятор и сам нажал «Назад», история всё равно не зависает
                const watchLeave = (nowChat) => { if (touched && nowChat !== id) finishCalc(); };
                onChatChange.add(watchLeave);

                const setBar = (el, val) => {
                    const pct = Math.min(50, (Math.abs(val) / 400) * 50);
                    el.style.left = val >= 0 ? "50%" : `${50 - pct}%`;
                    el.style.width = `${Math.max(2, pct)}%`;
                    el.style.background = val >= 0 ? "var(--pi-pos)" : "var(--pi-neg)";
                };
                const upd = (animatePop = false) => {
                    const p = +range.value, m = p - 10000, f = 10100 - p;
                    n.querySelector('[data-pnl="p"]').textContent = fmt(p) + " ₽";
                    const mm = n.querySelector('[data-pnl="m"]'), ff = n.querySelector('[data-pnl="f"]');
                    mm.textContent = signed(m) + " ₽"; mm.className = m >= 0 ? "pi-p" : "pi-n";
                    ff.textContent = signed(f) + " ₽"; ff.className = f >= 0 ? "pi-p" : "pi-n";
                    setBar(n.querySelector('[data-bar="m"]'), m);
                    setBar(n.querySelector('[data-bar="f"]'), f);
                    presets.forEach((b) => b.classList.toggle("pi-on", +b.dataset.p === p));
                    if (animatePop) {
                        netBox.classList.remove("pi-pop");
                        void netBox.offsetWidth;
                        netBox.classList.add("pi-pop");
                    }
                };
                const onPriceInteract = () => {
                    upd(true);
                    touched = true;
                    distinct.add(+range.value);
                    if (!fired) {
                        if (!nextBtn.classList.contains("pi-on")) { nextBtn.classList.add("pi-on"); scroll(); }
                        clearTimeout(autoTimer);
                        if (distinct.size >= 3) autoTimer = later(finishCalc, 2400);
                    }
                };

                n.querySelectorAll("[data-l]").forEach((b) => b.onclick = () => {
                    const leg = b.dataset.l;
                    got.add(leg);
                    b.classList.add("pi-done"); b.style.pointerEvents = "none";
                    b.innerHTML = icon("check") + (leg === "m" ? " Куплено" : " Продано");
                    n.querySelector(`.pi-venue[data-venue="${leg}"]`).classList.add(leg === "m" ? "pi-active" : "pi-active-sell");
                    if (got.size === 2) {
                        const pill = n.querySelector('[data-k="pill"]');
                        pill.textContent = "Связка открыта";
                        pill.classList.add("pi-live");
                        n.querySelector('[data-k="after"]').classList.add("pi-on");
                        upd(false);
                        scroll();
                    }
                });
                presets.forEach((b) => b.onclick = () => { range.value = b.dataset.p; onPriceInteract(); });
                range.oninput = onPriceInteract;
                nextBtn.onclick = finishCalc;
                push(id, n, "Связка MOEX + Forex", false);
            });
        }

        function runButton(id) {
            const n = html(`<div class="pi-widget">
                <span class="pi-cap">Станция «Биржа» · первая глава</span>
                <button class="pi-btn pi-btn-gold" type="button">${icon("play")} Начать забег</button>
            </div>`);
            n.querySelector("button").onclick = () => finish("run");
            push(id, n, "Начать забег", false);
        }

        // ---------- Сценарий переписки ----------
        async function chat() {
            beat("chat");
            seedNatasha();
            await waitOpen("natasha");

            const s = shot("natasha");
            await say("natasha", "Золото сейчас пойдёт вверх, я чувствую рынок. Давай со мной, пока не поздно", { typing: 750 });
            await guessWidget("natasha");

            await wait(700);
            await say("natasha", "Не переживай, я знаю все схемы. Хочешь больше — вход стоит 5 000 ₽, плюс подарком тебе 4% в связочку подкинем", { typing: 850 });

            // Выдерживаем паузу, чтобы игрок успел прочитать предложение Наташи, затем врывается Павел Инаков
            await wait(1200);
            await say("pavel", "Стоп, не плати. Переверни её скрин", {
                typing: 650,
                sticky: true,
                cta: "К скрину",
                onTap: () => s.focus(),
            });
            setJump("pavel", { label: "Вернуться и перевернуть скрин", onClick: () => s.focus() });
            await wait(250);
            s.enable();
            await s.flipped();
            clearJumps();
            hideNotif();
            beat("flip");

            // Пауза, чтобы игрок успел разглядеть −211 000 ₽ на обороте скрина
            await wait(1400);
            await say("natasha", "Это старый скрин, не смотри туда", { typing: 900 });

            await wait(1200);
            await say("pavel", "Перевернул? Заходи ко мне, покажу, чем мы отличаемся", {
                typing: 750,
                sticky: true,
                cta: "Открыть",
            });
            setJump("natasha", { label: "Перейти в чат с Павлом Инаковым", onClick: () => openChat("pavel") });
            await waitOpen("pavel");
            clearJumps();
            hideNotif();

            await say("pavel", "Она показала одну сделку и обрезала вторую. И предлагает угадывать, вверх или вниз. Это трейдинг, 50 на 50", { typing: 800 });
            await say("pavel", "Мы делаем другое. Одно и то же золото на двух площадках стоит по-разному. Открой связку сам", { typing: 750 });
            await legsWidget("pavel");
            beat("legs");

            await wait(450);
            await say("pavel", "Куда бы ни пошла цена — итог +100 ₽. Это арбитраж: заработок на разнице цен, а не на угадывании", { typing: 800 });

            await wait(1300);
            await say("natasha", "Ну что, переводишь 5 000 ₽? Подарочные 4% в связочку сгорят через 10 минут", {
                typing: 750,
                sticky: true,
                cta: "Открыть",
            });
            if (current !== "natasha") {
                setJump("pavel", { label: "Ответить Наташе Инфокоуч", onClick: () => openChat("natasha") });
            }
            await waitOpen("natasha");
            clearJumps();
            hideNotif();

            await wait(250);
            await choose("natasha", [{ label: "Заблокировать Наташу", danger: true, icon: "ban", echo: false }]);
            blocked.add("natasha");
            updateHeaderStatus("natasha");
            renderDialogs();
            sys("natasha", "Вы заблокировали Наташу Инфокоуч");
            beat("block");

            await wait(950);
            await say("gorilla", "Красава. Хватит читать — встречаемся на станции «Биржа», покажу, как это работает на бегу", {
                typing: 750,
                sticky: true,
                cta: "Открыть",
            });
            setJump("natasha", { label: "Перейти в чат с Гориллой", onClick: () => openChat("gorilla") });
            await waitOpen("gorilla");
            clearJumps();
            hideNotif();

            await wait(300);
            runButton("gorilla");
        }

        function finish(how) {
            if (!alive) return;
            alive = false;
            timers.forEach(clearTimeout); clearTimeout(notifTimer);
            dust.stop();
            video.pause();
            beat(how);
            root.classList.add("pi-leaving");
            setTimeout(() => { root.remove(); resolve(how); }, 420);
        }
    });
}

function startDust(canvas) {
    if (!canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return { stop() {} };
    const ctx = canvas.getContext("2d");
    if (!ctx) return { stop() {} };
    let raf = 0, running = true;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const resize = () => {
        canvas.width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
        canvas.height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const motes = Array.from({ length: 28 }, (_, i) => ({
        x: Math.random(), y: Math.random(),
        r: 1 + (i % 3) * 0.8,
        vy: 0.012 + Math.random() * 0.022,
        vx: (Math.random() - 0.5) * 0.006,
        a: 0.14 + Math.random() * 0.3,
        gold: i % 3 !== 0,
        ph: Math.random() * Math.PI * 2,
    }));
    let last = performance.now();
    const tick = (now) => {
        if (!running) return;
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        ctx.clearRect(0, 0, w, h);
        for (const m of motes) {
            m.y -= m.vy * dt; m.x += m.vx * dt; m.ph += dt * 1.6;
            if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
            if (m.x < -0.05) m.x = 1.05;
            if (m.x > 1.05) m.x = -0.05;
            const alpha = m.a * (0.65 + 0.35 * Math.sin(m.ph));
            ctx.fillStyle = m.gold ? `rgba(227,180,86,${alpha.toFixed(3)})` : `rgba(238,240,245,${(alpha * 0.6).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
            ctx.fill();
        }
        raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return { stop() { running = false; cancelAnimationFrame(raf); } };
}

function dateLabel() {
    try { return new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" }).format(new Date()); }
    catch { return ""; }
}
