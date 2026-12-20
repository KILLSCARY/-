// Интро при первом запуске игры: сразу после 100% загрузки (#boot) открывается экран блокировки телефона → переписка.
// Наташа Инфокоуч (SCAM) зовёт угадывать направление (100% проигрыш) и показывает обрезанный скрин,
// Павел Инаков скидывает реальный чек +57 000 ₽ чистыми и объясняет связку на пальцах.
// В списке также фоновые каналы экосистемы «НЕ СУЩИЙ» (не кликабельны, просто висят в списке чатов).
// Итог промиса: "run" — игрок нажал «Начать забег», "skip" — пропустил.

import { tg } from "./tg.js";

const SKYLINE = "img/intro/skyline.jpg";
const PAVEL_PROOF = "img/intro/pavel_gold_57k.jpg";

const PEOPLE = {
    natasha: { name: "Наташа Инфокоуч", ava: "img/heroes/mizulina.webp", status: "Telegram: много жалоб на мошенничество", scam: true, folder: "birzha" },
    pavel: { name: "Павел Инаков", ava: "img/heroes/pavel.jpg", status: "команда арбитража", folder: "birzha" },
    gorilla: { name: "Горилла", ava: "img/heroes/gorilla.jpg", status: "команда арбитража", folder: "birzha" },
    ch_crypto: {
        name: "НЕ СУЩИЙ CRYPTO",
        ava: "img/intro/ch_crypto.png",
        status: "канал, 48,2 тыс. подписчиков",
        channel: true,
        logo: true,
        folder: "birzha",
        badgeTone: "muted",
        initUnread: 3,
        initTime: "22:57",
        initPreview: "Хотите на курсе расскажем, как проводить сделки в арбитраже с телефона? Например оставляете комп…",
        posts: [],
    },
    ch_store: {
        name: "НЕ СУЩИЙ STORE",
        ava: "img/intro/ch_store.png",
        status: "канал, 31,5 тыс. подписчиков",
        channel: true,
        logo: true,
        folder: "all",
        badgeTone: "blue",
        initUnread: 20,
        initTime: "21:40",
        initPreview: "Админ, привет. Можно анонимно. Ситуация такая: позвала меня одна девка к себе домой чай…",
        posts: [],
    },
    ch_svet: {
        name: "НЕ СУЩИЙ СВЕТ",
        ava: "img/intro/ch_svet.png",
        status: "канал, 142 тыс. подписчиков",
        channel: true,
        logo: true,
        folder: "all",
        badgeTone: "muted",
        initUnread: 0,
        initTime: "16:43",
        initPreview: "Держите очень полезный гайд, как не сойтись с бывшей. Метод рабочий, проверял на себе.",
        posts: [],
    },
    ch_lvlup: {
        name: "НЕ СУЩИЙ СВЕТ: LVL UP",
        ava: "img/intro/ch_lvlup.png",
        status: "канал, 64,9 тыс. подписчиков",
        channel: true,
        logo: true,
        folder: "all",
        badgeTone: "blue",
        initUnread: 6,
        initTime: "0:24",
        initPreview: "Разобрали 3 ошибки новичков на старте — почему 90% сливают в первую неделю",
        posts: [],
    },
};

const ICONS = {
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    checks: '<path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    chevUp: '<path d="m18 15-6-6-6 6"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    megaphone: '<path d="m3 11 18-5v12L3 14v-3Z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    chats: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
};
const icon = (n, cls = "") => `<svg class="pi-i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;
const html = (s) => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild; };
const fmt = (n) => (n < 0 ? "−" : "") + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
const signed = (n) => (n > 0 ? "+" : "") + fmt(n);
const scam = (p) => (p.scam ? `<span class="pi-scam">SCAM</span>` : "");
const chMark = (p) => (p.channel ? `<span class="pi-ch-ic">${icon("megaphone", "pi-xs")}</span>` : "");
const nameRow = (p) => `<span class="pi-name">${chMark(p)}<span class="pi-name-txt">${p.name}</span>${scam(p)}</span>`;
const statusBar = (clock = "23:47") => `<div class="pi-status">
    <span data-clock>${clock}</span>
    <div class="pi-status-r">
        <span class="pi-sig" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span>5G</span>
        <span class="pi-bat" aria-hidden="true"><i></i></span>
    </div>
</div>`;

function tweenNumber(from, to, duration, onTick) {
    const t0 = performance.now();
    let raf = 0;
    const step = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        onTick(from + (to - from) * eased, p >= 1);
        if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
}

export function showIntro({ onBeat } = {}) {
    return new Promise((resolve) => {
        let alive = true;
        const timers = [];
        const later = (fn, ms) => { const id = setTimeout(() => alive && fn(), ms); timers.push(id); return id; };
        const wait = (ms) => new Promise((r) => later(r, ms));
        const beat = (name) => { try { onBeat?.(name); } catch {} };

        let clockMin = 47;
        const nowTime = () => `23:${String(clockMin).padStart(2, "0")}`;
        const bumpTime = () => {
            if (clockMin < 52) clockMin++;
            root.querySelectorAll("[data-clock]").forEach((el) => { el.textContent = nowTime(); });
        };

        const root = html(`<div id="pmb-intro" role="dialog" aria-modal="true" aria-label="Интро">
            <section class="pi-scene pi-lock" data-s="lock">
                <div class="pi-lock-bg" style="background-image:url(${SKYLINE})"></div>
                <div class="pi-lock-vignette"></div>
                <div class="pi-col">
                    ${statusBar("23:47")}
                    <div class="pi-padlock" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                            <path class="pi-shackle" data-k="shackle" d="M7 11V7a5 5 0 0 1 10 0v4"/>
                            <rect x="4" y="11" width="16" height="10" rx="2.5"/>
                        </svg>
                    </div>
                    <div class="pi-time"><span>${dateLabel()}</span><b>23:47</b></div>
                    <div class="pi-notes" data-k="notes"></div>
                    <div class="pi-lock-foot" data-k="swipe">
                        <button class="pi-swipe" type="button" data-k="swipebtn">
                            <span class="pi-swipe-chev">${icon("chevUp", "pi-lg")}</span>
                            <span>Открыть сообщения</span>
                            <i></i>
                        </button>
                        <button class="pi-lock-skip pi-skip" type="button">Пропустить интро</button>
                    </div>
                </div>
            </section>

            <section class="pi-scene pi-chat" data-s="chat">
                <div class="pi-chat-backdrop" style="background-image:url(${SKYLINE})"></div>
                <div class="pi-col">
                    <div class="pi-view pi-list">
                        <div class="pi-list-chrome">
                            ${statusBar("23:47")}
                            <div class="pi-list-head">
                                <button class="pi-list-sub pi-skip" type="button">Пропустить</button>
                                <b>Чаты</b>
                                <span class="pi-list-cnt" data-k="listcnt"></span>
                            </div>
                            <div class="pi-folders" data-k="folders">
                                <button class="pi-folder pi-on" type="button" data-tab="all">Все чаты <span class="pi-folder-n" data-k="allcnt"></span></button>
                                <button class="pi-folder" type="button" data-tab="birzha">Биржа</button>
                                <span class="pi-folder-bar" data-k="fbar" aria-hidden="true"></span>
                            </div>
                        </div>
                        <div class="pi-dialogs" data-k="dialogs"></div>
                    </div>

                    <div class="pi-view pi-room">
                        <div class="pi-room-top">
                            ${statusBar("23:47")}
                            <div class="pi-head">
                                <button class="pi-back" type="button" aria-label="Назад">${icon("back", "pi-lg")}<span class="pi-back-cnt" data-k="backcnt"></span></button>
                                <div class="pi-ava" data-k="rava"></div>
                                <div class="pi-t"><span data-k="rname"></span><small data-k="rstatus"></small></div>
                            </div>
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
        const lockSec = root.querySelector('[data-s="lock"]');
        const chatSec = root.querySelector('[data-s="chat"]');
        chatSec.inert = true;

        // Сразу после #boot открываем экран блокировки телефона; «Пропустить» работает и на локскрине, и в списке чатов
        root.querySelectorAll(".pi-skip").forEach((b) => { b.onclick = (e) => { e.stopPropagation(); finish("skip"); }; });
        const prevBack = tg._onBack || null;
        tg.backButton(() => {
            if (current) root.querySelector(".pi-back")?.click();
            else finish("skip");
        });

        // ---------- 2. Инициализация чатов и каналов ----------
        const C = {};
        let order = 10, current = null, notifTimer = 0, activeFolder = "all", listEntered = false;
        const blocked = new Set();
        const typingWho = new Set();
        const seenRows = new Set();

        for (const [id, p] of Object.entries(PEOPLE)) {
            const box = document.createElement("div");
            box.className = "pi-msgs";
            C[id] = {
                id,
                box,
                channel: !!p.channel,
                unread: p.initUnread || 0,
                last: p.initPreview || "",
                lastTime: p.initTime || "23:47",
                lastMine: false,
                t: 0,
                pending: null,
                jump: null,
                waiters: [],
            };
        }
        // Начальный порядок каналов (всегда ниже активных сюжетных сообщений)
        C.ch_crypto.t = 4;
        C.ch_store.t = 3;
        C.ch_svet.t = 2;
        C.ch_lvlup.t = 1;

        const list = root.querySelector(".pi-list"), room = root.querySelector(".pi-room"), host = root.querySelector(".pi-host");

        room.inert = true;

        function updateFolderBar() {
            const activeBtn = k("folders").querySelector(`[data-tab="${activeFolder}"]`);
            if (!activeBtn) return;
            const bar = k("fbar");
            bar.style.width = `${activeBtn.offsetWidth}px`;
            bar.style.transform = `translateX(${activeBtn.offsetLeft - 16}px)`;
        }
        k("folders").querySelectorAll("[data-tab]").forEach((btn) => {
            btn.onclick = () => {
                activeFolder = btn.dataset.tab;
                k("folders").querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("pi-on", b === btn));
                updateFolderBar();
                renderDialogs({ stagger: true });
            };
        });

        function seedNatasha() {
            if (C.natasha.t > 0) return;
            C.natasha.box.append(textNode("pi-sys", "Сегодня"));
            push("natasha", textNode("pi-them", "Привет, видела, ты заинтересовался биржей", true), "Привет, видела, ты заинтересовался биржей", false);
            push("natasha", textNode("pi-them", "У меня ученики делают +40% в неделю на золоте", true), "У меня ученики делают +40% в неделю на золоте", false);
            C.natasha.unread = 2;
            renderDialogs();
        }

        // ---------- Экран блокировки + живой свайп вверх ----------
        function lockScreen() {
            beat("lock");
            seedNatasha();
            chatSec.classList.add("pi-under");

            const p = PEOPLE.natasha;
            const note = (text, delay) => later(() => {
                const slot = html(`<div class="pi-note-slot"><div><button type="button" class="pi-note">
                    <div class="pi-ava" style="background-image:url(${p.ava})"></div>
                    <div class="pi-t"><div class="pi-note-h">${nameRow(p)}<small>сейчас</small></div><span>${text}</span></div>
                </button></div></div>`);
                slot.querySelector("button").onclick = () => unlock(true);
                k("notes").prepend(slot);
                requestAnimationFrame(() => requestAnimationFrame(() => slot.classList.add("pi-in")));
            }, delay);
            note("Привет, видела, ты заинтересовался биржей", 280);
            note("У меня ученики делают +40% в неделю на золоте", 820);
            later(() => k("swipe").classList.add("pi-ready"), 1080);

            let y0 = null, dragging = false, opened = false;
            const shackle = k("shackle");
            const unlock = (fromNote = false) => {
                if (opened || !alive) return;
                opened = true;
                lockSec.classList.remove("pi-dragging");
                lockSec.classList.add("pi-unlocking");
                shackle.style.transform = "";
                try { navigator.vibrate?.(18); } catch {}
                later(() => {
                    lockSec.style.transform = "";
                    chatSec.style.transform = "";
                    lockSec.classList.add("pi-unlocked");
                    chatSec.classList.remove("pi-under");
                    lockSec.inert = true;
                    chatSec.inert = false;
                    chatSec.classList.add("pi-on");
                    listEntered = true;
                    renderDialogs({ stagger: true });
                    requestAnimationFrame(updateFolderBar);
                    later(() => lockSec.classList.remove("pi-on"), 500);
                    chat();
                    if (fromNote === true) openChat("natasha");
                    else k("dialogs").querySelector('[data-c="natasha"]')?.focus({ preventScroll: true });
                }, 170);
            };

            const col = lockSec.querySelector(".pi-col");
            col.addEventListener("pointerdown", (e) => {
                if (opened || e.target.closest(".pi-skip")) return;
                y0 = e.clientY; dragging = true;
                if (!e.target.closest("button")) {
                    try { col.setPointerCapture(e.pointerId); } catch {}
                }
                lockSec.classList.add("pi-dragging");
            });
            col.addEventListener("pointermove", (e) => {
                if (!dragging || opened || y0 === null) return;
                const dy = Math.max(0, y0 - e.clientY);
                if (dy > 4) {
                    const pNorm = Math.min(1, dy / 220);
                    lockSec.style.transform = `translateY(${-dy}px)`;
                    chatSec.style.transform = `scale(${(0.93 + 0.07 * pNorm).toFixed(3)})`;
                    shackle.style.transform = `translateY(${(-3 * pNorm).toFixed(1)}px) rotate(${(22 * pNorm).toFixed(1)}deg)`;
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
                    shackle.style.transform = "";
                }
            };
            col.addEventListener("pointerup", endDrag);
            col.addEventListener("pointercancel", endDrag);
            k("swipebtn").onclick = unlock;
        }

        // ---------- 3. Переписка ----------
        function storyUnread(exclude) {
            return Object.values(C).reduce((sum, c) => sum + (c.channel || c.id === exclude ? 0 : c.unread), 0);
        }
        function updateBackCount() {
            const n = storyUnread(current);
            k("backcnt").textContent = n > 0 ? String(n) : "";
            const all = storyUnread(null);
            k("allcnt").textContent = all > 0 ? String(all) : "";
            k("listcnt").textContent = all > 0 ? `${all} нов.` : "";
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
            k("rava").classList.toggle("pi-ava-logo", !!p.logo);
        }
        function renderDialogs({ stagger = false } = {}) {
            const items = Object.values(C)
                .filter((c) => c.t > 0 && (activeFolder === "all" || PEOPLE[c.id].folder === "birzha"))
                .sort((a, b) => b.t - a.t);
            const rows = items.map((c, idx) => {
                const p = PEOPLE[c.id];
                const isNew = listEntered && !seenRows.has(c.id);
                seenRows.add(c.id);
                const animCls = stagger ? "pi-stagger" : isNew ? "pi-popin" : "";
                const delayStyle = stagger ? ` style="--d:${idx * 42}ms"` : "";
                const badgeCls = !c.unread
                    ? "pi-off"
                    : p.badgeTone === "muted"
                        ? "pi-muted-b"
                        : p.badgeTone === "blue"
                            ? "pi-blue-b"
                            : "";
                const tag = p.channel ? "div" : "button";
                const extraAttr = p.channel ? ' aria-disabled="true"' : ' type="button"';
                return `<${tag} class="pi-dlg ${p.channel ? "pi-dlg-static" : ""} ${c.unread && !p.channel ? "pi-unread" : ""} ${animCls}"${delayStyle}${extraAttr} data-c="${c.id}">
                    <div class="pi-ava ${p.logo ? "pi-ava-logo" : ""} ${blocked.has(c.id) ? "pi-blocked" : ""}" style="background-image:url(${p.ava})"></div>
                    <div class="pi-t">${nameRow(p)}<span class="pi-dlg-preview"></span></div>
                    <div class="pi-m">
                        <span class="pi-dlg-time">${c.lastMine ? icon("checks") : ""}${c.lastTime}</span>
                        <span class="pi-badge ${badgeCls}">${c.unread}</span>
                    </div>
                </${tag}>`;
            }).join("");
            k("dialogs").innerHTML = rows;
            k("dialogs").querySelectorAll("[data-c]").forEach((el) => {
                const c = C[el.dataset.c];
                el.querySelector(".pi-dlg-preview").textContent = c.last;
                if (!c.channel) el.onclick = () => openChat(el.dataset.c);
            });
            updateBackCount();
        }
        function openChat(id) {
            const c = C[id];
            if (!c || c.channel) return;
            current = id; c.unread = 0;
            const p = PEOPLE[id];
            k("rava").style.backgroundImage = `url(${p.ava})`;
            k("rname").innerHTML = nameRow(p);
            updateHeaderStatus(id);
            host.replaceChildren(c.box);
            list.inert = true; room.inert = false;
            room.classList.add("pi-on"); list.classList.add("pi-away");
            room.querySelector(".pi-back").focus({ preventScroll: true });
            renderReplies(); scroll();
            if (k("notif").dataset.for === id) hideNotif();
            c.waiters.splice(0).forEach((r) => r());
            renderDialogs();
            onChatChange.forEach((fn) => fn(id));
        }
        const onChatChange = new Set();
        root.querySelector(".pi-back").onclick = () => {
            const lastChat = current;
            current = null;
            room.inert = true; list.inert = false;
            hideNotif();
            room.classList.remove("pi-on");
            list.classList.remove("pi-away");
            renderReplies();
            renderDialogs();
            requestAnimationFrame(updateFolderBar);
            k("dialogs").querySelector(`[data-c="${lastChat}"]`)?.focus({ preventScroll: true });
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
        function push(id, node, preview, notifyIfAway = true, notifyOpts = {}, mine = false) {
            const c = C[id];
            c.box.append(node);
            c.last = preview;
            c.lastTime = nowTime();
            c.lastMine = mine;
            c.t = ++order;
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
                t.textContent = nowTime();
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
            push(id, textNode("pi-them", text, true), text, true, { sticky, cta, onTap }, false);
        }
        const me = (id, text) => push(id, textNode("pi-me", text, true), "Вы: " + text, false, {}, true);
        const sys = (id, text) => push(id, textNode("pi-sys", text), text, false, {}, false);

        async function photoSay(id, src, headline, caption, { typing = 750 } = {}) {
            if (!alive) return;
            typingWho.add(id);
            updateHeaderStatus(id);
            if (current === id) {
                const t = html(`<div class="pi-typing"><i></i><i></i><i></i></div>`); C[id].box.append(t); scroll();
                await wait(typing);
                t.remove();
            } else {
                await wait(Math.round(typing * 0.55));
            }
            typingWho.delete(id);
            updateHeaderStatus(id);
            const n = html(`<div class="pi-msg pi-them pi-photo-msg">
                <div class="pi-photo-frame"><img src="${src}" alt=""></div>
                <div class="pi-photo-cap">
                    <strong class="pi-photo-lead"></strong>
                    <p></p>
                    <span class="pi-msg-t">${nowTime()}</span>
                </div>
            </div>`);
            n.querySelector(".pi-photo-lead").textContent = headline;
            n.querySelector(".pi-photo-cap p").textContent = caption;
            push(id, n, headline, true, {}, false);
        }

        function setJump(chatId, cfg) {
            C[chatId].jump = cfg;
            if (current === chatId) renderReplies();
        }
        function clearJumps() {
            for (const c of Object.values(C)) c.jump = null;
            renderReplies();
        }
        function choose(id, options, { keepPosition = false } = {}) {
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
                if (current === id) {
                    renderReplies();
                    if (!keepPosition) scroll();
                }
            });
        }
        function renderReplies() {
            const box = k("replies"), c = current && C[current];
            box.replaceChildren();
            if (!c) return;
            if (c.channel) {
                box.append(html(`<div class="pi-ch-foot">Уведомления выключены</div>`));
                return;
            }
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
                return;
            }
            if (blocked.has(c.id)) box.append(html('<div class="pi-ch-foot">Контакт заблокирован</div>'));
        }

        // ---------- Виджеты ----------
        function shot(id) {
            let flipped = false, onFlip = null, flipBtn = null;
            const n = html(`<div class="pi-shotwrap">
                <div class="pi-shot"><div class="pi-shot-in">
                    <div class="pi-face">
                        <small>Сделка закрыта, золото XAU</small>
                        <div class="pi-big">+184 000 ₽</div>
                        <div class="pi-ln"><span>Покупка XAU</span><span>+184 000 ₽</span></div>
                        <div class="pi-ln pi-meta"><span>Объём 2 лота</span><span>18:40</span></div>
                        <div class="pi-cut"></div>
                    </div>
                    <div class="pi-face pi-back-face">
                        <small>Что обрезали на скрине</small>
                        <div class="pi-ln"><span>Покупка XAU</span><span class="pi-p">+184 000 ₽</span></div>
                        <div class="pi-ln"><span>Вторая сделка</span><span class="pi-n">−211 000 ₽</span></div>
                        <div class="pi-ln pi-ln-total"><span>Итог дня</span><span class="pi-n">−27 000 ₽</span></div>
                    </div>
                </div></div>
            </div>`);
            const shotEl = n.querySelector(".pi-shot");
            push(id, n, "Фото", false);
            const focusShot = () => {
                if (current !== id) openChat(id);
                requestAnimationFrame(() => {
                    C[id].box.scrollTo({ top: Math.max(0, n.offsetTop - 48), behavior: "smooth" });
                    if (!flipped) {
                        shotEl.classList.remove("pi-peek");
                        void shotEl.offsetWidth;
                        shotEl.classList.add("pi-peek");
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
                        shotEl.classList.remove("pi-peek");
                        shotEl.classList.toggle("pi-flip", flipped);
                        flipBtn.className = "pi-flip-subtle pi-flipbtn";
                        flipBtn.innerHTML = `${icon("rotate")} ${flipped ? "Лицевая сторона" : "Перевернуть скрин"}`;
                        if (flipped && onFlip) { onFlip(); onFlip = null; }
                    };
                    n.append(flipBtn);
                    focusShot();
                },
                flipped: () => new Promise((r) => (flipped ? r() : (onFlip = r))),
            };
        }

        // 100% проигрыш в ставке Наташи с живым отслеживанием точки цены по графику
        function guessWidget(id) {
            return new Promise((done) => {
                const n = html(`<div class="pi-widget">
                    <div class="pi-w-head"><b>Ставка на золото</b><span>15 000 ₽</span></div>
                    <div class="pi-guess">
                        <svg viewBox="0 0 256 88" preserveAspectRatio="none" aria-hidden="true">
                            <path class="pi-g-grid" d="M0 22 L256 22 M0 44 L256 44 M0 66 L256 66"/>
                            <path class="pi-g-now" d="M128 4 L128 84"/>
                            <path class="pi-g-base" d="M0 48 L32 43 L64 50 L96 39 L128 44"/>
                            <path class="pi-g-move"/>
                            <circle class="pi-g-dot" cx="128" cy="44" r="3.5"/>
                        </svg>
                        <span class="pi-guess-q">куда через минуту?</span>
                    </div>
                    <div class="pi-two">
                        <button class="pi-btn pi-btn-ghost pi-sm" type="button" data-g="1">Вверх</button>
                        <button class="pi-btn pi-btn-ghost pi-sm" type="button" data-g="-1">Вниз</button>
                    </div>
                    <div class="pi-g-res-wrap"><div class="pi-g-res"></div></div>
                </div>`);
                n.querySelectorAll("[data-g]").forEach((b) => b.onclick = () => {
                    n.querySelectorAll("[data-g]").forEach((x) => { x.disabled = true; });
                    b.classList.add("pi-picked");
                    const pick = +b.dataset.g;
                    const real = -pick; // всегда против ставки игрока — гарантированный проигрыш у инфокоуча
                    const pts = [
                        [128, 44],
                        [144, 44 - pick * 5],
                        [160, 44 - pick * 3],
                        [176, 44 - real * 7],
                        [192, 44 - real * 14],
                        [208, 44 - real * 21],
                        [224, 44 - real * 25],
                        [240, 44 - real * 29],
                        [256, 44 - real * 32],
                    ];
                    const mv = n.querySelector(".pi-g-move");
                    const dot = n.querySelector(".pi-g-dot");
                    mv.classList.add(real > 0 ? "pi-up" : "pi-down");
                    dot.setAttribute("fill", real > 0 ? "#4cc38a" : "#f06569");
                    dot.classList.add("pi-on");
                    n.querySelector(".pi-guess").classList.add("pi-going");

                    const t0 = performance.now();
                    const dur = 1150;
                    const drawStep = (now) => {
                        if (!alive) return;
                        const p = Math.min(1, (now - t0) / dur);
                        const eased = p < 0.25 ? p * 0.9 : 0.225 + (1 - Math.pow(1 - (p - 0.25) / 0.75, 2.2)) * 0.775;
                        const segF = eased * (pts.length - 1);
                        const idx = Math.min(pts.length - 2, Math.floor(segF));
                        const frac = segF - idx;
                        let d = `M${pts[0][0]} ${pts[0][1]}`;
                        for (let i = 1; i <= idx; i++) d += ` L${pts[i][0]} ${pts[i][1]}`;
                        const cx = pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * frac;
                        const cy = pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * frac;
                        d += ` L${cx.toFixed(1)} ${cy.toFixed(1)}`;
                        mv.setAttribute("d", d);
                        dot.setAttribute("cx", cx.toFixed(1));
                        dot.setAttribute("cy", cy.toFixed(1));
                        if (p < 1) {
                            requestAnimationFrame(drawStep);
                        } else {
                            b.classList.remove("pi-picked");
                            b.classList.add("pi-lost");
                            const wrap = n.querySelector(".pi-g-res-wrap");
                            const r = n.querySelector(".pi-g-res");
                            const dirText = real > 0 ? "Золото пошло вверх" : "Золото пошло вниз";
                            r.innerHTML = `<div class="pi-sum">
                                <div class="pi-sum-l"><strong>${dirText}</strong><small>Не угадал — игра в угадайку</small></div>
                                <b class="pi-n" data-k="loss">0 ₽</b>
                            </div>
                            <span class="pi-cap">Это трейдинг 50 на 50, а не арбитраж</span>`;
                            wrap.classList.add("pi-on");
                            const lossEl = r.querySelector('[data-k="loss"]');
                            tweenNumber(0, -1200, 340, (v) => { lossEl.textContent = fmt(v) + " ₽"; });
                            scroll();
                            done();
                        }
                    };
                    requestAnimationFrame(drawStep);
                });
                push(id, n, "Ставка на золото", false);
            });
        }

        // Интерактивный пример арбитража на пальцах (понятно полному новичку, без принудительного застревания)
        function legsWidget(id) {
            return new Promise((done) => {
                const n = html(`<div class="pi-widget pi-calc">
                    <div class="pi-calc-head">
                        <div class="pi-calc-title">
                            <b>Два ценника на золото</b>
                            <small>Открой две позиции по 1 г</small>
                        </div>
                        <span class="pi-pill" data-k="pill">1 г</span>
                    </div>

                    <div class="pi-venues">
                        <div class="pi-venue" data-venue="m">
                            <div class="pi-v-top"><span class="pi-v-tag">Москва</span><span class="pi-v-hint">дешевле</span></div>
                            <div class="pi-v-px">8 000 ₽</div>
                            <button class="pi-btn pi-btn-ghost pi-sm" type="button" data-l="m">Купить</button>
                        </div>
                        <div class="pi-venue" data-venue="f">
                            <div class="pi-v-top"><span class="pi-v-tag">Мир</span><span class="pi-v-hint">дороже</span></div>
                            <div class="pi-v-px">8 320 ₽</div>
                            <button class="pi-btn pi-btn-ghost pi-sm" type="button" data-l="f">Продать</button>
                        </div>
                    </div>

                    <div class="pi-sim-slot" data-k="after"><div class="pi-sim"><div class="pi-sim-inner">
                        <div class="pi-sim-top">
                            <span class="pi-cap">Обе позиции закрыты по</span>
                            <b class="pi-sim-price" data-pnl="p">7 400 ₽</b>
                        </div>

                        <div class="pi-presets">
                            <button class="pi-preset pi-on" type="button" data-p="7400">7 400</button>
                            <button class="pi-preset" type="button" data-p="8160">8 160</button>
                            <button class="pi-preset" type="button" data-p="8800">8 800</button>
                        </div>

                        <div class="pi-range-wrap">
                            <input class="pi-range" type="range" min="7400" max="8800" step="20" value="7400" aria-label="Цена золота">
                            <div class="pi-range-scale"><span>7 400 ₽</span><span>8 100 ₽</span><span>8 800 ₽</span></div>
                        </div>

                        <div class="pi-legs-pnl">
                            <div class="pi-leg-row">
                                <div class="pi-wl"><span>Москва (купил)</span><b data-pnl="m">−600 ₽</b></div>
                                <div class="pi-leg-bar"><i data-bar="m"></i></div>
                            </div>
                            <div class="pi-leg-row">
                                <div class="pi-wl"><span>Мир (продал)</span><b data-pnl="f">+920 ₽</b></div>
                                <div class="pi-leg-bar"><i data-bar="f"></i></div>
                            </div>
                        </div>

                        <div class="pi-net-box" data-k="netbox">
                            <span>Итого до расходов</span>
                            <b>+320 ₽ с грамма</b>
                        </div>

                        <button class="pi-btn pi-btn-gold pi-sm pi-calc-next pi-on" type="button" data-k="next">Понятно, дальше ${icon("arrow")}</button>
                    </div></div></div>
                </div>`);

                const got = new Set();
                const range = n.querySelector(".pi-range");
                const presets = [...n.querySelectorAll(".pi-preset")];
                const nextBtn = n.querySelector('[data-k="next"]');
                let fired = false, touched = false;
                let curPrice = 7400, stopTween = null;

                const finishCalc = () => {
                    if (fired) return;
                    fired = true;
                    stopTween?.();
                    onChatChange.delete(watchLeave);
                    nextBtn.classList.remove("pi-on");
                    done();
                };
                const watchLeave = (nowChat) => { if (touched && nowChat !== id) finishCalc(); };
                onChatChange.add(watchLeave);

                const setBar = (el, val) => {
                    const pct = Math.min(50, (Math.abs(val) / 1000) * 50);
                    el.style.left = val >= 0 ? "50%" : `${50 - pct}%`;
                    el.style.width = `${Math.max(2, pct)}%`;
                    el.style.background = val >= 0 ? "var(--pi-pos)" : "#f06569";
                };
                const renderPrice = (p) => {
                    curPrice = p;
                    const m = p - 8000, f = 8320 - p;
                    n.querySelector('[data-pnl="p"]').textContent = fmt(p) + " ₽";
                    const mm = n.querySelector('[data-pnl="m"]'), ff = n.querySelector('[data-pnl="f"]');
                    mm.textContent = signed(m) + " ₽"; mm.className = m >= 0 ? "pi-p" : "pi-n";
                    ff.textContent = signed(f) + " ₽"; ff.className = f >= 0 ? "pi-p" : "pi-n";
                    setBar(n.querySelector('[data-bar="m"]'), m);
                    setBar(n.querySelector('[data-bar="f"]'), f);
                };
                const markInteracted = (targetP) => {
                    presets.forEach((b) => b.classList.toggle("pi-on", +b.dataset.p === targetP));
                    touched = true;
                };

                n.querySelectorAll("[data-l]").forEach((b) => b.onclick = () => {
                    const leg = b.dataset.l;
                    got.add(leg);
                    b.classList.add("pi-done"); b.disabled = true;
                    b.innerHTML = icon("check") + (leg === "m" ? " Куплено" : " Продано");
                    n.querySelector(`.pi-venue[data-venue="${leg}"]`).classList.add(leg === "m" ? "pi-active" : "pi-active-sell");
                    if (got.size === 2) {
                        const pill = n.querySelector('[data-k="pill"]');
                        pill.textContent = "Открыто";
                        pill.classList.add("pi-live");
                        n.querySelector('[data-k="after"]').classList.add("pi-on");
                        renderPrice(+range.value);
                        touched = true;
                        later(scroll, 100);
                    }
                });
                presets.forEach((b) => b.onclick = () => {
                    const target = +b.dataset.p;
                    range.value = target;
                    stopTween?.();
                    stopTween = tweenNumber(curPrice, target, 240, (v) => renderPrice(Math.round(v / 20) * 20));
                    markInteracted(target);
                });
                range.oninput = () => {
                    stopTween?.();
                    const target = +range.value;
                    renderPrice(target);
                    markInteracted(target);
                };
                nextBtn.onclick = finishCalc;
                push(id, n, "Два ценника на золото", false);
            });
        }

        function runButton(id) {
            const n = html(`<div class="pi-widget">
                <div class="pi-w-head"><b>Погоня по Москве</b><span>Найди чек и ключ</span></div>
                <button class="pi-btn pi-btn-gold" type="button">${icon("play")} Начать забег</button>
            </div>`);
            n.querySelector("button").onclick = () => finish("run");
            push(id, n, "Начать забег", false);
        }

        // ---------- Сценарий переписки (короткий и чёткий: скам Наташи → реальный чек Павла → в 3D-забег) ----------
        async function chat() {
            beat("chat");
            seedNatasha();
            await waitOpen("natasha");

            const s = shot("natasha");
            await say("natasha", "Золото сейчас пойдёт вверх, я чувствую рынок. Давай со мной, пока не поздно", { typing: 450 });
            await guessWidget("natasha");

            bumpTime();
            await wait(380);
            await say("natasha", "Не переживай, я знаю все схемы. Хочешь больше — вход стоит 5 000 ₽, плюс подарком тебе 4% в связочку подкинем", { typing: 520 });

            await wait(600);
            bumpTime();
            await say("pavel", "Стоп, не плати. Переверни её скрин", {
                typing: 380,
                sticky: true,
                cta: "К скрину",
                onTap: () => s.focus(),
            });
            setJump("pavel", { label: "Вернуться и перевернуть скрин", onClick: () => s.focus() });
            await wait(180);
            s.enable();
            await s.flipped();
            clearJumps();
            hideNotif();
            beat("flip");

            await wait(900);
            await say("natasha", "Ой, это старый скрин, не смотри туда", { typing: 420 });

            // Блокируем Наташу сразу здесь — без лишнего пинг-понга между чатами
            await wait(240);
            await choose("natasha", [{ label: "Заблокировать Наташу", danger: true, icon: "ban", echo: false }]);
            blocked.add("natasha");
            updateHeaderStatus("natasha");
            renderDialogs();
            sys("natasha", "Вы заблокировали Наташу Инфокоуч");
            beat("block");

            await wait(450);
            bumpTime();
            await say("pavel", "Перевернул? Заходи ко мне — покажу, как делаем без угадайки", {
                typing: 400,
                sticky: true,
                cta: "Открыть",
            });
            setJump("natasha", { label: "Перейти в чат с Павлом Инаковым", onClick: () => openChat("pavel") });
            await waitOpen("pavel");
            clearJumps();
            hideNotif();

            await photoSay(
                "pavel",
                PAVEL_PROOF,
                "+57.000Р ЧИСТЫМИ С АРБИТРАЖА ЗОЛОТА",
                "В который раз убеждаюсь, что это самая простая ниша, которую можно представить, если у тебя просто есть: наши знания/система+софт+связи",
                { typing: 480 },
            );
            await wait(450);
            await say("pavel", "Она предлагает угадывать, вверх или вниз — это 50 на 50. У нас другое: одно и то же золото на двух площадках стоит по-разному. Проверь сам", { typing: 450 });
            await legsWidget("pavel");
            beat("legs");

            await wait(260);
            await say("pavel", "Куда бы ни пошёл курс — разница твоя. Погнали в забег, покажу вживую, как работает система", { typing: 420 });
            await wait(180);
            runButton("pavel");
        }

        function finish(how) {
            if (!alive) return;
            alive = false;
            timers.forEach(clearTimeout); clearTimeout(notifTimer);
            tg.backButton(prevBack);
            beat(how);
            root.classList.add("pi-leaving");
            setTimeout(() => { root.remove(); resolve(how); }, 380);
        }

        // Сразу после #boot плавно открываем экран блокировки телефона (без повторной заставки)
        requestAnimationFrame(() => requestAnimationFrame(() => lockSec.classList.add("pi-on")));
        lockScreen();
    });
}

function dateLabel() {
    const d = new Date();
    const wd = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"][d.getDay()];
    const mo = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"][d.getMonth()];
    return `${wd}, ${d.getDate()} ${mo}`;
}
