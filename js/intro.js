// Интро при первом запуске игры: заставка с названием → экран блокировки с уведомлением → переписка.
// Алина (SCAM) зовёт угадывать направление и показывает обрезанный скрин, Павел объясняет связку,
// Горилла зовёт на станцию «Биржа». Итог промиса: "run" — игрок нажал «Начать забег», "skip" — пропустил.
// Стили — css/intro.css, все классы с префиксом pi-, чтобы не пересекаться со стилями игры.

const SKYLINE = "img/intro/skyline.jpg";
// Ролик для заставки: положите файл и укажите путь, например "video/intro.mp4". Пока его нет — панорама Москвы
const INTRO_VIDEO = null;

const PEOPLE = {
    alina: { name: "Алина", ava: "img/heroes/mizulina.webp", status: "Много жалоб на мошенничество", scam: true },
    pavel: { name: "Павел Инаков", ava: "img/heroes/pavel.jpg", status: "команда арбитража" },
    gorilla: { name: "Горилла", ava: "img/heroes/gorilla.jpg", status: "команда арбитража" },
};

const ICONS = {
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
};
const icon = (n, cls = "") => `<svg class="pi-i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const html = (s) => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild; };
const fmt = (n) => (n < 0 ? "−" : "") + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
const signed = (n) => (n > 0 ? "+" : "") + fmt(n);
const scam = (p) => (p.scam ? `<span class="pi-scam">SCAM</span>` : "");
const nameRow = (p) => `<span class="pi-name">${p.name}${scam(p)}</span>`;

export function showIntro({ onBeat } = {}) {
    return new Promise((resolve) => {
        let alive = true;
        const timers = [];
        const later = (fn, ms) => timers.push(setTimeout(() => alive && fn(), ms));
        const wait = (ms) => new Promise((r) => later(r, ms));
        const beat = (name) => { try { onBeat?.(name); } catch {} };

        const root = html(`<div id="pmb-intro" role="dialog" aria-modal="true" aria-label="Интро">
            <section class="pi-scene pi-title pi-on" data-s="title">
                <div class="pi-media"><img src="${SKYLINE}" alt=""><video muted playsinline preload="auto"></video></div>
                <div class="pi-shade"></div>
                <div class="pi-col">
                    <div class="pi-copy">
                        <span class="pi-kicker">Москва, 23:47</span>
                        <h1>Покоритель Московской биржи</h1>
                        <p>Тебе пишут. Не все, кто пишет про биржу, на твоей стороне</p>
                    </div>
                </div>
                <button class="pi-skip" type="button">Пропустить интро</button>
            </section>
            <section class="pi-scene pi-lock" data-s="lock">
                <div class="pi-lock-bg" style="background-image:url(${SKYLINE})"></div>
                <div class="pi-col">
                    <div class="pi-time"><span>${dateLabel()}</span><b>23:47</b></div>
                    <div class="pi-notes" data-k="notes"></div>
                    <button class="pi-swipe" type="button" data-k="swipe"><i></i><span>Смахни вверх, чтобы открыть</span></button>
                </div>
            </section>
            <section class="pi-scene pi-chat" data-s="chat">
                <div class="pi-col">
                    <div class="pi-view pi-list">
                        <div class="pi-list-head"><b>Чаты</b></div>
                        <div class="pi-search">${icon("search")} Поиск</div>
                        <div data-k="dialogs"></div>
                    </div>
                    <div class="pi-view pi-room">
                        <div class="pi-head"><button class="pi-back" type="button" aria-label="Назад">${icon("back", "pi-lg")}</button><div class="pi-ava" data-k="rava"></div><div class="pi-t"><span data-k="rname"></span><small data-k="rstatus"></small></div></div>
                        <div class="pi-host"></div>
                        <div class="pi-replies" data-k="replies"></div>
                    </div>
                    <button class="pi-notif" type="button" data-k="notif"><div class="pi-ava" data-k="nava"></div><div class="pi-t"><span data-k="nname"></span><span data-k="ntext"></span></div></button>
                </div>
            </section>
        </div>`);
        document.body.append(root);
        const k = (n) => root.querySelector(`[data-k="${n}"]`);
        const show = (s) => root.querySelectorAll("[data-s]").forEach((x) => x.classList.toggle("pi-on", x.dataset.s === s));

        // ---------- 1. Заставка ----------
        const video = root.querySelector("video");
        if (INTRO_VIDEO) {
            video.addEventListener("loadeddata", () => { root.querySelector(".pi-media").classList.add("pi-video"); video.play().catch(() => {}); }, { once: true });
            video.src = INTRO_VIDEO;
        }
        requestAnimationFrame(() => requestAnimationFrame(() => root.querySelector(".pi-title").classList.add("pi-play")));
        let titleDone = false;
        const toLock = () => { if (titleDone || !alive) return; titleDone = true; video.pause(); show("lock"); lockScreen(); };
        later(toLock, 6200);
        root.querySelector(".pi-title").addEventListener("click", (e) => { if (!e.target.closest(".pi-skip")) toLock(); });
        root.querySelector(".pi-skip").onclick = (e) => { e.stopPropagation(); finish("skip"); };
        beat("title");

        // ---------- 2. Экран блокировки ----------
        function lockScreen() {
            beat("lock");
            const p = PEOPLE.alina;
            const note = (text, delay) => later(() => {
                k("notes").prepend(html(`<div class="pi-note"><div class="pi-ava" style="background-image:url(${p.ava})"></div>
                    <div class="pi-t"><div class="pi-note-h"><b>${p.name}</b>${scam(p)}<small>сейчас</small></div><span>${text}</span></div></div>`));
            }, delay);
            note("Привет, видела, ты заинтересовался биржей", 700);
            note("У меня ученики делают +40% в неделю на золоте", 2000);
            later(() => k("swipe").classList.add("pi-ready"), 2600);
            let y0 = null, opened = false;
            const unlock = () => { if (opened) return; opened = true; root.querySelector(".pi-lock").classList.add("pi-unlocked"); later(() => { show("chat"); chat(); }, 420); };
            root.querySelector(".pi-lock").addEventListener("pointerdown", (e) => { y0 = e.clientY; });
            root.querySelector(".pi-lock").addEventListener("pointerup", (e) => { if (y0 !== null && y0 - e.clientY > 30) unlock(); y0 = null; });
            k("swipe").onclick = unlock;
        }

        // ---------- 3. Переписка ----------
        const C = {};
        let order = 0, current = null, notifTimer = 0;
        for (const id of Object.keys(PEOPLE)) {
            const box = document.createElement("div"); box.className = "pi-msgs";
            C[id] = { id, box, unread: 0, last: "", t: 0, pending: null, waiters: [] };
        }
        const list = root.querySelector(".pi-list"), room = root.querySelector(".pi-room"), host = root.querySelector(".pi-host");

        function renderDialogs() {
            const items = Object.values(C).filter((c) => c.t > 0).sort((a, b) => b.t - a.t);
            k("dialogs").innerHTML = items.map((c) => `<button class="pi-dlg" type="button" data-c="${c.id}">
                <div class="pi-ava" style="background-image:url(${PEOPLE[c.id].ava})"></div>
                <div class="pi-t">${nameRow(PEOPLE[c.id])}<span></span></div>
                <div class="pi-m"><span>23:47</span><span class="pi-badge ${c.unread ? "" : "pi-off"}">${c.unread}</span></div></button>`).join("");
            k("dialogs").querySelectorAll("[data-c]").forEach((b) => {
                b.querySelector(".pi-t > span:last-child").textContent = C[b.dataset.c].last;
                b.onclick = () => openChat(b.dataset.c);
            });
        }
        function openChat(id) {
            const c = C[id]; current = id; c.unread = 0;
            const p = PEOPLE[id];
            k("rava").style.backgroundImage = `url(${p.ava})`;
            k("rname").innerHTML = nameRow(p);
            k("rstatus").textContent = p.scam ? "Telegram: много жалоб на мошенничество" : p.status;
            k("rstatus").classList.toggle("pi-warn", !!p.scam);
            host.replaceChildren(c.box);
            room.classList.add("pi-on"); list.classList.add("pi-away");
            renderReplies(); scroll(); k("notif").classList.remove("pi-show");
            c.waiters.splice(0).forEach((r) => r());
            renderDialogs();
        }
        root.querySelector(".pi-back").onclick = () => { current = null; room.classList.remove("pi-on"); list.classList.remove("pi-away"); renderReplies(); renderDialogs(); };
        const scroll = () => { const c = current && C[current]; if (c) requestAnimationFrame(() => { c.box.scrollTop = c.box.scrollHeight; }); };
        function notify(id, text) {
            const p = PEOPLE[id];
            k("nava").style.backgroundImage = `url(${p.ava})`;
            k("nname").innerHTML = nameRow(p);
            k("ntext").textContent = text;
            k("notif").onclick = () => openChat(id);
            k("notif").classList.add("pi-show");
            try { navigator.vibrate?.(20); } catch {}
            clearTimeout(notifTimer); notifTimer = setTimeout(() => k("notif").classList.remove("pi-show"), 3200);
        }
        const waitOpen = (id) => (current === id ? Promise.resolve() : new Promise((r) => C[id].waiters.push(r)));
        function push(id, node, preview, fromThem = true) {
            const c = C[id]; c.box.append(node); c.last = preview; c.t = ++order;
            if (current !== id && fromThem) { c.unread++; notify(id, preview); }
            if (current === id) scroll();
            renderDialogs();
        }
        const textNode = (cls, text) => { const n = html(`<div class="pi-msg ${cls}"></div>`); n.textContent = text; return n; };
        async function say(id, text, typing = 700) {
            if (!alive) return;
            if (current === id) {
                const t = html(`<div class="pi-typing"><i></i><i></i><i></i></div>`); C[id].box.append(t); scroll();
                await wait(typing + text.length * 10); t.remove();
            } else await wait(typing * 0.6);
            push(id, textNode("pi-them", text), text);
        }
        const me = (id, text) => push(id, textNode("pi-me", text), "Вы: " + text, false);
        const sys = (id, text) => push(id, textNode("pi-sys", text), text, false);
        function choose(id, options) {
            return new Promise((done) => {
                C[id].pending = { options, resolve: (i) => { C[id].pending = null; renderReplies(); me(id, options[i]); done(i); } };
                renderReplies();
            });
        }
        function renderReplies() {
            const box = k("replies"), c = current && C[current];
            box.replaceChildren();
            if (!c || !c.pending) return;
            c.pending.options.forEach((o, i) => {
                const b = html(`<button class="pi-btn pi-btn-ghost" type="button"></button>`); b.textContent = o;
                b.onclick = () => c.pending.resolve(i);
                box.append(b);
            });
        }

        // ---------- Виджеты ----------
        function shot(id) {
            let flipped = false, onFlip = null;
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
            push(id, n, "Фото");
            return {
                enable() {
                    const b = html(`<button class="pi-btn pi-btn-gold pi-sm pi-flipbtn" type="button">${icon("rotate")} Перевернуть скрин</button>`);
                    b.onclick = () => {
                        flipped = !flipped;
                        n.querySelector(".pi-shot").classList.toggle("pi-flip", flipped);
                        b.className = "pi-btn pi-btn-ghost pi-sm pi-flipbtn";
                        b.innerHTML = `${icon("rotate")} ${flipped ? "Лицевая сторона" : "Перевернуть скрин"}`;
                        if (flipped && onFlip) { onFlip(); onFlip = null; }
                    };
                    n.append(b); if (current === id) scroll();
                },
                flipped: () => new Promise((r) => (flipped ? r() : (onFlip = r))),
            };
        }

        function guessWidget(id) {
            return new Promise((done) => {
                const n = html(`<div class="pi-widget">
                    <span class="pi-cap">Ставка Алины · 15 000 ₽ · золото через минуту</span>
                    <div class="pi-guess">
                        <svg viewBox="0 0 256 84" preserveAspectRatio="none" aria-hidden="true"><path class="pi-g-now" d="M128 4 L128 80"/><path class="pi-g-base" d="M0 46 L32 41 L64 48 L96 37 L128 42"/><path class="pi-g-move"/></svg>
                        <span class="pi-guess-q">куда дальше?</span>
                    </div>
                    <div class="pi-two"><button class="pi-btn pi-btn-ghost pi-sm" type="button" data-g="1">Вверх</button><button class="pi-btn pi-btn-ghost pi-sm" type="button" data-g="-1">Вниз</button></div>
                    <div class="pi-g-res"></div>
                </div>`);
                n.querySelectorAll("[data-g]").forEach((b) => b.onclick = () => {
                    n.querySelectorAll("[data-g]").forEach((x) => { x.disabled = true; });
                    b.classList.add("pi-done"); b.disabled = false; b.style.pointerEvents = "none";
                    const pick = +b.dataset.g, real = Math.random() < 0.5 ? 1 : -1;
                    let y = 42, d = "M128 42";
                    for (let x = 144; x <= 256; x += 16) { y -= real * (2 + Math.random() * 5) + (Math.random() - 0.5) * 6; y = Math.max(6, Math.min(78, y)); d += ` L${x} ${y.toFixed(1)}`; }
                    const mv = n.querySelector(".pi-g-move");
                    mv.setAttribute("d", d); mv.classList.add(real > 0 ? "pi-up" : "pi-down");
                    n.querySelector(".pi-guess").classList.add("pi-going");
                    requestAnimationFrame(() => requestAnimationFrame(() => mv.classList.add("pi-draw")));
                    later(() => {
                        const win = pick === real, r = n.querySelector(".pi-g-res");
                        r.innerHTML = `<div class="pi-sum"><span class="pi-cap">${win ? "Угадал" : "Не угадал"}</span><b class="${win ? "pi-p" : "pi-n"}">${win ? "+15 000" : "−15 000"} ₽</b></div><span class="pi-cap">Это угадайка: вверх или вниз, 50 на 50. Так выглядит обычный трейдинг</span>`;
                        r.classList.add("pi-on"); scroll(); done(win);
                    }, 1500);
                });
                push(id, n, "Ставка на золото");
            });
        }

        function legsWidget(id) {
            return new Promise((done) => {
                const n = html(`<div class="pi-widget">
                    <div class="pi-wl"><span>Золото на MOEX</span><b>10 000 ₽</b></div>
                    <div class="pi-wl"><span>Золото на Forex</span><b>10 100 ₽</b></div>
                    <div class="pi-two"><button class="pi-btn pi-btn-ghost pi-sm" type="button" data-l="m">Купить на MOEX</button><button class="pi-btn pi-btn-ghost pi-sm" type="button" data-l="f">Продать на Forex</button></div>
                    <div data-k="after" style="display:none;flex-direction:column;gap:10px">
                        <span class="pi-cap">Теперь двигай цену золота. Площадки всегда сходятся к одной цене</span>
                        <input type="range" min="9700" max="10300" step="10" value="10050" aria-label="Цена золота">
                        <div class="pi-wl"><span>Цена золота</span><b data-v="p"></b></div>
                        <div class="pi-wl"><span>Нога MOEX</span><b data-v="m"></b></div>
                        <div class="pi-wl"><span>Нога Forex</span><b data-v="f"></b></div>
                        <div class="pi-sum"><span class="pi-cap">Итог связки</span><b>+100 ₽</b></div>
                    </div>
                </div>`);
                const got = new Set(), range = n.querySelector("input");
                const upd = () => {
                    const p = +range.value, m = p - 10000, f = 10100 - p;
                    n.querySelector('[data-v="p"]').textContent = fmt(p) + " ₽";
                    const mm = n.querySelector('[data-v="m"]'), ff = n.querySelector('[data-v="f"]');
                    mm.textContent = signed(m) + " ₽"; mm.className = m >= 0 ? "pi-p" : "pi-n";
                    ff.textContent = signed(f) + " ₽"; ff.className = f >= 0 ? "pi-p" : "pi-n";
                };
                n.querySelectorAll("[data-l]").forEach((b) => b.onclick = () => {
                    got.add(b.dataset.l); b.classList.add("pi-done"); b.style.pointerEvents = "none";
                    b.innerHTML = icon("check") + (b.dataset.l === "m" ? " Куплено" : " Продано");
                    if (got.size === 2) { n.querySelector('[data-k="after"]').style.display = "flex"; upd(); scroll(); }
                });
                let moved = 0, fired = false;
                range.oninput = () => { upd(); if (++moved > 6 && !fired) { fired = true; done(); } };
                push(id, n, "Открой связку");
            });
        }

        function runButton(id) {
            const n = html(`<div class="pi-widget"><span class="pi-cap">Станция «Биржа» · забег</span><button class="pi-btn pi-btn-gold" type="button">${icon("play")} Начать забег</button></div>`);
            n.querySelector("button").onclick = () => finish("run");
            push(id, n, "Начать забег");
        }

        async function chat() {
            beat("chat");
            C.alina.box.append(textNode("pi-sys", "сегодня"));
            push("alina", textNode("pi-them", "Привет, видела, ты заинтересовался биржей"), "Привет, видела, ты заинтересовался биржей");
            push("alina", textNode("pi-them", "У меня ученики делают +40% в неделю на золоте"), "У меня ученики делают +40% в неделю на золоте");
            C.alina.unread = 2; renderDialogs();
            await waitOpen("alina");
            const s = shot("alina");
            await say("alina", "Золото сейчас пойдёт вверх, я чувствую рынок. Давай со мной, пока не поздно");
            await guessWidget("alina");
            await say("alina", "Вход в мой курс 15 000 ₽. Сегодня последний день");
            await wait(900);
            await say("pavel", "Стоп, не плати. Переверни её скрин");
            s.enable();
            await s.flipped();
            beat("flip");
            await wait(500);
            await say("alina", "Это старый скрин, не смотри туда");
            await wait(700);
            await say("pavel", "Перевернул? Заходи, покажу, чем мы отличаемся");
            await waitOpen("pavel");
            await say("pavel", "Она показала одну сделку и обрезала вторую. И предлагает угадывать, вверх или вниз. Это трейдинг, 50 на 50");
            await say("pavel", "Мы делаем другое. Одно и то же золото на двух площадках стоит по-разному. Открой связку сам");
            await legsWidget("pavel");
            beat("legs");
            await wait(400);
            await say("pavel", "Куда бы ни пошла цена, плюс 100 ₽. Это арбитраж: заработок на разнице цен, а не на угадывании");
            await wait(600);
            await say("alina", "Ну что, переводишь?");
            await waitOpen("alina");
            await choose("alina", ["Заблокировать"]);
            sys("alina", "Вы заблокировали Алину");
            beat("block");
            await wait(700);
            await say("gorilla", "Хватит читать. Встречаемся на станции «Биржа». Покажу, как это работает на бегу");
            await waitOpen("gorilla");
            runButton("gorilla");
        }

        function finish(how) {
            if (!alive) return;
            alive = false;
            timers.forEach(clearTimeout); clearTimeout(notifTimer);
            video.pause();
            beat(how);
            root.classList.add("pi-leaving");
            setTimeout(() => { root.remove(); resolve(how); }, 380);
        }
    });
}

function dateLabel() {
    try { return new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" }).format(new Date()); }
    catch { return ""; }
}
