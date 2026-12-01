// Мини-игры «Тренажёра» (js/learn.js): «Лонг и шорт», «Плечо», «Арбитраж». Плоские (HTML + canvas), без 3D —
// лёгкие для слабых телефонов. Цены идут по сценариям LEARN (config.js), расчёты — js/trade-math.mjs.
// Каждая игра: new Game(root, ctx) рисует себя в root; ctx.done() — пройдена, ctx.mistake() — ошибка в выборе,
// ctx.fx — звук и вибрация. Для новичка: перед игрой экран «Как играть», по ходу — подсказки Гориллы о том, что
// сейчас происходит с позицией, после — разбор с итогом.
import { LEARN } from "./config.js";
import { pnl, priceAt, pathAt, leverState, LEVER_LEVELS, arbResult, spreadOf, costsNet, scanOpen } from "./trade-math.mjs";

const fmt = (n) => Math.round(n).toLocaleString("ru-RU").replace(/\s/g, " ");
const money = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))} ₽`;
const pct = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n * 100).toFixed(1).replace(".", ",")}%`;
const tone = (n) => (n > 0 ? "up" : n < 0 ? "down" : "");
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const UP = "#35e39b", DOWN = "#ff6b6f", TEAL = "#6aebdf", GOLD = "#f2c94c";

// Плавное число: каждый кадр приближается к цели, без скачков на дробях
function countTo(el, to, format = money) {
    const from = Number(el.dataset.v || 0), t0 = performance.now();
    el.dataset.v = to;
    const step = (now) => {
        const k = Math.min(1, (now - t0) / 500), e = 1 - (1 - k) ** 3;
        el.textContent = format(from + (to - from) * e);
        if (k < 1 && el.dataset.v == to) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}
// Праздник прибыли: золотые искры из центра элемента; убыток — встряска
function burst(el) {
    const r = el.getBoundingClientRect(), box = document.createElement("div");
    box.className = "mg-burst";
    box.style.left = `${r.left + r.width / 2}px`; box.style.top = `${r.top + r.height / 2}px`;
    for (let i = 0; i < 16; i++) {
        const s = document.createElement("i"), a = (i / 16) * Math.PI * 2, d = 60 + Math.random() * 50;
        s.style.setProperty("--x", `${Math.cos(a) * d}px`); s.style.setProperty("--y", `${Math.sin(a) * d}px`);
        s.style.background = i % 3 ? GOLD : UP;
        box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 900);
}
const shake = (el) => { el.classList.remove("mg-shake"); void el.offsetWidth; el.classList.add("mg-shake"); };
const flash = (root, kind) => { const f = h(`<div class="mg-flash ${kind}"></div>`); root.appendChild(f); setTimeout(() => f.remove(), 700); };

// Сделанный заранее «прошлый» кусок графика: цена до входа немного гуляет и приходит ровно в start
function history(start, n = 24, seed = 1) {
    const out = [];
    for (let i = 0; i < n; i++) {
        const k = i / n;
        out.push(Math.round(start * (1 + Math.sqrt(1 - k) * 0.004 * (0.6 * Math.sin(seed * 2 + k * 3.1) + 0.4 * Math.sin(seed * 5 + k * 7.3)))));
    }
    out.push(start);
    return out;
}

// График: сглаженные линии с заливкой и свечением, вход (пунктир, зелёная зона прибыли и красная — убытка),
// отметки уровней, полоса между двумя линиями (разница цен в арбитраже), ценник текущей цены справа —
// с пунктиром от точки, чтобы было видно, к чему он относится. Ценники и подписи уровней не наезжают друг на друга.
class Chart {
    // low — без свечения линий (дорого на слабых телефонах). Размер холста — из ResizeObserver, а не чтением
    // clientWidth каждый кадр (это заставляло браузер пересчитывать раскладку)
    constructor(canvas, low = false) {
        this.c = canvas; this.x = canvas.getContext("2d"); this.low = low;
        this.W = canvas.clientWidth || 320; this.H = canvas.clientHeight || 200;
        if (window.ResizeObserver) new ResizeObserver(([e]) => { this.W = e.contentRect.width || this.W; this.H = e.contentRect.height || this.H; }).observe(canvas);
    }
    draw({ lines, entry = null, marks = [], band = null, n = 0 }) {
        const c = this.c, x = this.x, dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = this.W, H = this.H;
        if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
        x.setTransform(dpr, 0, 0, dpr, 0, 0);
        x.clearRect(0, 0, W, H);
        const hard = [...lines.flatMap((l) => l.pts), ...(entry ? [entry.price] : []), ...marks.map((m) => m.price)];
        let lo = Math.min(...hard), hi = Math.max(...hard);
        const pad = Math.max((hi - lo) * 0.16, lo * 0.003);
        lo -= pad; hi += pad;
        const count = Math.max(n, ...lines.map((l) => l.pts.length), 2), R = 66, T = 18, B = 14;
        const X = (i) => 8 + (W - R - 14) * (i / (count - 1)), Y = (p) => T + (H - T - B) * (1 - (p - lo) / (hi - lo));
        // сетка; цены шкалы — слева, на тёмной подложке, чтобы линия их не перечёркивала
        for (let i = 0; i <= 3; i++) {
            const y = T + ((H - T - B) * i) / 3;
            x.strokeStyle = "rgba(140, 180, 220, .08)"; x.lineWidth = 1; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke();
            if (i && i < 3 && !(entry && Math.abs(y - Y(entry.price)) < 16)) this.pill(6, y, fmt(hi - ((hi - lo) * i) / 3), "rgba(10, 18, 30, .85)", "rgba(170, 195, 220, .6)", 9);
        }
        const trace = (pts, from = 0) => {
            x.moveTo(X(from), Y(pts[from]));
            for (let i = from + 1; i < pts.length - 1; i++) x.quadraticCurveTo(X(i), Y(pts[i]), (X(i) + X(i + 1)) / 2, (Y(pts[i]) + Y(pts[i + 1])) / 2);
            if (pts.length - from > 1) x.lineTo(X(pts.length - 1), Y(pts[pts.length - 1]));
        };
        // полоса между двумя линиями: сужается — бирюзовая, расширяется — красная
        if (band) {
            const [a, b] = band.lines;
            x.beginPath(); trace(a.pts);
            for (let i = b.pts.length - 1; i >= 0; i--) x.lineTo(X(i), Y(b.pts[i]));
            x.closePath(); x.fillStyle = band.color; x.fill();
        }
        // уровни (маржин-колл, ликвидация): пунктир и подпись справа, близкие подписи раздвигаются
        const used = [];
        const place = (y) => { let v = y; for (const u of used.sort((p, q) => p - q)) if (Math.abs(v - u) < 18) v = u + 18; used.push(v); return v; };
        for (const m of marks) {
            const y = Y(m.price);
            x.setLineDash([4, 5]); x.strokeStyle = m.color; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, y); x.lineTo(W - R, y); x.stroke(); x.setLineDash([]);
            if (m.label) this.pill(W - R + 4, place(y), m.label, `${m.color}26`, m.color, 9, W);
        }
        // зона прибыли и убытка от входа: выше входа — зелёная у лонга (красная у шорта), ниже — наоборот
        if (entry && lines[0].pts.length - 1 > entry.from) {
            const pts = lines[0].pts, ye = Y(entry.price);
            for (const [top, color] of [[true, entry.dir > 0 ? UP : DOWN], [false, entry.dir > 0 ? DOWN : UP]]) {
                x.save(); x.beginPath(); x.rect(0, top ? 0 : ye, W, top ? ye : H - ye); x.clip();
                x.beginPath(); trace(pts, entry.from); x.lineTo(X(pts.length - 1), ye); x.lineTo(X(entry.from), ye); x.closePath();
                x.fillStyle = `${color}33`; x.fill(); x.restore();
            }
            x.setLineDash([5, 5]); x.strokeStyle = "rgba(255,255,255,.5)"; x.lineWidth = 1.2;
            x.beginPath(); x.moveTo(0, ye); x.lineTo(W - R, ye); x.stroke(); x.setLineDash([]);
            this.pill(6, ye, entry.label, "rgba(255,255,255,.16)", "#fff", 10);
        }
        const tags = [];
        for (const l of lines) {
            const pts = l.pts;
            if (pts.length < 2) continue;
            if (l.fill) { // заливка под линией — от цвета к прозрачному
                const g = x.createLinearGradient(0, T, 0, H);
                g.addColorStop(0, `${l.color}40`); g.addColorStop(1, `${l.color}00`);
                x.beginPath(); trace(pts); x.lineTo(X(pts.length - 1), H); x.lineTo(X(0), H); x.closePath(); x.fillStyle = g; x.fill();
            }
            x.save(); if (!this.low) { x.shadowColor = l.color; x.shadowBlur = 10; }
            x.beginPath(); trace(pts); x.strokeStyle = l.color; x.lineWidth = 2.6; x.lineJoin = "round"; x.lineCap = "round"; x.stroke();
            x.restore();
            const lx = X(pts.length - 1), ly = Y(pts[pts.length - 1]), pulse = (performance.now() % 1200) / 1200;
            x.fillStyle = `${l.color}${Math.round((1 - pulse) * 90).toString(16).padStart(2, "0")}`;
            x.beginPath(); x.arc(lx, ly, 4 + pulse * 10, 0, Math.PI * 2); x.fill();
            x.fillStyle = l.color; x.beginPath(); x.arc(lx, ly, 4.5, 0, Math.PI * 2); x.fill();
            if (l.tag !== false) tags.push({ lx, ly, color: l.color, text: fmt(pts[pts.length - 1]) });
        }
        // ценники справа: близкие раздвигаются, от точки к ценнику — пунктир цвета линии
        tags.sort((a, b) => a.ly - b.ly);
        for (let i = 0; i < tags.length; i++) {
            let ty = i && tags[i].ly - tags[i - 1].ty < 22 ? tags[i - 1].ty + 22 : tags[i].ly;
            for (const u of used) if (Math.abs(ty - u) < 20) ty = u + (ty <= u && u - 20 > T ? -20 : 20); // и не на подписях уровней
            tags[i].ty = ty;
        }
        for (const t of tags) {
            x.setLineDash([2, 4]); x.strokeStyle = `${t.color}66`; x.lineWidth = 1.2;
            x.beginPath(); x.moveTo(t.lx + 6, t.ly); x.lineTo(W - R + 2, t.ty); x.stroke(); x.setLineDash([]);
            this.pill(W - R + 4, t.ty, t.text, t.color, "#04121a", 11, W);
        }
    }
    // плашка с текстом: x — левый край (у правого края экрана не вылезает за холст), y — середина
    pill(px, y, text, bg, ink, size = 11, W = Infinity) {
        const x = this.x, H = this.H;
        x.font = `800 ${size}px Inter Tight, Arial, sans-serif`;
        const w = x.measureText(text).width + 10, hh = size + 8, left = Math.min(px, W - w - 3);
        const top = Math.min(Math.max(y - hh / 2, 2), H - hh - 2);
        x.fillStyle = bg; x.beginPath();
        x.moveTo(left + 6, top); x.arcTo(left + w, top, left + w, top + hh, 6); x.arcTo(left + w, top + hh, left, top + hh, 6);
        x.arcTo(left, top + hh, left, top, 6); x.arcTo(left, top, left + w, top, 6); x.closePath(); x.fill();
        x.fillStyle = ink; x.textBaseline = "middle"; x.fillText(text, left + 5, top + hh / 2 + 0.5);
    }
}

// Общее у всех игр: кадровый цикл (график живой и между сделками — пульсирует точка), подсказка Гориллы,
// экран «Как играть» и звуки с вибрацией
class MiniGame {
    constructor(root, ctx) {
        this.root = root; this.ctx = ctx; this.fx = ctx.fx || { sound() {}, haptic() {} };
        this.timers = [];
        this.last = 0;
        // следующий кадр заказываем до отрисовки: ошибка в одном кадре не должна останавливать игру. Нет анимации
        // (frame пуст) — цикл засыпает; частота — не выше выбранной в настройках игры (30/60/120)
        this.loop = (now) => {
            this.raf = 0;
            if (this.off || !this._frame) return;
            this.raf = requestAnimationFrame(this.loop);
            if (now - this.last < 1000 / (this.ctx.fps?.() || 60) - 2) return;
            this.last = now;
            this._frame(now);
        };
    }
    get frame() { return this._frame; }
    set frame(f) { this._frame = f; if (f && !this.raf && !this.off) this.raf = requestAnimationFrame(this.loop); }
    // отложенный эффект: не сработает, если игра закрыта или элемент уже убран с экрана
    later(fn, ms, el) { this.timers.push(setTimeout(() => { if (!this.off && (!el || el.isConnected)) fn(); }, ms)); }
    stop() { this.off = true; cancelAnimationFrame(this.raf); this.timers.forEach(clearTimeout); }
    tap(sound = "swipe", kind = "light") { this.fx.sound(sound); this.fx.haptic(kind); }
    coach(text, mood = "") {
        const el = this.root.querySelector(".mg-coach");
        if (!el || el.dataset.t === text) return;
        el.dataset.t = text;
        el.className = `mg-coach ${mood}`;
        el.querySelector("p").textContent = text;
        el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
    }
    intro({ title, steps, btn = "Понятно, играем" }, go) {
        this.frame = null;
        this.root.replaceChildren(h(`<div class="mg mg-intro">
            <p class="label">Как играть</p><h2>${title}</h2>
            <ol class="mg-how">${steps.map(([ico, text], i) => `<li style="--i:${i}"><span>${ico}</span><p>${text}</p></li>`).join("")}</ol>
            <button class="mg-cta">${btn}</button></div>`));
        this.root.querySelector(".mg-cta").onclick = () => { this.tap("go", "medium"); go(); };
    }
    dots(i, n) { return `<span class="mg-dots">${Array.from({ length: n }, (_, k) => `<i class="${k < i ? "done" : k === i ? "on" : ""}"></i>`).join("")}</span>`; }
}
const svg = (d, c = "") => `<svg viewBox="0 0 24 24" class="${c}" aria-hidden="true">${d}</svg>`;
const ICON = {
    chart: svg('<path d="M3 17l5-5 4 3 8-8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 7h5v5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    up: svg('<path d="M12 4l8 10h-5v6H9v-6H4z" fill="currentColor"/>', "up"),
    down: svg('<path d="M12 20L4 10h5V4h6v6h5z" fill="currentColor"/>', "down"),
    timer: svg('<circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 9v4l3 2M9 2h6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
    wallet: svg('<rect x="3" y="6" width="18" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M16 12.5h2" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M6 6l9-3 1 3" fill="none" stroke="currentColor" stroke-width="2"/>'),
    times: svg('<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>'),
    warn: svg('<path d="M12 3l10 18H2z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 10v5M12 18v.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>', "warn"),
    stop: svg('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M6 6l12 12" stroke="currentColor" stroke-width="2.2"/>', "down"),
    gold: svg('<path d="M6 9h12l3 9H3z" fill="currentColor" opacity=".9"/><path d="M8 9l1-4h6l1 4" fill="none" stroke="currentColor" stroke-width="2"/>', "gold"),
    swap: svg('<path d="M4 8h14l-4-4M20 16H6l4 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill="currentColor"/>', "down"),
    bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" fill="currentColor"/><circle cx="12" cy="20.5" r="1.8" fill="currentColor"/>', "gold"),
    search: svg('<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'),
    pinch: svg('<path d="M4 12h6M14 12h6M8 8l-4 4 4 4M16 8l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>', "up"),
};
const COACH = `<div class="mg-coach"><span class="mg-ava" aria-hidden="true"></span><p></p></div>`;

// ---- «Лонг и шорт»: три сделки по 100 000 учебных ₽. Направление выбирает игрок — исход он не знает заранее ----
class LongShort extends MiniGame {
    constructor(root, ctx) {
        super(root, ctx);
        this.cfg = LEARN.longshort; this.i = 0; this.results = [];
        this.intro({ title: "Лонг и шорт", steps: [
            [ICON.chart, "Перед тобой график золота. У тебя 100 000 учебных рублей."],
            [ICON.up, "<b class=\"up\">BUY — лонг</b>: плюс, если цена <b class=\"up\">вырастет</b>, минус — если упадёт."],
            [ICON.down, "<b class=\"down\">SELL — шорт</b>: плюс, если цена <b class=\"down\">упадёт</b>, минус — если вырастет."],
            [ICON.timer, "Закрой сделку, когда захочешь. Через 9 секунд она закроется сама."],
        ] }, () => this.round());
    }
    round() {
        const cfg = this.cfg, r = cfg.rounds[this.i];
        this.pts = history(cfg.start, 24, this.i + 1);
        this.from = this.pts.length - 1;
        this.dir = 0; this.t = 0;
        this.root.replaceChildren(h(`<div class="mg">
            <div class="mg-top">${this.dots(this.i, cfg.rounds.length)}<span>Сделка ${this.i + 1} из ${cfg.rounds.length}</span></div>
            <div class="mg-quote"><span>Золото</span><b data-price>${fmt(cfg.start)} ₽</b><em data-chg></em></div>
            <canvas class="mg-chart"></canvas>
            ${COACH}
            <div class="mg-row" data-pick>
                <button class="mg-trade buy"><b>▲ BUY</b><span>лонг · жду роста</span></button>
                <button class="mg-trade sell"><b>▼ SELL</b><span>шорт · жду падения</span></button>
            </div>
            <div class="mg-live" data-live hidden>
                <div class="mg-pl"><span data-side></span><b data-pl>0 ₽</b></div>
                <div class="mg-timer"><i data-timer></i></div>
                <button class="mg-cta ghost" data-close>Закрыть сделку</button>
            </div>
        </div>`));
        this.chart = new Chart(this.root.querySelector("canvas"), this.ctx.low);
        this.coach(this.i ? "Новая сделка. Куда пойдёт цена — вверх или вниз?" : "Как думаешь, золото подорожает или подешевеет? Выбери кнопку.");
        const [buy, sell] = this.root.querySelectorAll(".mg-trade");
        buy.onclick = () => this.open(1);
        sell.onclick = () => this.open(-1);
        this.frame = () => this.chart.draw(this.view());
    }
    view() {
        const dir = this.dir;
        return { lines: [{ pts: this.pts, color: TEAL, fill: true }], n: this.from + 1 + 60,
            entry: dir ? { price: this.cfg.start, from: this.from, dir, label: dir > 0 ? "Лонг ▲" : "Шорт ▼" } : null };
    }
    open(dir) {
        const cfg = this.cfg, r = cfg.rounds[this.i], q = (s) => this.root.querySelector(s);
        this.tap("go", "medium");
        this.dir = dir;
        this.price = cfg.start;
        q("[data-pick]").hidden = true;
        q("[data-live]").hidden = false;
        q("[data-side]").textContent = dir > 0 ? `Лонг на ${fmt(cfg.sum)} ₽` : `Шорт на ${fmt(cfg.sum)} ₽`;
        const t0 = performance.now();
        let last = 0;
        this.frame = (now) => {
            const t = Math.min(1, (now - t0) / (cfg.time * 1000));
            this.price = priceAt(r.path, cfg.start, t, cfg.wobble, true);
            if (t - last >= 1 / 60 || t === 1) { this.pts.push(this.price); last = t; }
            const pl = pnl(dir, cfg.sum, cfg.start, this.price), ch = this.price / cfg.start - 1;
            q("[data-price]").textContent = `${fmt(this.price)} ₽`;
            q("[data-chg]").textContent = pct(ch);
            q("[data-chg]").className = tone(ch);
            const el = q("[data-pl]");
            el.textContent = money(pl);
            el.className = tone(pl);
            q("[data-timer]").style.width = `${(1 - t) * 100}%`;
            const above = this.price > cfg.start;
            if (Math.abs(ch) > 0.001) this.coach(dir > 0
                ? (above ? "Цена выше твоего входа — лонг в плюсе." : "Цена ниже входа — лонг в минусе. Можно закрыть и ограничить убыток.")
                : (above ? "Цена выше входа — шорт в минусе: он зарабатывает только на падении." : "Цена ниже входа — шорт в плюсе."), above === dir > 0 ? "good" : "bad");
            this.chart.draw(this.view());
            if (t === 1) this.finish(false);
        };
        q("[data-close]").onclick = () => { this.tap(); this.finish(true); };
    }
    finish(early) {
        const cfg = this.cfg, r = cfg.rounds[this.i], dir = this.dir, price = this.price ?? cfg.start;
        const pl = pnl(dir, cfg.sum, cfg.start, price);
        this.results.push(pl);
        this.frame = () => this.chart.draw(this.view());
        const last = this.i === cfg.rounds.length - 1, live = this.root.querySelector("[data-live]");
        live.replaceWith(h(`<div class="mg-result ${tone(pl)}">
            <p class="label">${early ? "Ты закрыл сделку" : "Сделка закрыта"}</p>
            <b class="mg-big" data-big>0 ₽</b>
            <p>${r.after}</p>
            <button class="mg-cta">${last ? "Итоги" : "Следующая сделка →"}</button></div>`));
        const big = this.root.querySelector("[data-big]");
        countTo(big, pl);
        if (pl > 0) { this.fx.sound("coin"); this.fx.haptic("success"); this.later(() => burst(big), 250, big); }
        else { this.fx.sound("hit"); this.fx.haptic("error"); shake(this.root.querySelector(".mg-result")); }
        this.coach(pl > 0 ? "Сделка в плюсе. Но заранее этого не знал никто — даже я." : "Минус — это нормально на учёбе. Главное — понять, почему.", pl > 0 ? "good" : "bad");
        this.root.querySelector(".mg-result .mg-cta").onclick = () => { this.tap(); if (last) this.summary(); else { this.i++; this.round(); } };
    }
    summary() {
        const total = this.results.reduce((a, b) => a + b, 0);
        this.frame = null;
        this.root.replaceChildren(h(`<div class="mg">
            <h2 class="mg-h">Итоги трёх сделок</h2>
            <div class="mg-bars">${this.results.map((v, i) => `<p style="--i:${i}"><span>Сделка ${i + 1}</span><i class="${tone(v)}" style="--w:${Math.min(100, Math.abs(v) / 40)}%"></i><b class="${tone(v)}">${money(v)}</b></p>`).join("")}</div>
            <div class="mg-result ${tone(total)}"><p class="label">Всего</p><b class="mg-big" data-big>0 ₽</b></div>
            <div class="mg-lesson"><b>Что запомнить</b><p>Лонг зарабатывает на росте, шорт — на падении. Куда пойдёт цена, заранее не знает никто: поэтому заранее считают, сколько готовы потерять.</p></div>
            <button class="mg-cta">Завершить</button></div>`));
        countTo(this.root.querySelector("[data-big]"), total);
        this.root.querySelector(".mg-cta").onclick = () => { this.tap("chest", "success"); this.ctx.done(); };
    }
}

// ---- «Плечо»: свои 10 000 ₽, лонг. Один и тот же путь цены с разным плечом — разный итог, а с большим плечом
// брокер закрывает позицию до того, как цена вернулась ----
class Lever extends MiniGame {
    constructor(root, ctx) {
        super(root, ctx);
        this.cfg = LEARN.lever; this.tried = new Map(); this.lev = 5;
        const call = LEVER_LEVELS.call * 100, stop = LEVER_LEVELS.stop * 100;
        this.intro({ title: "Кредитное плечо", steps: [
            [ICON.wallet, `У тебя ${fmt(this.cfg.capital)} учебных рублей — это залог.`],
            [ICON.times, "Плечо умножает сделку: ×10 — сделка на 100 000 ₽. <b class=\"up\">Прибыль</b> и <b class=\"down\">убыток</b> тоже ×10."],
            [ICON.warn, `Потерял ${call}% залога — <b class="warn">маржин-колл</b>: брокер просит довнести деньги.`],
            [ICON.stop, `Потерял ${stop}% — <b class="down">ликвидация</b>: брокер сам закрывает сделку.`],
        ], btn: "Попробовать" }, () => this.pick());
    }
    levels(lev) { // где по цене сработают маржин-колл и ликвидация для этого плеча
        const s = this.cfg.start;
        return { call: Math.round(s * (1 - LEVER_LEVELS.call / lev)), stop: Math.round(s * (1 - LEVER_LEVELS.stop / lev)) };
    }
    marks(lev) {
        const l = this.levels(lev);
        return [{ price: l.call, color: GOLD, label: "маржин-колл" }, { price: l.stop, color: DOWN, label: "ликвидация" }];
    }
    pick() {
        const cfg = this.cfg;
        this.pts = history(cfg.start, 24, 4);
        this.from = this.pts.length - 1;
        this.root.replaceChildren(h(`<div class="mg">
            <div class="mg-top"><span>Свои деньги: ${fmt(cfg.capital)} ₽ · лонг на золото</span></div>
            <p class="label">Выбери плечо</p>
            <div class="mg-chips">${cfg.levs.map((l) => `<button data-l="${l}" class="${l === this.lev ? "on" : ""}${this.tried.has(l) ? " tried" : ""}">×${l}</button>`).join("")}</div>
            <p class="mg-explain" data-ex></p>
            <div class="mg-chart-wrap"><canvas class="mg-chart"></canvas></div>
            <div class="mg-pl"><span data-side>Сделка ещё не открыта</span><b data-pl class="idle">—</b></div>
            <div class="mg-meter"><span data-eq>Залог ${fmt(cfg.capital)} ₽ · 100%</span><div class="mg-meter-bar"><i data-bar></i><s style="left:${(1 - LEVER_LEVELS.call) * 100}%"></s><s class="stop" style="left:${(1 - LEVER_LEVELS.stop) * 100}%"></s></div>
                <div class="mg-meter-marks"><em class="stop" style="left:${(1 - LEVER_LEVELS.stop) * 100}%">ликвидация</em><em style="left:${(1 - LEVER_LEVELS.call) * 100}%">маржин-колл</em></div></div>
            ${COACH}
            <button class="mg-cta" data-go>Открыть лонг</button>
            <div class="mg-bars" data-table></div>
        </div>`));
        const q = (s) => this.root.querySelector(s);
        const explain = () => {
            const l = this.lev, one = cfg.capital * l * 0.01;
            q("[data-ex]").innerHTML = `Сделка на <b>${fmt(cfg.capital * l)} ₽</b>. Цена сдвинулась на 1% — у тебя <b>±${fmt(one)} ₽</b>, это ${l}% твоих денег.`;
        };
        for (const b of this.root.querySelectorAll("[data-l]")) b.onclick = () => {
            this.tap();
            this.lev = Number(b.dataset.l);
            for (const x of this.root.querySelectorAll("[data-l]")) x.classList.toggle("on", x === b);
            explain();
        };
        explain();
        this.chart = new Chart(q("canvas"), this.ctx.low);
        this.coach(this.tried.size ? "Тот же путь цены — другое плечо. Сравни итог." : "Начни со среднего плеча. Пунктиры на графике — где сработает маржин-колл и ликвидация.");
        this.frame = () => this.chart.draw({ lines: [{ pts: this.pts, color: TEAL, fill: true }], n: this.from + 1 + 60, marks: this.marks(this.lev),
            entry: this.running ? { price: cfg.start, from: this.from, dir: 1, label: `Лонг ×${this.lev}` } : null });
        q("[data-go]").onclick = () => this.run();
        this.table();
    }
    table() {
        const rows = [...this.tried].sort((a, b) => a[0] - b[0]);
        const max = Math.max(1, ...rows.map(([, r]) => Math.abs(r.pl)));
        this.root.querySelector("[data-table]").innerHTML = rows.length ? `<p class="label">Твои попытки</p>${rows.map(([l, r], i) =>
            `<p style="--i:${i}"><span>×${l}</span><i class="${tone(r.pl)}" style="--w:${(Math.abs(r.pl) / max) * 100}%"></i><b class="${tone(r.pl)}">${money(r.pl)}</b><em>${r.stopped ? "ликвидация" : r.called ? "был маржин-колл" : "без происшествий"}</em></p>`).join("")}` : "";
    }
    run() {
        const cfg = this.cfg, lev = this.lev, q = (s) => this.root.querySelector(s);
        this.tap("go", "medium");
        this.running = true;
        q("[data-go]").hidden = true;
        for (const b of this.root.querySelectorAll("[data-l]")) b.disabled = true;
        const t0 = performance.now();
        let last = 0, called = false, stopped = false, st = { pl: 0, equity: cfg.capital }, seen = 0;
        this.frame = (now) => {
            let t = Math.min(1, (now - t0) / (cfg.time * 1000));
            if (!stopped) {
                for (let k = seen; k < t; k += 0.004) if (leverState(cfg.capital, lev, pathAt(cfg.path, k, true)).stop) { t = k; break; }
                seen = t;
                const price = priceAt(cfg.path, cfg.start, t, 0, true);
                if (t - last >= 1 / 60 || t === 1) { this.pts.push(price); last = t; }
                st = leverState(cfg.capital, lev, pathAt(cfg.path, t, true));
                if (st.stop) {
                    stopped = true;
                    st = { pl: -Math.round(cfg.capital * LEVER_LEVELS.stop), equity: Math.round(cfg.capital * (1 - LEVER_LEVELS.stop)) };
                    this.fx.sound("hit"); this.fx.haptic("error");
                    flash(this.root, "bad"); shake(this.root.querySelector(".mg-chart"));
                    this.root.querySelector(".mg-chart-wrap").insertAdjacentHTML("beforeend", `<div class="mg-stamp">Ликвидация</div>`);
                    this.coach("Брокер закрыл сделку сам. Даже если цена потом вернётся — тебя в сделке уже нет.", "bad");
                } else if (st.call && !called) {
                    called = true;
                    this.fx.sound("count"); this.fx.haptic("warning"); flash(this.root, "warn");
                    this.coach("Маржин-колл! Залог упал ниже половины — брокер просит довнести деньги.", "bad");
                } else if (!called) this.coach(st.pl >= 0 ? (lev === 1 ? "Без плеча: прибыль равна движению цены." : `Цена растёт — с плечом ×${lev} прибыль растёт в ${lev} раз быстрее.`) : (lev === 1 ? "Без плеча: убыток равен движению цены." : `Цена падает — и убыток тоже ×${lev}.`), st.pl >= 0 ? "good" : "bad");
            }
            const plEl = q("[data-pl]");
            q("[data-side]").textContent = `Лонг ×${lev} на ${fmt(cfg.capital * lev)} ₽`;
            plEl.textContent = money(st.pl); plEl.className = tone(st.pl);
            const share = Math.max(0, st.equity) / cfg.capital;
            q("[data-bar]").style.width = `${Math.min(100, share * 100)}%`;
            q("[data-bar]").className = share <= 1 - LEVER_LEVELS.stop + 1e-9 ? "stop" : share <= 1 - LEVER_LEVELS.call + 1e-9 ? "call" : share > 1 ? "plus" : "";
            q("[data-eq]").textContent = `Залог ${fmt(Math.max(0, st.equity))} ₽ · ${Math.round(share * 100)}%`;
            this.chart.draw({ lines: [{ pts: this.pts, color: stopped ? DOWN : TEAL, fill: true }], n: this.from + 1 + 60, marks: this.marks(lev),
                entry: { price: cfg.start, from: this.from, dir: 1, label: `Лонг ×${lev}` } });
            if (t === 1) this.end(st.pl, called, stopped);
        };
    }
    end(pl, called, stopped) {
        const cfg = this.cfg, lev = this.lev;
        this.running = false;
        this.frame = null;
        this.tried.set(lev, { pl, called, stopped });
        this.table();
        const big = [...this.tried].filter(([l]) => l >= 10), left = Math.max(0, cfg.need - this.tried.size);
        const enough = !left && big.length > 0;
        const stopX = [...this.tried].find(([, r]) => r.stopped)?.[0], callX = [...this.tried].find(([, r]) => r.called && !r.stopped)?.[0];
        const lesson = `Цена за всё время сдвинулась всего на 1%. Без плеча это −${fmt(cfg.capital * 0.01)} ₽. `
            + (stopX ? `А с ×${stopX} сделку закрыли на дне — до того, как цена вернулась. ` : callX ? `А с ×${callX} был маржин-колл: залог таял на глазах. ` : "")
            + "Плечо умножает и прибыль, и убыток.";
        const go = this.root.querySelector("[data-go]");
        go.insertAdjacentElement("beforebegin", h(`<div class="mg-result ${tone(pl)}">
            <p class="label">Итог с плечом ×${lev}</p><b class="mg-big" data-big>0 ₽</b>
            <p>${enough ? lesson : left ? `Попробуй ещё ${left === 1 ? "одно плечо" : `${left} разных плеча`} — путь цены будет тот же.` : "Теперь попробуй большое плечо — ×10 или ×20. Путь цены тот же."}</p>
            ${enough ? `<div class="mg-row"><button class="mg-cta ghost" data-again>Другое плечо</button><button class="mg-cta" data-end>Завершить</button></div>` : `<button class="mg-cta" data-again>Выбрать другое плечо</button>`}</div>`));
        countTo(this.root.querySelector("[data-big]"), pl);
        if (pl < 0 && !stopped) { this.fx.sound("hit"); this.fx.haptic("error"); }
        this.root.querySelector("[data-again]").onclick = () => { this.tap(); this.pick(); };
        this.root.querySelector("[data-end]")?.addEventListener("click", () => { this.tap("chest", "success"); this.ctx.done(); });
        this.root.querySelector(".mg-result").scrollIntoView({ behavior: "smooth", block: "center" });
    }
}

// ---- «Арбитраж»: золото на Мосбирже дешевле, чем на Forex. Игрок выбирает, где лонг (короче — где покупает),
// на другой площадке — шорт; потом четыре сценария движения цен с живым расчётом обеих ног ----
class Arb extends MiniGame {
    constructor(root, ctx) {
        super(root, ctx);
        this.cfg = LEARN.arb; this.i = 0; this.legs = null; this.results = [];
        this.intro({ title: "Арбитраж", steps: [
            [ICON.gold, "Одно и то же золото торгуют на двух площадках: на Мосбирже (биржа) и на Forex (валютный рынок вне биржи, через брокера). Цены немного разные."],
            [ICON.swap, "Покупаешь там, где <b class=\"up\">дешевле</b> (лонг), продаёшь там, где <b class=\"warn\">дороже</b> (шорт)."],
            [ICON.pinch, "Цены сблизились сильнее, чем съели комиссии, — <b class=\"up\">плюс</b>. Разошлись — <b class=\"down\">минус</b>. Сходятся они не всегда."],
        ] }, () => this.choose());
    }
    choose() {
        const { open, units } = this.cfg;
        this.frame = null;
        this.root.replaceChildren(h(`<div class="mg">
            <div class="mg-top"><span>Золото · по ${units} единиц на каждой площадке</span></div>
            <p class="label">Где купим (лонг)? Нажми на площадку</p>
            <div class="mg-venues pick hint">
                <button data-v="moex"><span>Мосбиржа</span><b>${fmt(open.moex)} ₽</b><em class="cheap">дешевле</em><strong data-leg></strong></button>
                <button data-v="forex"><span>Forex</span><b>${fmt(open.forex)} ₽</b><em class="dear">дороже</em><strong data-leg></strong></button>
            </div>
            <div class="mg-gap"><i></i><span>разница ${fmt(spreadOf(open))} ₽</span><i></i></div>
            ${COACH}
            <button class="mg-cta" data-go disabled>Открыть связку</button>
        </div>`));
        this.coach("Сравни цены. Где выгоднее купить — там, где дешевле или дороже?");
        let legs = null;
        for (const b of this.root.querySelectorAll("[data-v]")) b.onclick = () => {
            this.tap();
            legs = b.dataset.v === "moex" ? { moex: 1, forex: -1 } : { moex: -1, forex: 1 };
            this.root.querySelector(".mg-venues").classList.remove("hint");
            for (const v of this.root.querySelectorAll("[data-v]")) {
                const long = legs[v.dataset.v] > 0;
                v.classList.toggle("long", long); v.classList.toggle("short", !long);
                v.querySelector("[data-leg]").textContent = long ? "▲ ЛОНГ" : "▼ ШОРТ";
            }
            const right = legs.moex > 0;
            this.coach(right ? "Верно: купить дешевле, продать дороже. Теперь важно не куда пойдёт золото, а сократится ли разница." : "Ты покупаешь там, где дороже. Можно и так, но посмотри, что выйдет.", right ? "good" : "bad");
            this.root.querySelector("[data-go]").disabled = false;
        };
        this.root.querySelector("[data-go]").onclick = () => {
            if (legs.moex < 0) this.ctx.mistake();
            this.tap("go", "medium");
            this.legs = legs; this.i = 0; this.scenario();
        };
    }
    scenario() {
        const cfg = this.cfg, s = cfg.scenarios[this.i], open = cfg.open, q = (x) => this.root.querySelector(x);
        const side = (v) => (this.legs[v] > 0 ? "лонг ▲" : "шорт ▼");
        this.root.replaceChildren(h(`<div class="mg">
            <div class="mg-top">${this.dots(this.i, cfg.scenarios.length)}<span>Сценарий ${this.i + 1} · ${s.name}</span></div>
            <canvas class="mg-chart tall"></canvas>
            <p class="mg-legend"><i class="m"></i>Мосбиржа <i class="f"></i>Forex <i class="g"></i>разница</p>
            <div class="mg-legs">
                <p><span>Мосбиржа, ${side("moex")}</span><b data-lm>0 ₽</b></p>
                <p><span>Forex, ${side("forex")}</span><b data-lf>0 ₽</b></p>
                <p class="sum"><span>Связка вместе (покупка + продажа)</span><b data-lt>0 ₽</b></p>
            </div>
            ${COACH}
        </div>`));
        const chart = new Chart(q("canvas"), this.ctx.low), m = [open.moex], f = [open.forex];
        const wob = (a, b, t, k) => Math.round(a + (b - a) * t + Math.sin(Math.PI * t) * Math.sin(t * k) * 18);
        const t0 = performance.now();
        let last = 0, done = false;
        this.coach("Смотри не на то, куда идёт золото, а на полосу между линиями — это разница цен.");
        this.frame = (now) => {
            const t = Math.min(1, (now - t0) / (cfg.time * 1000));
            const pm = wob(open.moex, s.close.moex, t, 23), pf = wob(open.forex, s.close.forex, t, 31);
            if (!done && (t - last >= 1 / 50 || t === 1)) { m.push(pm); f.push(pf); last = t; }
            const r = arbResult(this.legs, open, { moex: pm, forex: pf }, cfg.units), plus = r.total >= 0;
            if (!done) { // после итога строки ног заменены расчётом — дальше только график
                for (const [k, v] of [["lm", r.moex], ["lf", r.forex], ["lt", r.total]]) { const el = q(`[data-${k}]`); el.textContent = money(v); el.className = tone(v); }
                const narrow = pf - pm < spreadOf(open);
                if (t > 0.15) this.coach(`Разница цен ${narrow ? "сокращается" : "растёт"}. ${plus ? "Одна сторона в минусе, другая в плюсе сильнее — связка сейчас в плюсе." : "Связка сейчас в минусе."}`, plus ? "good" : "bad");
            }
            chart.draw({ lines: [{ pts: m, color: TEAL }, { pts: f, color: GOLD }], band: { lines: [{ pts: m }, { pts: f }], color: plus ? "rgba(106,235,223,.14)" : "rgba(255,107,111,.16)" }, n: 51 });
            if (t === 1 && !done) { done = true; this.result(); }
        };
    }
    result() {
        const cfg = this.cfg, s = cfg.scenarios[this.i], r = arbResult(this.legs, cfg.open, s.close, cfg.units, cfg.fee), last = this.i === cfg.scenarios.length - 1;
        const side = (v) => (this.legs[v] > 0 ? "лонг" : "шорт");
        this.results.push(r.total);
        this.root.querySelector(".mg-legs").replaceWith(h(`<div class="mg-calc">
            <p style="--i:0"><span>Мосбиржа, ${side("moex")}</span><b class="${tone(r.moex)}">${money(r.moex)}</b></p>
            <p style="--i:1"><span>Forex, ${side("forex")}</span><b class="${tone(r.forex)}">${money(r.forex)}</b></p>
            <p style="--i:2"><span>Комиссии (вход и выход × 2 площадки)</span><b class="down">${money(-r.fees)}</b></p>
            <p style="--i:3" class="sum"><span>Итог связки</span><b class="${tone(r.total)}" data-big>0 ₽</b></p>
            <p style="--i:4" class="note"><span>Разница цен: была ${fmt(spreadOf(cfg.open))} ₽, стала ${fmt(spreadOf(s.close))} ₽</span></p>
        </div>`));
        const big = this.root.querySelector("[data-big]");
        this.later(() => {
            countTo(big, r.total);
            if (r.total > 0) { this.fx.sound("coin"); this.fx.haptic("success"); this.later(() => burst(big), 250, big); }
            else { this.fx.sound("hit"); this.fx.haptic("error"); shake(big.closest(".mg-calc")); }
        }, 650, big);
        this.root.querySelector(".mg-coach").insertAdjacentElement("afterend", h(`<button class="mg-cta">${last ? "К выводу →" : "Дальше →"}</button>`));
        this.root.querySelector(".mg-cta").onclick = () => { this.tap(); if (last) this.final(); else { this.i++; this.scenario(); } };
    }
    final() {
        const f = this.cfg.final, wrongLegs = this.legs.moex < 0;
        this.frame = null;
        this.root.replaceChildren(h(`<div class="mg">
            <p class="label">Четыре сценария</p>
            <div class="mg-bars">${this.results.map((v, i) => `<p style="--i:${i}"><span>${i + 1}</span><i class="${tone(v)}" style="--w:${Math.min(100, Math.abs(v) / 20)}%"></i><b class="${tone(v)}">${money(v)}</b></p>`).join("")}</div>
            ${wrongLegs ? `<div class="mg-lesson bad"><b>Почему почти везде минус</b><p>Ты купил там, где дороже, а продал там, где дешевле. Когда разница сокращалась, это работало против тебя. Лонг — где дешевле, шорт — где дороже.</p></div>
            <button class="mg-cta" data-retry>Попробовать ещё раз</button>` : `
            <p class="mg-q">${f.q}</p>`}
            ${wrongLegs ? "" : `<div class="mg-answers">${shuffle(f.a).map((a) => `<button class="mg-btn wide" data-ok="${a === f.a[0]}">${a}</button>`).join("")}</div>
            <div class="mg-after" data-after hidden></div>`}
        </div>`));
        this.root.querySelector("[data-retry]")?.addEventListener("click", () => { this.tap(); this.results = []; this.choose(); });
        for (const b of this.root.querySelectorAll("[data-ok]")) b.onclick = () => {
            const ok = b.dataset.ok === "true", after = this.root.querySelector("[data-after]");
            if (!ok) this.ctx.mistake();
            this.tap(ok ? "coin" : "hit", ok ? "success" : "error");
            b.classList.add(ok ? "ok" : "bad");
            if (!ok) shake(b);
            for (const x of this.root.querySelectorAll("[data-ok]")) x.disabled = true;
            after.hidden = false;
            after.replaceChildren(h(`<div class="mg-lesson ${ok ? "" : "bad"}"><p>${ok ? f.ok : f.err}</p>${ok ? `<button class="mg-cta">Завершить</button>` : `<button class="mg-cta ghost">Попробовать ещё</button>`}</div>`));
            after.querySelector("button").onclick = () => (ok ? (this.tap("chest", "success"), this.ctx.done()) : this.final());
        };
    }
}

// ---- «Свопы и комиссии»: связка уже заработала на сближении цен. Ползунок ночей и тип счёта показывают, сколько
// съедают комиссии и свопы. Вопрос в конце открывается, когда игрок подержал связку и сравнил оба счёта ----
class Costs extends MiniGame {
    constructor(root, ctx) {
        super(root, ctx);
        this.cfg = LEARN.costs; this.nights = 0; this.acc = "normal"; this.maxSeen = 0; this.switched = false;
        const n = this.cfg.accounts.normal;
        this.intro({ title: "Свопы и комиссии", steps: [
            [ICON.chart, `Связка уже заработала <b class="up">+${fmt(this.cfg.gross)} ₽</b> на сближении цен. Но это ещё не твоя прибыль.`],
            [ICON.wallet, `Комиссия берётся за 4 сделки: вход и выход на двух площадках — по ${n.fee} ₽.`],
            [ICON.moon, `Каждая ночь, пока держишь связку, — <b class="down">своп ${n.swap} ₽</b> на Forex.`],
            [ICON.swap, "Двигай ползунок ночей и переключай тип счёта — смотри, что останется."],
        ], btn: "Посчитать" }, () => this.play());
    }
    play() {
        const { accounts, nights } = this.cfg;
        this.root.replaceChildren(h(`<div class="mg">
            <div class="mg-top"><span>Учебный пример · связка уже закрыта в плюс</span></div>
            <div class="mg-acc">${Object.entries(accounts).map(([id, a]) => `<button data-acc="${id}" class="${id === this.acc ? "on" : ""}"><b>${a.name}</b><span>комиссия ${a.fee} ₽ · своп ${a.swap ? `${a.swap} ₽/ночь` : "нет"}</span></button>`).join("")}</div>
            <label class="mg-slider"><span>Держу связку: <b data-n></b></span><input type="range" min="0" max="${nights}" step="1" value="${this.nights}"></label>
            <div class="mg-fall">
                <p><span>Заработок на сближении цен</span><i class="up" data-bg></i><b class="up" data-g></b></p>
                <p><span>Комиссии (4 сделки)</span><i class="down" data-bf></i><b class="down" data-f></b></p>
                <p><span>Свопы</span><i class="down" data-bs></i><b data-s></b></p>
                <p class="sum"><span>Остаётся тебе</span><i data-bn></i><b data-net></b></p>
            </div>
            ${COACH}
            <div data-quiz></div>
        </div>`));
        const q = (s) => this.root.querySelector(s), input = q("input");
        for (const b of this.root.querySelectorAll("[data-acc]")) b.onclick = () => {
            this.tap();
            this.acc = b.dataset.acc; this.switched = true;
            for (const x of this.root.querySelectorAll("[data-acc]")) x.classList.toggle("on", x === b);
            this.update();
        };
        input.oninput = () => {
            const v = Number(input.value);
            if (v !== this.nights) this.fx.haptic("light");
            this.nights = v; this.maxSeen = Math.max(this.maxSeen, v);
            this.update();
        };
        this.update();
    }
    update() {
        const cfg = this.cfg, a = cfg.accounts[this.acc], r = costsNet(cfg.gross, a.fee, a.swap, this.nights), q = (s) => this.root.querySelector(s);
        const w = (v) => `${Math.min(100, (Math.abs(v) / cfg.gross) * 100)}%`;
        const word = (n) => (n % 10 === 1 && n % 100 !== 11 ? "ночь" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "ночи" : "ночей");
        q("[data-n]").textContent = this.nights ? `${this.nights} ${word(this.nights)}` : "закрыл в тот же день";
        q("[data-g]").textContent = money(r.gross); q("[data-bg]").style.width = w(r.gross);
        q("[data-f]").textContent = money(-r.fees); q("[data-bf]").style.width = w(r.fees);
        q("[data-s]").textContent = money(r.swaps); q("[data-s]").className = tone(r.swaps); q("[data-bs]").style.width = w(r.swaps);
        const net = q("[data-net]"), bar = q("[data-bn]");
        net.textContent = money(r.net); net.className = tone(r.net);
        bar.className = tone(r.net); bar.style.width = w(r.net);
        const even = a.swap ? Math.ceil((cfg.gross - a.fee * 4) / -a.swap) : 0;
        if (r.net < 0) this.coach("Свопы съели всю прибыль — связка в минусе, хотя цены сошлись как надо.", "bad");
        else if (!this.nights) this.coach(`Закрыл в тот же день — платишь только комиссии: 4 × ${a.fee} = ${fmt(r.fees)} ₽.`, "good");
        else if (a.swap) this.coach(`Каждая ночь — ещё ${-a.swap} ₽. Через ${even} ночей от прибыли не останется ничего.`, r.net > cfg.gross / 3 ? "good" : "bad");
        else this.coach(`Свопов нет, но комиссия выше: 4 × ${a.fee} = ${fmt(r.fees)} ₽. Сколько ни держи — итог тот же.`, "good");
        if (this.maxSeen >= cfg.need && this.switched && !this.quizShown) this.quiz();
    }
    quiz() {
        const f = this.cfg.final, box = this.root.querySelector("[data-quiz]");
        this.quizShown = true;
        box.replaceChildren(h(`<div class="mg-lesson"><b>Проверь себя</b><p class="mg-q">${f.q}</p>
            <div class="mg-answers">${shuffle(f.a).map((a) => `<button class="mg-btn wide" data-ok="${a === f.a[0]}">${a}</button>`).join("")}</div><div data-after></div></div>`));
        for (const b of box.querySelectorAll("[data-ok]")) b.onclick = () => {
            const ok = b.dataset.ok === "true", after = box.querySelector("[data-after]");
            if (!ok) { this.ctx.mistake(); shake(b); }
            this.tap(ok ? "coin" : "hit", ok ? "success" : "error");
            b.classList.add(ok ? "ok" : "bad");
            for (const x of box.querySelectorAll("[data-ok]")) x.disabled = true;
            after.replaceChildren(h(`<div><p>${ok ? f.ok : f.err}</p>${ok ? '<button class="mg-cta">Завершить</button>' : '<button class="mg-cta ghost">Ещё раз</button>'}</div>`));
            after.querySelector("button").onclick = () => (ok ? (this.tap("chest", "success"), this.ctx.done()) : this.quiz());
        };
        box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
}

// ---- «Сканер»: цены четырёх активов на двух площадках меняются каждые полсекунды. Раунд 1 — игрок сам ловит
// разницу больше комиссий (нажать на строку, пока она открыта), раунд 2 — сканер подсвечивает строку и шлёт
// уведомление. В конце — сравнение: сколько поймал сам и со сканером ----
class Scanner extends MiniGame {
    constructor(root, ctx) {
        super(root, ctx);
        this.cfg = LEARN.scanner; this.res = {};
        this.intro({ title: "Сканер", steps: [
            [ICON.search, "Перед тобой цены 4 активов на Мосбирже и на Forex. Они меняются каждые полсекунды."],
            [ICON.wallet, `Выгодно, когда разница больше комиссий — <b class="up">больше ${this.cfg.fee} ₽</b> на лот.`],
            [ICON.timer, `Раунд 1 — ищешь сам: нажми на строку, как только увидишь выгодную разницу. На раунд ${this.cfg.round} секунд.`],
            [ICON.bell, "Раунд 2 — со сканером: он сам подсветит строку и пришлёт уведомление."],
        ], btn: "Начать раунд 1" }, () => this.round("hand"));
    }
    round(mode) {
        const cfg = this.cfg, scan = mode === "scan", total = cfg.windows.length;
        this.root.replaceChildren(h(`<div class="mg">
            <div class="mg-top">${this.dots(scan ? 1 : 0, 2)}<span>${scan ? "Раунд 2 · со сканером" : "Раунд 1 · ищешь сам"}</span></div>
            <div class="mg-timer"><i data-timer></i></div>
            <p class="mg-explain">Выгодно, если разница <b>больше ${cfg.fee} ₽</b>. Поймано: <b data-c>0</b> из ${total} · мимо: <b data-x>0</b></p>
            <div class="mg-scan">
                <p class="head"><span>Актив, ₽ за лот</span><span>Мосбиржа</span><span>Forex</span><span>Разница</span></p>
                ${cfg.assets.map((a, i) => `<button data-a="${i}"><span>${a.name}</span><span data-m></span><span data-f></span><b data-d></b></button>`).join("")}
            </div>
            <div class="mg-notes" data-notes></div>
            ${COACH}
        </div>`));
        const q = (s) => this.root.querySelector(s), rows = [...this.root.querySelectorAll("[data-a]")];
        const st = { caught: new Set(), missed: new Set(), wrong: 0, notified: new Set() };
        this.coach(scan ? "Сканер включён. Жди уведомления и жми на него — или на подсвеченную строку." : "Смотри на столбец «Разница». Больше 40 — жми на строку, пока не закрылась.");
        const catchIt = (open, row) => {
            if (open && !st.caught.has(open.i)) {
                st.caught.add(open.i);
                this.tap("coin", "success");
                row?.classList.add("hit"); setTimeout(() => row?.classList.remove("hit"), 400);
                q("[data-c]").textContent = st.caught.size;
                this.coach("Поймал! Разница больше комиссий — такая сделка имеет смысл.", "good");
            } else if (!open || open.asset !== Number(row?.dataset.a)) {
                st.wrong++;
                this.tap("hit", "error"); if (row) shake(row);
                q("[data-x]").textContent = st.wrong;
                this.coach("Здесь разница меньше комиссий — сделка ушла бы в минус.", "bad");
            }
        };
        for (const row of rows) row.onclick = () => catchIt(scanOpen(cfg.windows, (performance.now() - t0) / 1000, cfg.life), row);
        const t0 = performance.now();
        let lastTick = -1;
        this.frame = (now) => {
            const t = (now - t0) / 1000, open = scanOpen(cfg.windows, t, cfg.life);
            q("[data-timer]").style.width = `${Math.max(0, 1 - t / cfg.round) * 100}%`;
            if (Math.floor(t / cfg.tick) !== lastTick) { // новые цены — раз в tick секунд
                lastTick = Math.floor(t / cfg.tick);
                cfg.assets.forEach((a, i) => {
                    const m = Math.round(a.moex * (1 + (Math.random() - 0.5) * 0.002));
                    const d = open?.asset === i ? 62 + ((open.i * 17) % 45) : 5 + Math.round(Math.random() * 28);
                    const r = rows[i];
                    r.querySelector("[data-m]").textContent = fmt(m);
                    r.querySelector("[data-f]").textContent = fmt(m + d);
                    const db = r.querySelector("[data-d]");
                    db.textContent = `${d} ₽`;
                    db.className = d > cfg.fee ? "up" : "";
                    r.classList.toggle("lit", scan && open?.asset === i && !st.caught.has(open.i));
                });
            }
            // окно закрылось, а его не поймали — упущено
            cfg.windows.forEach(([at], i) => { if (t >= at + cfg.life && !st.caught.has(i) && !st.missed.has(i)) { st.missed.add(i); if (!scan) this.coach("Упустил: разница уже закрылась. Вручную за всеми ценами не уследить.", "bad"); } });
            if (scan && open && !st.notified.has(open.i)) { // уведомление сканера
                st.notified.add(open.i);
                const a = cfg.assets[open.asset], note = h(`<button class="mg-note">🔔 <b>${a.name}</b>: разница больше ${cfg.fee} ₽ — проверь</button>`);
                note.onclick = () => { catchIt(open, rows[open.asset]); note.remove(); }; // уведомление — про своё окно: засчитывается, пока видно
                q("[data-notes]").prepend(note);
                this.fx.sound("count"); this.fx.haptic("medium");
                this.later(() => note.remove(), (cfg.windows[open.i][0] + cfg.life - t) * 1000); // исчезает вместе с выгодной разницей
            }
            if (t >= cfg.round) { this.frame = null; this.end(mode, st); }
        };
    }
    end(mode, st) {
        const total = this.cfg.windows.length;
        this.res[mode] = { caught: st.caught.size, wrong: st.wrong };
        if (mode === "hand") {
            this.root.querySelector(".mg-notes").insertAdjacentElement("afterend", h(`<div class="mg-result ${st.caught.size >= total ? "up" : "down"}">
                <p class="label">Раунд 1 · вручную</p><b class="mg-big">${st.caught.size} из ${total}</b>
                <p>${st.caught.size >= total ? "Отлично! Но представь, что активов не 4, а 40, и смотреть надо весь день." : "Цены меняются быстрее, чем успеваешь их сравнить. А активов на деле не 4, а десятки."}</p>
                <button class="mg-cta">Включить сканер →</button></div>`));
            this.root.querySelector(".mg-result .mg-cta").onclick = () => { this.tap("go", "medium"); this.round("scan"); };
            return;
        }
        const scan = this.res.scan, hand = this.res.hand || { caught: 0 };
        this.root.replaceChildren(h(`<div class="mg">
            <h2 class="mg-h">Сам и со сканером</h2>
            <div class="mg-bars">
                <p style="--i:0"><span>Вручную</span><i class="down" style="--w:${(hand.caught / total) * 100}%"></i><b>${hand.caught} из ${total}</b></p>
                <p style="--i:1"><span>Сканер</span><i class="up" style="--w:${(scan.caught / total) * 100}%"></i><b>${scan.caught} из ${total}</b></p>
            </div>
            <div class="mg-lesson"><b>Что запомнить</b><p>Сканер следит за всеми ценами сразу и экономит часы ручной работы. Но он только находит расхождение: проверить комиссии, свопы и риск и решить, входить ли, — твоя работа. Прибыль он не гарантирует.</p></div>
            <button class="mg-cta">Завершить</button></div>`));
        this.root.querySelector(".mg-cta").onclick = () => { this.tap("chest", "success"); this.ctx.done(); };
    }
}

export const GAMES = { longshort: LongShort, lever: Lever, arb: Arb, costs: Costs, scanner: Scanner };
