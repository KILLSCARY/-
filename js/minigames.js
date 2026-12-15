// Мини-игры «Тренажёра» (js/learn.js): «Лонг и шорт», «Плечо», «Арбитраж». Плоские (HTML + canvas), без 3D —
// лёгкие для слабых телефонов. Цены идут по сценариям LEARN (config.js), расчёты — js/trade-math.mjs.
// Каждая игра: new Game(root, ctx) рисует себя в root; ctx.done() — пройдена, ctx.mistake() — ошибка в выборе,
// ctx.fx — звук и вибрация. Для новичка: перед игрой экран «Как играть», по ходу — подсказки Гориллы о том, что
// сейчас происходит с позицией, после — разбор с итогом.
import { deckScreen, drawCartridge, pixelArt } from "./cartridge-art.js";
import { FramePacer } from "./frame-timing.js";
import { LEARN } from "./config.js";
import { pnl, priceAt, leverCrossing, leverState, LEVER_LEVELS, arbResult, spreadOf, costsNet, scanOpen } from "./trade-math.mjs";

const fmt = (n) => Math.round(n).toLocaleString("ru-RU").replace(/\s/g, " ");
const money = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))} ₽`;
const tone = (n) => (n > 0 ? "up" : n < 0 ? "down" : "");
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const UP = "#35e39b", DOWN = "#ff6b6f", TEAL = "#6aebdf", GOLD = "#f2c94c";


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
        if (window.ResizeObserver) {
            this.observer = new ResizeObserver(([{ contentRect }]) => {
                const { width, height } = contentRect;
                if (!width || !height || (width === this.W && height === this.H)) return;
                this.W = width; this.H = height;
                if (this.view) this.draw(this.view);
            });
            this.observer.observe(canvas);
        }
    }
    draw(view) {
        this.view = view;
        const { lines, entry = null, marks = [], band = null, n = 0 } = view;
        const c = this.c, x = this.x, dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = this.W, H = this.H;
        if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
        x.setTransform(dpr, 0, 0, dpr, 0, 0);
        x.clearRect(0, 0, W, H);
        const hard = view.range ?? [...lines.flatMap((l) => l.pts), ...(entry ? [entry.price] : []), ...marks.map((m) => m.price)];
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
            x.fillStyle = `${l.color}${Math.round((reducedMotion.matches ? 0 : 1 - pulse) * 90).toString(16).padStart(2, "0")}`;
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

class MiniGame {
    constructor(root, ctx) {
        this.root = root; this.ctx = ctx; this.fx = ctx.fx || { sound() {}, haptic() {} };
        this.timers = [];
        this.pacer = new FramePacer();
        this.hiddenAt = document.hidden ? performance.now() : null;
        this.pausedMs = 0;
        this.loop = (timestamp) => {
            this.raf = null;
            if (this.off || !this._frame || this.hiddenAt !== null) return;
            this.raf = requestAnimationFrame(this.loop);
            if (this.pacer.ready(timestamp, 1000 / (this.ctx.fps?.() || 60))) this._frame(this.now(timestamp));
        };
        this.visibility = () => {
            if (document.hidden && this.hiddenAt === null) {
                this.hiddenAt = performance.now();
                this.schedule();
            } else if (!document.hidden && this.hiddenAt !== null) {
                this.pausedMs += performance.now() - this.hiddenAt;
                this.hiddenAt = null;
                this.schedule();
            }
        };
        document.addEventListener("visibilitychange", this.visibility);
    }
    now(timestamp = performance.now()) { return (this.hiddenAt ?? timestamp) - this.pausedMs; }
    schedule() {
        if (this.raf != null) cancelAnimationFrame(this.raf);
        this.raf = null;
        this.pacer.reset();
        if (this._frame && !this.off && this.hiddenAt === null) this.raf = requestAnimationFrame(this.loop);
    }
    set frame(f) { this._frame = f; this.schedule(); }
    makeChart(canvas) {
        this.chart?.observer?.disconnect();
        this.chart = new Chart(canvas, this.ctx.low);
        return this.chart;
    }
    // отложенный эффект: не сработает, если игра закрыта или элемент уже убран с экрана
    later(fn, ms, el) { this.timers.push(setTimeout(() => { if (!this.off && (!el || el.isConnected)) fn(); }, ms)); }
    stop() {
        this.off = true;
        this.frame = null;
        document.removeEventListener("visibilitychange", this.visibility);
        this.chart?.observer?.disconnect();
        this.timers.forEach(clearTimeout);
    }
    show(el) {
        this.root.replaceChildren(el);
        this.ctx.onPage?.();
    }
    tap(sound = "swipe", kind = "light") { this.fx.sound(sound); this.fx.haptic(kind); }
    tradeFeedback(value) {
        if (value > 0) this.tap("coin", "success");
        if (value < 0) this.tap("hit", "error");
    }
    intro({ title, steps, brief, btn = "Понятно, играем" }, go) {
        this.frame = null;
        const rules = `<ol class="mg-how">${steps.map(([ico, text], i) => `<li style="--i:${i}"><span>${ico}</span><p>${text}</p></li>`).join("")}</ol>`;
        this.show(h(`<div class="mg mg-intro${brief ? " game-panel" : ""}">
            ${deckScreen(`<div class="lcd-meta">Как играть</div>
                <div class="mg-cover"><h2>${this.ctx.cartridge?.sub ?? title}</h2>${this.ctx.cartridge ? pixelArt : ""}</div>
                ${brief ? `<p class="panel-note">${brief}</p>` : ""}`)}
            ${brief ? "" : rules}<button class="mg-cta">${btn}</button>
            ${brief ? `<details class="lever-history"><summary>Правила игры</summary>${rules}</details>` : ""}</div>`));
        if (this.ctx.cartridge) drawCartridge(this.root.querySelector(".cartridge-pixels"), this.ctx.cartridge.id, true);
        this.root.querySelector(".mg-cta").onclick = () => { this.tap("go", "medium"); go(); };
    }
    question(f, extra = "") {
        this.show(h(`<div class="mg game-panel panel-quiz">
            ${deckScreen(`<h2>${f.q}</h2>`)}
            <div class="mg-answers">${shuffle(f.a).map(a => `<button class="mg-btn wide" data-ok="${a === f.a[0]}">${a}</button>`).join("")}</div>
            <button class="mg-cta" data-continue disabled>Выбери ответ</button>
            <p class="panel-note" role="status"></p>${extra}
        </div>`));
        const buttons = [...this.root.querySelectorAll("[data-ok]")], action = this.root.querySelector("[data-continue]");
        const note = this.root.querySelector(".panel-note");
        for (const b of buttons) b.onclick = () => {
            const ok = b.dataset.ok === "true";
            if (!ok) this.ctx.mistake();
            this.tap(ok ? "coin" : "hit", ok ? "success" : "error");
            for (const choice of buttons) choice.disabled = true;
            b.classList.add(ok ? "ok" : "bad");
            note.textContent = ok ? f.ok : f.err;
            action.textContent = ok ? "Завершить" : "Ещё попытка";
            action.disabled = false;
            action.onclick = () => {
                if (ok) { this.tap("chest", "success"); this.ctx.done(); return; }
                this.tap();
                for (const choice of buttons) { choice.disabled = false; choice.classList.remove("bad"); }
                action.disabled = true; action.textContent = "Выбери ответ"; note.textContent = "";
            };
        };
    }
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

// ---- «Лонг и шорт»: три сделки по 100 000 учебных ₽. Направление выбирает игрок — исход он не знает заранее ----
class LongShort extends MiniGame {
    constructor(root, ctx) {
        super(root, ctx);
        this.cfg = LEARN.longshort; this.i = 0; this.results = [];
        const swing = Math.max(...this.cfg.rounds.flatMap(r => r.path.map(([, change]) => Math.abs(change)))) + this.cfg.wobble;
        this.range = [this.cfg.start * (1 - swing), this.cfg.start * (1 + swing)];
        this.intro({ title: "Лонг и шорт", brief: "Выбери рост или падение цены золота. Закрой сделку кнопкой или дождись конца раунда.", steps: [
            [ICON.chart, "Перед тобой график золота. У тебя 100 000 учебных рублей."],
            [ICON.up, "<b class=\"up\">BUY — лонг</b>: плюс, если цена <b class=\"up\">вырастет</b>, минус — если упадёт."],
            [ICON.down, "<b class=\"down\">SELL — шорт</b>: плюс, если цена <b class=\"down\">упадёт</b>, минус — если вырастет."],
            [ICON.timer, "Закрой сделку, когда захочешь. Через 9 секунд она закроется сама."],
        ] }, () => this.round());
    }
    round() {
        const cfg = this.cfg;
        this.pts = history(cfg.start, 24, this.i + 1);
        this.from = this.pts.length - 1;
        this.dir = 0;
        this.price = cfg.start;
        this.show(h(`<div class="mg game-panel trade-panel">
            ${deckScreen(`<div class="panel-heading"><span>Золото · сделка ${this.i + 1} из ${cfg.rounds.length}</span><b data-price>${fmt(cfg.start)} ₽</b></div>
            <canvas class="mg-chart" role="img" aria-label="Цена золота"></canvas>
            <div class="mg-timer"><i data-timer></i></div>
            <div class="panel-value"><span data-side>Результат сделки</span><b data-pl>0 ₽</b></div>`)}
            <div class="panel-actions trade-actions">
                <button class="mg-trade buy"><b>▲ Лонг</b><span>жду роста</span></button>
                <button class="mg-trade sell"><b>▼ Шорт</b><span>жду падения</span></button>
                <button class="mg-cta" data-close hidden>Закрыть сделку</button>
                <button class="mg-cta" data-next hidden>${this.i + 1 === cfg.rounds.length ? "К итогам" : "Следующая сделка"}</button>
            </div>
            <p class="panel-note" role="status">На сделку ${fmt(cfg.sum)} ₽. Выбери, вырастет цена золота или упадёт.</p>
        </div>`));
        const q = s => this.root.querySelector(s);
        this.quote = q("[data-price]"); this.profit = q("[data-pl]"); this.timer = q("[data-timer]");
        this.makeChart(q("canvas"));
        this.chart.draw(this.view());
        q(".buy").onclick = () => this.open(1);
        q(".sell").onclick = () => this.open(-1);
        q("[data-close]").onclick = () => { this.tap(); this.finish(true); };
        q("[data-next]").onclick = () => {
            this.tap();
            if (++this.i === cfg.rounds.length) this.summary(); else this.round();
        };
    }
    view() {
        return { lines: [{ pts: this.pts, color: TEAL, fill: true }], n: this.from + 1 + 60, range: this.range,
            entry: this.dir ? { price: this.cfg.start, from: this.from, dir: this.dir, label: "Вход" } : null };
    }
    open(dir) {
        const cfg = this.cfg, r = cfg.rounds[this.i], q = s => this.root.querySelector(s);
        this.tap("go", "medium");
        this.dir = dir;
        q(".buy").hidden = q(".sell").hidden = true;
        q("[data-close]").hidden = false;
        q("[data-side]").textContent = dir > 0 ? "Лонг · результат" : "Шорт · результат";
        q(".panel-note").textContent = `Вход по ${fmt(cfg.start)} ₽. ${dir > 0 ? "Чем выше цена выхода, тем больше заработаешь." : "Чем ниже цена выхода, тем больше заработаешь."} Закрой сам или дождись таймера.`;
        const t0 = this.now();
        this.frame = now => {
            const t = Math.min(1, (now - t0) / (cfg.time * 1000));
            this.price = priceAt(r.path, cfg.start, t, cfg.wobble, true);
            // Равные отрезки времени занимают одинаковую ширину при любой частоте кадров.
            const sample = Math.floor(t * 60);
            for (let i = this.pts.length - this.from; i <= sample; i++) this.pts.push(priceAt(r.path, cfg.start, i / 60, cfg.wobble, true));
            const view = this.view();
            if (t * 60 > sample) view.lines[0].pts = [...this.pts, this.price];
            const pl = pnl(dir, cfg.sum, cfg.start, this.price);
            this.quote.textContent = `${fmt(this.price)} ₽`;
            this.profit.textContent = money(pl); this.profit.className = tone(pl);
            this.timer.style.width = `${(1 - t) * 100}%`;
            this.chart.draw(view);
            if (t === 1) this.finish(false);
        };
    }
    finish(early) {
        this.frame = null;
        const cfg = this.cfg, dir = this.dir, pl = pnl(dir, cfg.sum, cfg.start, this.price);
        this.results.push(pl);
        const units = cfg.sum / cfg.start, difference = Math.abs(this.price - cfg.start);
        const move = this.price > cfg.start ? "подорожала" : "подешевела";
        const why = difference ? `Единица золота ${move} на ${fmt(difference)} ₽. ${dir > 0 ? "В лонге" : "В шорте"} это ${pl > 0 ? "прибыль" : "убыток"}: ${fmt(units)} × ${fmt(difference)} = ${fmt(Math.abs(pl))} ₽.`
            : "Цена выхода равна цене входа. Результат — 0 ₽.";
        this.root.querySelector(".panel-note").textContent = `${early ? "Ты закрыл сделку" : "Время вышло"}. Вход ${fmt(cfg.start)} ₽, выход ${fmt(this.price)} ₽. ${why}`;
        this.root.querySelector("[data-close]").hidden = true;
        this.root.querySelector("[data-next]").hidden = false;
        const perUnit = dir * (this.price - cfg.start);
        this.root.querySelector("[data-side]").textContent = `${fmt(units)} ед. × ${money(perUnit)}`;
        this.tradeFeedback(pl);
    }
    summary() {
        const total = this.results.reduce((a, b) => a + b, 0);
        this.show(h(`<div class="mg game-panel">
            ${deckScreen(`<h2>Три сделки вместе</h2><div class="arb-ledger">${this.results.map((v,i) => `<p><span>Сделка ${i + 1}</span><b class="${tone(v)}">${money(v)}</b></p>`).join("")}</div>
            <div class="panel-value"><span>Общий итог</span><b class="${tone(total)}">${money(total)}</b></div>`)}
            <button class="mg-cta">Завершить</button>
            <p class="panel-note">Итог — сумма трёх результатов. Прибыль прибавляется к счёту, убыток вычитается.</p></div>`));
        this.root.querySelector(".mg-cta").onclick = () => { this.tap("chest", "success"); this.ctx.done(); };
    }
}

// ---- «Плечо»: свои 10 000 ₽, лонг. Один и тот же путь цены с разным плечом — разный итог, а с большим плечом
// брокер закрывает позицию до того, как цена вернулась ----
class Lever extends MiniGame {
    constructor(root, ctx) {
        super(root, ctx);
        this.cfg = LEARN.lever; this.tried = new Map(); this.lev = 5; this.samples = 90;
        const call = LEVER_LEVELS.call * 100, stop = LEVER_LEVELS.stop * 100;
        this.intro({ title: "Кредитное плечо", steps: [
            [ICON.wallet, `У тебя ${fmt(this.cfg.capital)} учебных рублей — это залог.`],
            [ICON.times, "Плечо умножает сделку: ×10 — сделка на 100 000 ₽. <b class=\"up\">Прибыль</b> и <b class=\"down\">убыток</b> тоже ×10."],
            [ICON.warn, `Потерял ${call}% залога — <b class="warn">маржин-колл</b>: брокер просит довнести деньги.`],
            [ICON.stop, `Потерял ${stop}% — <b class="down">ликвидация</b>: брокер сам закрывает сделку.`],
        ], btn: "Попробовать" }, () => this.build());
    }
    levels(lev) { // где по цене сработают маржин-колл и ликвидация для этого плеча
        const s = this.cfg.start;
        return { call: Math.round(s * (1 - LEVER_LEVELS.call / lev)), stop: Math.round(s * (1 - LEVER_LEVELS.stop / lev)) };
    }
    marks(lev) {
        const l = this.levels(lev);
        return [{ price: l.call, color: GOLD, label: "маржин-колл" }, { price: l.stop, color: DOWN, label: "ликвидация" }];
    }
    build() {
        const cfg = this.cfg;
        this.past = history(cfg.start, 18, 4);
        this.range = cfg.path.map(([, ret]) => Math.round(cfg.start * (1 + ret)));
        this.show(h(`<div class="mg lever">
            <div class="lever-caption"><strong>Выбери плечо</strong><span>Залог <b>${fmt(cfg.capital)} ₽</b></span></div>
            <div class="mg-chips" role="group" aria-label="Плечо сделки">${cfg.levs.map(l => `<button data-l="${l}">×${l}</button>`).join("")}</div>
            ${deckScreen(`<p class="lever-position"><span data-market></span><strong data-position></strong></p>
                <div class="mg-chart-wrap"><canvas class="mg-chart" role="img" aria-label="Цена золота в учебных рублях"></canvas></div>
                <div class="lever-readouts"><div><span>Результат сделки</span><b data-pl></b></div><div><span>Твои деньги</span><b data-eq></b></div></div>`)}
            <div class="lever-actions"><button class="mg-cta" data-go>Открыть лонг</button><button class="mg-cta ghost" data-end disabled aria-describedby="lever-goal">Завершить</button></div>
            <div class="lever-note" role="status"><b data-title></b><p data-ex></p></div>
            <p class="lever-goal" id="lever-goal" data-goal></p>
            <details class="lever-history" hidden><summary>Сравнить попытки</summary><div class="mg-bars" data-table></div></details>
        </div>`));
        const q = s => this.root.querySelector(s);
        this.chips = [...this.root.querySelectorAll("[data-l]")];
        this.market = q("[data-market]");
        this.position = q("[data-position]");
        this.result = q("[data-pl]");
        this.equity = q("[data-eq]");
        this.title = q("[data-title]");
        this.detail = q("[data-ex]");
        this.action = q("[data-go]");
        this.finish = q("[data-end]");
        this.goal = q("[data-goal]");
        this.makeChart(q("canvas"));
        for (const chip of this.chips) chip.onclick = () => {
            this.tap();
            this.pick(Number(chip.dataset.l));
        };
        this.action.onclick = () => {
            if (this.running) return;
            if (this.action.hasAttribute("data-again")) {
                this.tap();
                this.pick(this.lev);
                this.chips.find(chip => chip.getAttribute("aria-pressed") === "true")?.focus({ preventScroll: true });
            } else this.run();
        };
        this.finish.onclick = () => { this.tap("chest", "success"); this.ctx.done(); };
        this.pick(this.lev);
    }
    note(title, detail) {
        this.title.textContent = title;
        this.detail.textContent = detail;
    }
    pick(lev) {
        this.lev = lev;
        this.running = false;
        const cfg = this.cfg, size = cfg.capital * lev;
        this.market.textContent = "Покупка золота";
        this.position.textContent = `${fmt(size)} ₽`;
        this.action.removeAttribute("data-again");
        this.action.classList.remove("ghost");
        this.finish.classList.add("ghost");
        this.action.textContent = "Открыть лонг";
        for (const chip of this.chips) {
            const l = Number(chip.dataset.l);
            chip.classList.toggle("on", l === lev);
            chip.classList.toggle("tried", this.tried.has(l));
            chip.setAttribute("aria-pressed", String(l === lev));
            chip.disabled = false;
        }
        this.note(`${fmt(cfg.capital)} ₽ × ${lev} = ${fmt(size)} ₽`, `Ты покупаешь в расчёте на рост. Если золото подешевеет на 1%, ты потеряешь ${fmt(size * 0.01)} ₽.`);
        this.readout(0, cfg.capital);
        const floor = Math.min(...this.range);
        this.levelMarks = this.marks(lev).filter(mark => mark.price >= floor);
        this.draw(this.past, false);
        this.finish.disabled = !this.progress();
    }
    progress() {
        const need = this.cfg.need, count = this.tried.size;
        const big = [...this.tried.keys()].some(l => l >= 10);
        this.goal.textContent = count >= need && big ? "Можно завершить игру или сравнить ещё одну сделку."
            : `Испытано ${count} из ${need}. ${count >= need ? "Осталось попробовать ×10 или ×20." : "Сравни три разных плеча, одно из них — ×10 или ×20."}`;
        return count >= need && big;
    }
    readout(pl, equity) {
        this.result.textContent = money(pl);
        this.result.className = tone(pl);
        this.equity.textContent = `${fmt(equity)} ₽`;
    }
    draw(pts, live, stopped = false) {
        this.chart.draw({ lines: [{ pts, color: stopped ? DOWN : TEAL, fill: true }],
            range: this.range, n: this.past.length + this.samples, marks: this.levelMarks,
            entry: live ? { price: this.cfg.start, from: this.past.length - 1, dir: 1, label: "Вход" } : null });
    }
    run() {
        this.tap("go", "medium");
        const cfg = this.cfg, lev = this.lev;
        const callAt = leverCrossing(cfg.path, LEVER_LEVELS.call / lev);
        const stopAt = leverCrossing(cfg.path, LEVER_LEVELS.stop / lev);
        const t0 = this.now(), points = this.past.slice();
        let sampled = 0, called = false;
        this.running = true;
        this.finish.disabled = true;
        for (const chip of this.chips) chip.disabled = true;
        this.action.setAttribute("aria-disabled", "true");
        this.action.textContent = "Сделка открыта";
        this.note("Следи за ценой золота", "Выше цены входа у тебя прибыль, ниже — убыток. Их размер зависит от выбранного плеча.");
        this.frame = now => {
            const t = Math.min((now - t0) / (cfg.time * 1000), stopAt ?? 1);
            const stopped = stopAt !== null && t >= stopAt;
            const price = stopped ? this.levels(lev).stop : priceAt(cfg.path, cfg.start, t, 0, true);
            while ((sampled + 1) / this.samples <= t) {
                sampled++;
                points.push(priceAt(cfg.path, cfg.start, sampled / this.samples, 0, true));
            }
            const state = leverState(cfg.capital, lev, stopped ? -LEVER_LEVELS.stop / lev : price / cfg.start - 1);
            this.readout(state.pl, state.equity);
            this.draw(t === sampled / this.samples ? points : [...points, price], true, stopped);
            if (!called && callAt !== null && t >= callAt) {
                called = true;
                if (!stopped) {
                    this.fx.sound("count"); this.fx.haptic("warning");
                    this.note("Маржин-колл", `Убыток достиг ${fmt(cfg.capital * LEVER_LEVELS.call)} ₽. В этой игре это предупреждение брокера. Сделка пока открыта.`);
                }
            }
            if (stopped || t >= 1) this.end(state, price, called, stopped);
        };
    }
    end(state, price, called, stopped) {
        this.frame = null;
        this.running = false;
        const { capital, start } = this.cfg, lev = this.lev, size = capital * lev;
        const change = (Math.abs(price / start - 1) * 100).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
        const verb = price < start ? "подешевело" : "подорожало";
        this.market.textContent = state.pl < 0 ? "Убыток" : "Прибыль";
        this.position.textContent = `${change}% × ${fmt(size)} = ${fmt(Math.abs(state.pl))} ₽`;
        const reason = stopped ? `Потеряно ${LEVER_LEVELS.stop * 100}% залога, поэтому брокер закрыл сделку.`
            : called ? "После предупреждения цена успела восстановиться до конца сделки." : `Столько ${state.pl < 0 ? "ты потерял" : "ты заработал"} за сделку.`;
        this.note(stopped ? "Ликвидация · сделка закрыта" : "Сделка завершена", `Золото ${verb} на ${change}%. ${change}% от ${fmt(size)} ₽ — это ${fmt(Math.abs(state.pl))} ₽. ${reason}`);
        this.tried.set(lev, { ...state, called, stopped });
        const enough = this.progress();
        this.action.removeAttribute("aria-disabled");
        this.action.setAttribute("data-again", "");
        this.action.classList.toggle("ghost", enough);
        this.action.textContent = "Другое плечо";
        this.finish.disabled = !enough;
        this.finish.classList.toggle("ghost", !enough);
        for (const chip of this.chips) {
            chip.disabled = false;
            chip.classList.toggle("tried", this.tried.has(Number(chip.dataset.l)));
        }
        const history = this.root.querySelector(".lever-history");
        history.hidden = false;
        history.querySelector("[data-table]").innerHTML = [...this.tried].sort(([a], [b]) => a - b)
            .map(([l, r]) => `<p><span>×${l}</span><b class="${tone(r.pl)}">${money(r.pl)}</b><em>${r.stopped ? "Ликвидация" : r.called ? "Был маржин-колл" : "До конца сделки"}</em></p>`).join("");
        if (state.pl < 0) { this.fx.sound("hit"); this.fx.haptic("error"); }
    }
}

// ---- «Арбитраж»: золото на Мосбирже дешевле, чем на Forex. Игрок выбирает, где лонг (короче — где покупает),
// на другой площадке — шорт; потом четыре сценария движения цен с живым расчётом обеих ног ----
class Arb extends MiniGame {
    constructor(root, ctx) {
        super(root, ctx);
        this.cfg = LEARN.arb; this.i = 0; this.legs = null; this.results = [];
        this.range = [...Object.values(this.cfg.open), ...this.cfg.scenarios.flatMap(s => Object.values(s.close))];
        this.intro({ title: "Арбитраж", brief: "Сравни цену золота на двух площадках и выбери, где купить. Проследи за разницей цен в четырёх сценариях.", steps: [
            [ICON.gold, "Одно и то же золото торгуют на двух площадках: на Мосбирже (биржа) и на Forex (валютный рынок вне биржи, через брокера). Цены немного разные."],
            [ICON.swap, "Покупаешь там, где <b class=\"up\">дешевле</b> (лонг), продаёшь там, где <b class=\"warn\">дороже</b> (шорт)."],
            [ICON.pinch, "Цены сблизились сильнее, чем съели комиссии, — <b class=\"up\">плюс</b>. Разошлись — <b class=\"down\">минус</b>. Сходятся они не всегда."],
        ] }, () => this.choose());
    }
    choose() {
        const cfg = this.cfg;
        this.i = 0; this.results = []; this.legs = null;
        this.show(h(`<div class="mg game-panel arb-panel">
            ${deckScreen(`<div class="panel-heading"><span data-stage>Где купить золото?</span><b>${cfg.units} единиц</b></div>
                <div class="arb-venues">${Object.entries(cfg.open).map(([v, price]) => `<button data-v="${v}" aria-pressed="false"><span>${v === "moex" ? "Мосбиржа" : "Forex"} <i data-leg></i></span><b>${fmt(price)} ₽</b></button>`).join("")}</div>
                <canvas class="mg-chart" role="img" aria-label="Цены золота на Мосбирже и Forex"></canvas>
                <div class="panel-value"><span data-equation>Итог с комиссией</span><b data-total>—</b></div>`)}
            <button class="mg-cta" data-go disabled>Открыть связку</button>
            <p class="panel-note" role="status">Нажми на площадку, где хочешь купить золото. На второй площадке ты откроешь шорт.</p>
            <div class="arb-ledger"><p><span>Мосбиржа</span><b>—</b></p><p><span>Forex</span><b>—</b></p>
                <p><span>Комиссия · 4 × ${fmt(cfg.fee)} ₽</span><b class="down">${money(-4 * cfg.fee)}</b></p></div>
        </div>`));
        const q = s => this.root.querySelector(s);
        this.venues = [...this.root.querySelectorAll("[data-v]")];
        this.action = q("[data-go]"); this.net = q("[data-total]"); this.note = q(".panel-note");
        this.ledger = q(".arb-ledger"); this.stage = q("[data-stage]");
        this.makeChart(q("canvas"));
        this.drawVenues([cfg.open.moex, cfg.open.moex], [cfg.open.forex, cfg.open.forex]);
        for (const b of this.venues) b.onclick = () => {
            this.tap();
            this.legs = b.dataset.v === "moex" ? { moex: 1, forex: -1 } : { moex: -1, forex: 1 };
            for (const v of this.venues) {
                const buy = this.legs[v.dataset.v] === 1;
                v.setAttribute("aria-pressed", String(buy));
                v.querySelector("[data-leg]").textContent = buy ? "лонг" : "шорт";
            }
            this.note.textContent = this.legs.moex === 1 ? "Покупаешь дешевле, продаёшь дороже. При сближении цен связка заработает до вычета комиссии." : "Ты покупаешь дороже и продаёшь дешевле. Посмотри, что произойдёт при сближении цен.";
            this.action.disabled = false;
        };
        this.action.onclick = () => {
            if (this.legs.moex < 0) this.ctx.mistake();
            this.tap("go", "medium");
            this.scenario();
        };
    }
    drawVenues(m, f) {
        const lines = [{ pts: m, color: TEAL }, { pts: f, color: GOLD }];
        this.chart.draw({ lines, range: this.range, band: { lines, color: "rgba(106,235,223,.14)" }, n: 51 });
    }
    scenario() {
        const cfg = this.cfg, s = cfg.scenarios[this.i], open = cfg.open;
        this.action.disabled = true; this.action.textContent = "Сделки открыты";
        this.root.querySelector("[data-equation]").textContent = "Итог с комиссией";
        const labels = this.ledger.querySelectorAll("span");
        labels[0].textContent = "Мосбиржа"; labels[1].textContent = "Forex";
        const amounts = [...this.ledger.querySelectorAll("b")], quotes = this.venues.map(b => b.querySelector("b"));
        for (const b of this.venues) b.disabled = true;
        this.stage.textContent = `Сценарий ${this.i + 1} из ${cfg.scenarios.length}`;
        this.note.textContent = `${s.name}. Следи за расстоянием между линиями.`;
        const m = [open.moex], f = [open.forex];
        const quote = (a, b, t, k) => Math.round(a + (b - a) * t + Math.sin(Math.PI * t) * Math.sin(t * k) * 18);
        const update = t => {
            const tick = Math.floor(t * 50);
            for (let i = m.length; i <= tick; i++) {
                m.push(quote(open.moex, s.close.moex, i / 50, 23));
                f.push(quote(open.forex, s.close.forex, i / 50, 31));
            }
            const pm = quote(open.moex, s.close.moex, t, 23), pf = quote(open.forex, s.close.forex, t, 31);
            const r = arbResult(this.legs, open, { moex: pm, forex: pf }, cfg.units, cfg.fee);
            quotes[0].textContent = `${fmt(pm)} ₽`; quotes[1].textContent = `${fmt(pf)} ₽`;
            for (const [i, value] of [r.moex, r.forex, -r.fees].entries()) {
                amounts[i].textContent = money(value); amounts[i].className = tone(value);
            }
            this.net.textContent = money(r.total); this.net.className = tone(r.total);
            this.drawVenues(t * 50 > tick ? [...m, pm] : m, t * 50 > tick ? [...f, pf] : f);
            if (t === 1) this.result(r);
        };
        update(0);
        const t0 = this.now();
        this.frame = now => update(Math.min(1, (now - t0) / (cfg.time * 1000)));
    }
    result(r) {
        this.frame = null;
        this.results.push(r.total);
        this.tradeFeedback(r.total);
        const cfg = this.cfg, s = cfg.scenarios[this.i];
        this.root.querySelector("[data-equation]").textContent = `${fmt(r.moex)} ${r.forex < 0 ? "−" : "+"} ${fmt(Math.abs(r.forex))} − ${fmt(r.fees)}`;
        this.note.textContent = `Разница цен была ${fmt(spreadOf(cfg.open))} ₽, стала ${fmt(spreadOf(s.close))} ₽. Складываем результаты двух площадок и вычитаем комиссию.`;
        const labels = this.ledger.querySelectorAll("span");
        ["moex", "forex"].forEach((v, i) => {
            const diff = this.legs[v] * (s.close[v] - cfg.open[v]);
            labels[i].textContent = `${i ? "Forex" : "Мосбиржа"}, ${this.legs[v] > 0 ? "лонг" : "шорт"} · ${fmt(diff)} × ${cfg.units}`;
        });
        this.action.disabled = false;
        const last = this.i + 1 === cfg.scenarios.length;
        this.action.textContent = last ? "К выводу" : "Следующий сценарий";
        this.action.onclick = () => { this.tap(); if (last) this.final(); else { this.i++; this.scenario(); } };
    }
    final() {
        const history = `<details class="lever-history"><summary>Итоги четырёх сценариев</summary><div class="arb-ledger">${this.results.map((v,i) => `<p><span>${this.cfg.scenarios[i].name}</span><b class="${tone(v)}">${money(v)}</b></p>`).join("")}</div></details>`;
        if (this.legs.moex === 1) { this.question(this.cfg.final, history); return; }
        this.show(h(`<div class="mg game-panel">${deckScreen(`<h2>Почему связка теряла деньги?</h2><p>Ты купил дороже и продал дешевле. Когда цены сближались, эта разница работала против тебя.</p>`)}
            <button class="mg-cta" data-retry>Выбрать площадки заново</button>${history}</div>`));
        this.root.querySelector("[data-retry]").onclick = () => { this.tap(); this.choose(); };
    }
}

// ---- «Свопы и комиссии»: связка уже заработала на сближении цен. Ползунок ночей и тип счёта показывают, сколько
// съедают комиссии и свопы. Вопрос в конце открывается, когда игрок подержал связку и сравнил оба счёта ----
class Costs extends MiniGame {
    constructor(root, ctx) {
        super(root, ctx);
        this.cfg = LEARN.costs; this.nights = 0; this.acc = "normal"; this.maxSeen = 0; this.switched = false;
        const n = this.cfg.accounts.normal;
        this.intro({ title: "Свопы и комиссии", brief: "Сравни два счёта. Меняй число ночей и смотри, сколько останется после всех списаний.", steps: [
            [ICON.chart, `Связка уже заработала <b class="up">+${fmt(this.cfg.gross)} ₽</b> на сближении цен. Но это ещё не твоя прибыль.`],
            [ICON.wallet, `Комиссия берётся за 4 сделки: вход и выход на двух площадках — по ${n.fee} ₽.`],
            [ICON.moon, `Каждая ночь, пока держишь связку, — <b class="down">своп ${n.swap} ₽</b> на Forex.`],
            [ICON.swap, "Двигай ползунок ночей и переключай тип счёта — смотри, что останется."],
        ], btn: "Посчитать" }, () => this.play());
    }
    play() {
        const cfg = this.cfg;
        this.show(h(`<div class="mg game-panel costs-panel">
            <div class="mg-acc" role="group" aria-label="Тип счёта">${Object.entries(cfg.accounts).map(([id, a]) => `<button data-acc="${id}" aria-label="${a.name}">${id === "noswap" ? "Без свопов" : a.name}</button>`).join("")}</div>
            ${deckScreen(`<div class="cost-lines mg-fall">
                <p><span>До расходов</span><i class="up" data-bg></i><b class="up" data-g></b></p>
                <p><span data-fee-label></span><i class="down" data-bf></i><b class="down" data-f></b></p>
                <p><span data-swap-label></span><i class="down" data-bs></i><b data-s></b></p>
                <p class="sum"><span>Твой итог</span><i data-bn></i><b data-net></b></p>
            </div>`)}
            <div class="cost-nights"><div class="panel-heading"><label for="cost-nights">Ночей в сделке</label><b data-n></b></div>
                <div class="deck-controls nights-controls"><div class="deck-arrows"><button data-prev-night aria-label="На одну ночь меньше">◀</button></div>
                    <input id="cost-nights" type="range" min="0" max="${cfg.nights}" step="1" value="${this.nights}">
                    <div class="deck-arrows"><button data-next-night aria-label="На одну ночь больше">▶</button></div></div></div>
            <button class="mg-cta" data-quiz disabled>К вопросу</button>
            <p class="panel-note" data-guide></p>
        </div>`));
        const q = s => this.root.querySelector(s), input = q("input");
        for (const b of this.root.querySelectorAll("[data-acc]")) b.onclick = () => {
            this.tap();
            if (this.acc !== b.dataset.acc) this.switched = true;
            this.acc = b.dataset.acc;
            this.update();
        };
        q("[data-prev-night]").onclick = () => { input.stepDown(); input.oninput(); };
        q("[data-next-night]").onclick = () => { input.stepUp(); input.oninput(); };
        q("[data-quiz]").onclick = () => { this.tap(); this.question(cfg.final); };
        input.oninput = () => {
            const value = Number(input.value);
            if (this.nights !== value) this.fx.haptic("light");
            this.nights = value; this.maxSeen = Math.max(this.maxSeen, value);
            this.update();
        };
        this.update();
    }
    update() {
        const cfg = this.cfg, a = cfg.accounts[this.acc], r = costsNet(cfg.gross, a.fee, a.swap, this.nights), q = s => this.root.querySelector(s);
        q("[data-n]").textContent = String(this.nights);
        q("[data-prev-night]").disabled = this.nights === 0;
        q("[data-next-night]").disabled = this.nights === cfg.nights;
        for (const b of this.root.querySelectorAll("[data-acc]")) {
            const selected = b.dataset.acc === this.acc;
            b.setAttribute("aria-pressed", String(selected)); b.classList.toggle("on", selected);
        }
        q("[data-fee-label]").textContent = `Комиссии · 4 × ${fmt(a.fee)}`;
        q("[data-swap-label]").textContent = `Свопы · ${this.nights} × ${fmt(Math.abs(a.swap))}`;
        for (const [key, value] of [["g", r.gross], ["f", -r.fees], ["s", r.swaps], ["n", r.net]]) {
            const amount = q(key === "n" ? "[data-net]" : `[data-${key}]`), bar = q(`[data-b${key}]`);
            amount.textContent = money(value); amount.className = tone(value);
            bar.style.width = `${Math.min(100, Math.abs(value) / cfg.gross * 100)}%`; bar.className = tone(value);
        }
        const ready = this.maxSeen >= cfg.need && this.switched;
        q("[data-quiz]").disabled = !ready;
        const next = !this.switched ? "Сравни оба счёта." : "";
        const nights = this.maxSeen < cfg.need ? `Выставь хотя бы ${cfg.need} ночей.` : "";
        q("[data-guide]").textContent = `${fmt(r.gross)} ₽ дохода минус ${fmt(r.fees)} ₽ комиссий и ${fmt(-r.swaps)} ₽ за ночи. ${[next, nights].filter(Boolean).join(" ") || "Теперь можно ответить на вопрос."}`;
    }
}

// ---- «Сканер»: цены четырёх активов на двух площадках меняются каждые полсекунды. Раунд 1 — игрок сам ловит
// разницу больше комиссий (нажать на строку, пока она открыта), раунд 2 — сканер подсвечивает строку и шлёт
// уведомление. В конце — сравнение: сколько поймал сам и со сканером ----
class Scanner extends MiniGame {
    constructor(root, ctx) {
        super(root, ctx);
        this.cfg = LEARN.scanner; this.res = {};
        this.intro({ title: "Сканер", brief: `Нажимай на актив, когда разница цен больше ${this.cfg.fee} ₽. В первом раунде ищи сам, во втором тебе поможет сканер.`, steps: [
            [ICON.search, "Перед тобой цены 4 активов на Мосбирже и на Forex. Они меняются каждые полсекунды."],
            [ICON.wallet, `Выгодно, когда разница больше комиссий — <b class="up">больше ${this.cfg.fee} ₽</b> на лот.`],
            [ICON.timer, `Раунд 1 — ищешь сам: нажми на строку, как только увидишь выгодную разницу. На раунд ${this.cfg.round} секунд.`],
            [ICON.bell, "Раунд 2 — со сканером: он сам подсветит строку и пришлёт уведомление."],
        ], btn: "Начать раунд 1" }, () => this.round("hand"));
    }
    round(mode) {
        const cfg = this.cfg, scan = mode === "scan", total = cfg.windows.length;
        this.show(h(`<div class="mg game-panel scanner-panel">
            ${deckScreen(`<div class="panel-heading"><span>${scan ? "Со сканером" : "Вручную"} · порог ${cfg.fee} ₽</span><b data-time>${cfg.round} с</b></div>
            <div class="mg-timer"><i data-timer></i></div>
            <div class="mg-scan"><p class="head"><span>Актив</span><span>Мосбиржа</span><span>Forex</span><span>Разница</span></p>
            ${cfg.assets.map((a,i) => `<button data-a="${i}"><span>${a.name}</span><span data-m></span><span data-f></span><b data-d></b></button>`).join("")}</div>`)}
            <button class="mg-cta ghost" data-signal disabled>${scan ? "Ждём сигнал" : `Нажми на разницу больше ${cfg.fee} ₽`}</button>
            <p class="scan-score">Поймано <b data-c>0</b> из ${total} · Ошибочных нажатий <b data-x>0</b></p>
            <p class="panel-note" role="status">${scan ? "Нажми на сигнал сканера или на подсвеченную строку." : "В последнем столбце ищи сумму больше комиссии. Нажми на строку, пока разница выгодна."}</p>
        </div>`));
        const q = s => this.root.querySelector(s), rows = [...this.root.querySelectorAll("[data-a]")];
        const timer = q("[data-timer]"), clock = q("[data-time]"), action = q("[data-signal]"), note = q(".panel-note");
        const caught = new Set(), t0 = this.now();
        let wrong = 0, shown = null, lastTick = -1, seconds = cfg.round;
        const waitSignal = () => {
            action.disabled = true; action.classList.remove("mg-note"); action.classList.add("ghost");
            action.textContent = "Ждём сигнал";
        };
        const check = row => {
            const i = Number(row.dataset.a), t = (this.now() - t0) / 1000;
            if (t >= cfg.round) return;
            const open = scanOpen(cfg.windows, t, cfg.life);
            if (open?.i !== shown?.i) { note.textContent = "Цены изменились. Посмотри на свежую разницу."; return; }
            const gap = Number(row.dataset.gap), net = gap - cfg.fee;
            if (open && open.asset === i) {
                if (caught.has(open.i)) return;
                caught.add(open.i);
                this.tap("coin", "success");
                row.classList.remove("lit"); row.classList.add("hit");
                this.later(() => row.classList.remove("hit"), 400, row);
                q("[data-c]").textContent = String(caught.size);
                if (scan) waitSignal();
                note.textContent = `${cfg.assets[i].name}. Разница ${gap} ₽ минус комиссия ${cfg.fee} ₽ даёт ${money(net)} на лот. Возможность засчитана.`;
            } else {
                wrong++; this.tap("hit", "error");
                q("[data-x]").textContent = String(wrong);
                note.textContent = `${cfg.assets[i].name}. Разница ${gap} ₽ меньше комиссии ${cfg.fee} ₽. После вычета вышло бы ${money(net)} на лот.`;
            }
        };
        for (const row of rows) row.onclick = () => check(row);
        action.onclick = () => { if (shown) check(rows[shown.asset]); };
        const paint = t => {
            const open = scanOpen(cfg.windows, t, cfg.life), tick = Math.floor(t / cfg.tick);
            timer.style.width = `${Math.max(0, 1 - t / cfg.round) * 100}%`;
            const left = Math.max(0, Math.ceil(cfg.round - t));
            if (seconds !== left) { seconds = left; clock.textContent = `${left} с`; }
            if (tick !== lastTick || open?.i !== shown?.i) {
                const changed = open?.i !== shown?.i;
                cfg.assets.forEach((a, i) => {
                    const m = Math.round(a.moex * (1 + (Math.random() - 0.5) * 0.002));
                    const gap = open?.asset === i ? 62 + ((open.i * 17) % 45) : 5 + Math.round(Math.random() * 28);
                    const row = rows[i];
                    row.dataset.gap = gap;
                    row.querySelector("[data-m]").textContent = fmt(m); row.querySelector("[data-f]").textContent = fmt(m + gap);
                    const value = row.querySelector("[data-d]");
                    value.textContent = `${gap} ₽`; value.className = gap > cfg.fee ? "up" : "";
                    row.classList.toggle("lit", scan && open?.asset === i && !caught.has(open.i));
                });
                if (scan && changed) {
                    if (open) {
                        action.disabled = false; action.classList.remove("ghost"); action.classList.add("mg-note");
                        action.textContent = `${cfg.assets[open.asset].name} · разница ${rows[open.asset].dataset.gap} ₽`;
                        this.tap("count", "medium");
                    } else waitSignal();
                }
                shown = open; lastTick = tick;
            }
        };
        paint(0);
        this.frame = now => {
            const t = (now - t0) / 1000;
            paint(t);
            if (t < cfg.round) return;
            this.frame = null;
            for (const row of rows) row.disabled = true;
            this.res[mode] = { caught: caught.size, wrong };
            action.classList.remove("mg-note", "ghost"); action.disabled = false;
            action.textContent = scan ? "Сравнить раунды" : "Включить сканер";
            action.onclick = () => { this.tap(); if (scan) this.summary(); else this.round("scan"); };
            note.textContent = `Появилось ${total} выгодных возможностей. Поймано ${caught.size}, пропущено ${total - caught.size}. Ошибочные нажатия считаются отдельно.`;
        };
    }
    summary() {
        const total = this.cfg.windows.length;
        this.show(h(`<div class="mg game-panel">
            ${deckScreen(`<h2>Сам и со сканером</h2><div class="arb-ledger">${["hand", "scan"].map((mode,i) => {
                const r = this.res[mode];
                return `<p><span>${i ? "Со сканером" : "Вручную"}<small>Пропущено ${total - r.caught} · ошибок ${r.wrong}</small></span><b>${r.caught} из ${total}</b></p>`;
            }).join("")}</div>`)}
            <button class="mg-cta">Завершить</button>
            <p class="panel-note">Одно очко даёт нажатие на актив, пока разница цен выше ${this.cfg.fee} ₽. Повторное нажатие на ту же возможность второго очка не даёт.</p></div>`));
        this.root.querySelector(".mg-cta").onclick = () => { this.tap("chest", "success"); this.ctx.done(); };
    }
}

export const GAMES = { longshort: LongShort, lever: Lever, arb: Arb, costs: Costs, scanner: Scanner };
