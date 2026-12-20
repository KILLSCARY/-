// Полноэкранный интерактивный motion-комикс «Покоритель Московской Биржи» (6 вертикальных 9:16 страниц).
// Реальный Паша (pavel.jpg), Спиди (speedy.webp), Наташа (mizulina.webp), 60fps canvas-эффекты, WebAudio-звуки и тактильные интерактивы.

import { tg } from "./tg.js";

const ART = {
    natasha: "img/comic/fs_1_natasha.jpg",
    pavelEntry: "img/comic/fs_2_pavel_entry.jpg",
    pies: "img/comic/fs_3_pies.jpg",
    gold: "img/comic/fs_4_gold.jpg",
    system: "img/comic/fs_5_system.jpg",
    moscow: "img/comic/fs_6_moscowcity.jpg",
    proof57k: "img/intro/pavel_gold_57k.jpg",
};

const AVA = {
    natasha: "img/heroes/mizulina.webp",
    pavel: "img/heroes/pavel.jpg",
    speedy: "img/heroes/speedy.webp",
};

const START_TIERS = [
    {
        id: "50k",
        label: "50–100к ₽",
        capital: "50.000-100.000 рублей",
        note: "Старт на своих + доступ к Сканеру и спецусловиям ПМБ без свопов.",
    },
    {
        id: "100k",
        label: "100–300к ₽",
        capital: "100-300 тысяч рублей",
        note: "Свои 100к + до 900к ₽ пропа ПМБ — до 1 млн ₽ в работе со старта.",
    },
    {
        id: "300k",
        label: "300к+ ₽",
        capital: "300-500 тысяч рублей",
        note: "Сразу полный рабочий объём на двух площадках и разбор с командой.",
    },
];

const IC = {
    arrow: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
    back: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>`,
    check: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`,
    up: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>`,
    down: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`,
    eraser: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/></svg>`,
    volOn: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
    volOff: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>`,
    bolt: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>`,
    zoom: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6M8 11h6"/></svg>`,
    close: `<svg class="ci-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
};

const PAGE_BG = [
    ART.natasha,
    ART.pavelEntry,
    ART.pies,
    ART.gold,
    ART.system,
    ART.moscow,
];

const PAGE_META = [
    { num: "01", title: "Ловушка", rain: false, gold: false },
    { num: "02", title: "Врывается Павел", rain: true, gold: false },
    { num: "03", title: "На пирожках", rain: true, gold: false },
    { num: "04", title: "Золото на обвале", rain: false, gold: false },
    { num: "05", title: "Система ПМБ", rain: true, gold: false },
    { num: "06", title: "Офис Москва-Сити", rain: false, gold: true },
];

const TOTAL = 6;
let preloaded = false;

export function preloadComicArt() {
    if (preloaded || typeof Image === "undefined") return;
    preloaded = true;
    for (const src of Object.values(ART)) {
        const img = new Image();
        img.decoding = "async";
        img.src = src;
    }
}

// ---------- Синтезированный звук комикса (WebAudio, без внешних файлов) ----------
function createComicAudio() {
    let ctx = null;
    let enabled = true;
    let lastScratch = 0;

    function ensure() {
        if (!enabled) return null;
        try {
            if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
            if (ctx.state === "suspended") ctx.resume();
            return ctx;
        } catch { return null; }
    }

    return {
        get enabled() { return enabled; },
        toggle() { enabled = !enabled; if (enabled) this.tick(); return enabled; },
        dispose() { if (ctx) { try { ctx.close(); } catch {} ctx = null; } },
        tick() {
            const c = ensure(); if (!c) return;
            const o = c.createOscillator(), g = c.createGain();
            o.type = "triangle";
            o.frequency.setValueAtTime(640, c.currentTime);
            o.frequency.exponentialRampToValueAtTime(420, c.currentTime + 0.04);
            g.gain.setValueAtTime(0.04, c.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.045);
            o.connect(g).connect(c.destination);
            o.start(); o.stop(c.currentTime + 0.05);
        },
        page() {
            const c = ensure(); if (!c) return;
            const len = Math.floor(c.sampleRate * 0.09);
            const buf = c.createBuffer(1, len, c.sampleRate);
            const d = buf.getChannelData(0);
            for (let i = 0; i < len; i++) {
                const env = Math.sin((i / len) * Math.PI);
                d[i] = (Math.random() * 2 - 1) * env * 0.6;
            }
            const src = c.createBufferSource(); src.buffer = buf;
            const f = c.createBiquadFilter(); f.type = "bandpass";
            f.frequency.setValueAtTime(900, c.currentTime);
            f.frequency.exponentialRampToValueAtTime(2400, c.currentTime + 0.09);
            const g = c.createGain(); g.gain.value = 0.06;
            src.connect(f).connect(g).connect(c.destination);
            src.start();
        },
        slam() {
            const c = ensure(); if (!c) return;
            const o = c.createOscillator(), g = c.createGain();
            o.type = "sine";
            o.frequency.setValueAtTime(145, c.currentTime);
            o.frequency.exponentialRampToValueAtTime(38, c.currentTime + 0.22);
            g.gain.setValueAtTime(0.22, c.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.24);
            o.connect(g).connect(c.destination);
            o.start(); o.stop(c.currentTime + 0.25);
        },
        loss() {
            const c = ensure(); if (!c) return;
            [290, 195].forEach((hz, i) => {
                const o = c.createOscillator(), g = c.createGain();
                o.type = "sawtooth";
                const t = c.currentTime + i * 0.09;
                o.frequency.setValueAtTime(hz, t);
                o.frequency.exponentialRampToValueAtTime(hz * 0.72, t + 0.18);
                const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 780;
                g.gain.setValueAtTime(0.055, t);
                g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
                o.connect(f).connect(g).connect(c.destination);
                o.start(t); o.stop(t + 0.21);
            });
        },
        scratch() {
            const now = performance.now();
            if (now - lastScratch < 55) return;
            lastScratch = now;
            const c = ensure(); if (!c) return;
            const len = Math.floor(c.sampleRate * 0.032);
            const buf = c.createBuffer(1, len, c.sampleRate);
            const d = buf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
            const src = c.createBufferSource(); src.buffer = buf;
            const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1950;
            const g = c.createGain(); g.gain.value = 0.05;
            src.connect(f).connect(g).connect(c.destination);
            src.start();
        },
        coin() {
            const c = ensure(); if (!c) return;
            [784, 1174.66].forEach((hz, i) => {
                const o = c.createOscillator(), g = c.createGain();
                o.type = "sine";
                const t = c.currentTime + i * 0.065;
                o.frequency.setValueAtTime(hz, t);
                g.gain.setValueAtTime(0.08, t);
                g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
                o.connect(g).connect(c.destination);
                o.start(t); o.stop(t + 0.23);
            });
        },
        crashLock() {
            const c = ensure(); if (!c) return;
            // Сначала удар обвала, через 130 мс — ровный мятный аккорд защиты
            this.slam();
            [523.25, 659.25, 783.99].forEach((hz, i) => {
                const o = c.createOscillator(), g = c.createGain();
                o.type = "sine";
                const t = c.currentTime + 0.13 + i * 0.05;
                o.frequency.setValueAtTime(hz, t);
                g.gain.setValueAtTime(0.065, t);
                g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
                o.connect(g).connect(c.destination);
                o.start(t); o.stop(t + 0.35);
            });
        },
        fanfare() {
            const c = ensure(); if (!c) return;
            [440, 554.37, 659.25, 880].forEach((hz, i) => {
                const o = c.createOscillator(), g = c.createGain();
                o.type = "triangle";
                const t = c.currentTime + i * 0.06;
                o.frequency.setValueAtTime(hz, t);
                g.gain.setValueAtTime(0.05, t);
                g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
                o.connect(g).connect(c.destination);
                o.start(t); o.stop(t + 0.44);
            });
        },
    };
}

// ---------- Живой 60fps слой атмосферных и ударных эффектов ----------
function createComicFX(canvas) {
    const ctx = canvas.getContext("2d");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 390, H = 844, dpr = 1;
    let mode = { rain: false, gold: false };
    let raf = 0, alive = true, last = performance.now();

    const drops = Array.from({ length: 34 }, () => ({
        x: Math.random(), y: Math.random(), len: 14 + Math.random() * 18, spd: 0.72 + Math.random() * 0.45, a: 0.1 + Math.random() * 0.14,
    }));
    const motes = Array.from({ length: 22 }, () => ({
        x: Math.random(), y: Math.random(), r: 1.2 + Math.random() * 1.8, vx: (Math.random() - 0.5) * 0.014, vy: -(0.015 + Math.random() * 0.025), a: 0.25 + Math.random() * 0.35, ph: Math.random() * 6.28,
    }));
    const bursts = [];

    const resize = () => {
        const r = canvas.getBoundingClientRect();
        W = r.width || 390; H = r.height || 844;
        dpr = Math.min(2, devicePixelRatio || 1);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    function wake() {
        if (!alive || raf || reduced) return;
        last = performance.now();
        raf = requestAnimationFrame(tick);
    }

    function tick(now) {
        raf = 0;
        if (!alive) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        ctx.clearRect(0, 0, W, H);

        let keep = false;

        if (mode.rain) {
            keep = true;
            ctx.lineWidth = 1;
            ctx.lineCap = "round";
            for (const d of drops) {
                d.y += d.spd * dt;
                d.x -= d.spd * 0.12 * dt;
                if (d.y > 0.66) { d.y = -0.05; d.x = Math.random() * 1.15; }
                const px = d.x * W, py = d.y * H;
                ctx.strokeStyle = `rgba(186, 212, 238, ${d.a})`;
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(px - d.len * 0.14, py + d.len);
                ctx.stroke();
            }
        }

        if (mode.gold) {
            keep = true;
            for (const m of motes) {
                m.x += m.vx * dt;
                m.y += m.vy * dt;
                m.ph += dt * 1.8;
                if (m.y < 0.04) { m.y = 0.62; m.x = Math.random(); }
                if (m.x < 0) m.x = 1; else if (m.x > 1) m.x = 0;
                const alpha = m.a * (0.55 + 0.45 * Math.sin(m.ph));
                ctx.fillStyle = `rgba(227, 180, 86, ${alpha})`;
                ctx.beginPath();
                ctx.arc(m.x * W, m.y * H, m.r, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        for (let i = bursts.length - 1; i >= 0; i--) {
            const p = bursts[i];
            p.t += dt;
            if (p.t >= p.life) { bursts.splice(i, 1); continue; }
            keep = true;
            const ratio = p.t / p.life;
            if (p.kind === "ring") {
                const rad = p.r0 + (p.r1 - p.r0) * (1 - (1 - ratio) * (1 - ratio));
                ctx.strokeStyle = p.color;
                ctx.globalAlpha = (1 - ratio) * 0.72;
                ctx.lineWidth = 2.5 * (1 - ratio * 0.6);
                ctx.beginPath();
                ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
                ctx.stroke();
            } else {
                p.vy += p.g * dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                ctx.globalAlpha = 1 - ratio;
                ctx.fillStyle = p.color;
                ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
            }
        }
        ctx.globalAlpha = 1;

        if (keep) raf = requestAnimationFrame(tick);
    }

    return {
        setMode(next) {
            mode = { rain: !!next.rain, gold: !!next.gold };
            if (!mode.rain && !mode.gold && !bursts.length) ctx.clearRect(0, 0, W, H);
            else wake();
        },
        flakes(x, y, count = 4) {
            if (reduced) return;
            for (let i = 0; i < count; i++) {
                bursts.push({
                    kind: "sq", x, y,
                    vx: (Math.random() - 0.5) * 90, vy: -24 - Math.random() * 44,
                    g: 260, s: 2.5 + Math.random() * 2.5,
                    color: i % 2 ? "#e5e9f2" : "#bfc6d8",
                    t: 0, life: 0.42 + Math.random() * 0.16,
                });
            }
            wake();
        },
        burst(color, xFrac = 0.5, yFrac = 0.48, count = 18) {
            if (reduced) return;
            const cx = W * xFrac, cy = H * yFrac;
            bursts.push({ kind: "ring", x: cx, y: cy, r0: 14, r1: 120, color, t: 0, life: 0.48 });
            for (let i = 0; i < count; i++) {
                const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
                const spd = 75 + Math.random() * 145;
                bursts.push({
                    kind: "sq", x: cx, y: cy,
                    vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 26,
                    g: 220, s: 3 + Math.random() * 2.5, color,
                    t: 0, life: 0.52 + Math.random() * 0.24,
                });
            }
            wake();
        },
        dispose() {
            alive = false;
            if (raf) cancelAnimationFrame(raf);
            ro.disconnect();
        },
    };
}

export function showComicIntro({ replay = false } = {}) {
    preloadComicArt();

    return new Promise((resolve) => {
        const old = document.getElementById("comic-intro");
        if (old) old.remove();

        const root = document.createElement("div");
        root.id = "comic-intro";
        root.className = "ci";
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-modal", "true");
        root.setAttribute("aria-label", "Комикс «Покоритель Московской Биржи»");

        root.innerHTML = `
            <div class="ci-phone" id="ci-phone">
                <div class="ci-bg-stack" aria-hidden="true">
                    <img class="ci-bg prev" data-bg="prev" alt="">
                    <img class="ci-bg curr" data-bg="curr" alt="">
                </div>
                <div class="ci-vignette" aria-hidden="true"></div>
                <div class="ci-flash" data-flash aria-hidden="true"></div>
                <canvas class="ci-fx" data-fx aria-hidden="true"></canvas>

                <header class="ci-top" data-top></header>
                <main class="ci-stage" data-stage></main>
                <footer class="ci-foot" data-foot></footer>

                <div class="ci-lightbox" data-lb hidden>
                    <button type="button" class="ci-lb-close" data-lb-close aria-label="Закрыть">${IC.close}</button>
                    <img src="${ART.proof57k}" alt="Сделка по золоту +57 000 ₽ чистыми">
                    <p>+57 000 ₽ чистыми · реальный расчёт сделки MOEX + Форекс</p>
                </div>
            </div>
        `;
        document.body.appendChild(root);

        const phone = root.querySelector("#ci-phone");
        const bgPrev = root.querySelector('[data-bg="prev"]');
        const bgCurr = root.querySelector('[data-bg="curr"]');
        const flashEl = root.querySelector("[data-flash]");
        const topEl = root.querySelector("[data-top]");
        const stageEl = root.querySelector("[data-stage]");
        const footEl = root.querySelector("[data-foot]");
        const lbEl = root.querySelector("[data-lb]");

        const sfx = createComicAudio();
        const fx = createComicFX(root.querySelector("[data-fx]"));

        const state = {
            step: 0,
            betPick: 0,
            receiptOpen: false,
            pieDone: false,
            crashTested: false,
            tier: START_TIERS[1],
            closed: false,
            prevBg: "",
        };

        // Мягкий 2.5D-параллакс полноэкранного арта от движения пальца/курсора
        const onMove = (e) => {
            if (state.closed) return;
            const r = phone.getBoundingClientRect();
            const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
            const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
            phone.style.setProperty("--px", `${(-nx * 5).toFixed(1)}px`);
            phone.style.setProperty("--py", `${(-ny * 4).toFixed(1)}px`);
        };
        phone.addEventListener("pointermove", onMove, { passive: true });

        function pulseFlash(tone = "gold") {
            flashEl.className = `ci-flash is-${tone}`;
            void flashEl.offsetWidth;
            flashEl.classList.add("on");
        }

        function shakePhone() {
            phone.classList.remove("ci-shake");
            void phone.offsetWidth;
            phone.classList.add("ci-shake");
        }

        const finish = (how, extra = {}) => {
            if (state.closed) return;
            state.closed = true;
            window.removeEventListener("keydown", onKey);
            phone.removeEventListener("pointermove", onMove);
            fx.dispose();
            sfx.dispose();
            root.classList.add("ci-out");
            setTimeout(() => {
                root.remove();
                resolve({ how, capital: state.tier.capital, ...extra });
            }, 240);
        };

        const onKey = (e) => {
            if (!lbEl.hidden && e.key === "Escape") { lbEl.hidden = true; return; }
            if (e.key === "Escape") { e.preventDefault(); finish("skip"); }
            else if (e.key === "ArrowRight" && state.step < TOTAL - 1) go(state.step + 1);
            else if (e.key === "ArrowLeft" && state.step > 0) go(state.step - 1);
        };
        window.addEventListener("keydown", onKey);

        lbEl.addEventListener("click", (e) => {
            if (e.target === lbEl || e.target.closest("[data-lb-close]")) lbEl.hidden = true;
        });

        let touchStart = null;
        root.addEventListener("touchstart", (e) => {
            if (!lbEl.hidden || e.touches.length !== 1 || e.target.closest("button, canvas")) { touchStart = null; return; }
            touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }, { passive: true });
        root.addEventListener("touchend", (e) => {
            if (!touchStart) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - touchStart.x;
            const dy = t.clientY - touchStart.y;
            touchStart = null;
            if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
            if (dx < 0 && state.step < TOTAL - 1) go(state.step + 1);
            else if (dx > 0 && state.step > 0) go(state.step - 1);
        }, { passive: true });

        function syncBackdrop(forceAnim = true) {
            const nextSrc = PAGE_BG[state.step];
            const meta = PAGE_META[state.step];
            fx.setMode(meta);
            if (state.prevBg && state.prevBg !== nextSrc) {
                bgPrev.src = state.prevBg;
                bgPrev.classList.add("on");
            } else {
                bgPrev.classList.remove("on");
            }
            bgCurr.src = nextSrc;
            if (forceAnim) {
                bgCurr.classList.remove("enter");
                void bgCurr.offsetWidth;
                bgCurr.classList.add("enter");
            }
            state.prevBg = nextSrc;
        }

        function go(next) {
            const target = Math.max(0, Math.min(TOTAL - 1, next));
            if (target === state.step) return;
            state.step = target;
            tg.haptic(target === 1 || target === 5 ? "medium" : "light");
            if (target === 1) { sfx.slam(); shakePhone(); pulseFlash("gold"); }
            else if (target === 5) { sfx.fanfare(); pulseFlash("gold"); fx.burst("#e3b456", 0.5, 0.36, 16); }
            else { sfx.page(); }
            syncBackdrop(true);
            render();
        }

        function bubble(role, name, text, badge = "", delay = 0) {
            return `<div class="ci-bub is-${role}" style="--d:${delay}ms">
                <img class="ci-ava" src="${AVA[role]}" alt="${name}">
                <div class="ci-btxt">
                    <div class="ci-who-row">
                        <span class="ci-who">${name}</span>
                        ${badge ? `<span class="ci-scam">${badge}</span>` : ""}
                    </div>
                    <p>${text}</p>
                </div>
            </div>`;
        }

        function kicker() {
            const m = PAGE_META[state.step];
            return `<div class="ci-kicker num"><b>${m.num}</b><span>${m.title}</span></div>`;
        }

        function renderStepContent() {
            switch (state.step) {
                case 0: {
                    const real = -state.betPick;
                    const chartPath = !state.betPick
                        ? "M6 28 L46 25 L86 30 L126 22 L166 26 L204 24"
                        : real > 0
                            ? "M6 34 L46 32 L86 35 L126 28 L166 16 L204 8"
                            : "M6 16 L46 18 L86 14 L126 22 L166 34 L204 42";
                    const chartTone = state.betPick ? "neg" : "idle";
                    const betUI = state.betPick
                        ? `<div class="ci-bet-res">
                            <div class="ci-bet-row">
                                <span>Золото пошло ${real > 0 ? "вверх" : "вниз"} · не угадал</span>
                                <b class="num">−80 ₽/г</b>
                            </div>
                            <p class="ci-bet-sub">Наташа: «Ничего страшного. Вход в мой курс стоит 5 000 ₽ — плюс подарком 4% в связочку подкину».</p>
                        </div>`
                        : `<div class="ci-bet-acts">
                            <button type="button" class="ci-bet-btn" data-bet="1">${IC.up}<span>Золото вверх</span></button>
                            <button type="button" class="ci-bet-btn" data-bet="-1">${IC.down}<span>Золото вниз</span></button>
                        </div>`;
                    return {
                        body: `
                            ${kicker()}
                            <div class="ci-dlg">
                                ${bubble("natasha", "Наташа Инфокоуч", "Видела, ты заинтересовался биржей. У меня ученики делают +40% в неделю — угадай, куда пойдёт золото?", "SCAM", 0)}
                            </div>
                            <div class="ci-panel">
                                <div class="ci-p-head">
                                    <span>Прогноз по золоту</span>
                                    <b class="num">${state.betPick ? (real > 0 ? "8 080 ₽/г" : "7 920 ₽/г") : "8 000 ₽/г"}</b>
                                </div>
                                <svg class="ci-chart is-${chartTone}" viewBox="0 0 210 48" preserveAspectRatio="none" aria-hidden="true">
                                    <line x1="0" y1="24" x2="210" y2="24" class="ci-c-mid"/>
                                    <path d="${chartPath}" class="ci-c-line"/>
                                </svg>
                                ${betUI}
                            </div>
                        `,
                        foot: `<button type="button" class="ci-cta" data-next="1">${state.betPick ? "Дальше · кто это идёт" : "Пропустить угадайку"} ${IC.arrow}</button>`,
                    };
                }
                case 1: {
                    return {
                        body: `
                            ${kicker()}
                            <div class="ci-dlg">
                                ${bubble("pavel", "Павел Инаков", state.receiptOpen
                                    ? "Вот вся схема инфокоучей: плюс показали, а минус спрятали. За 30 секунд покажу, как зарабатываем мы."
                                    : "Стоп. Не плати за угадайку. Смотри на её «победный» чек +184 000 ₽ — сотри нижнюю строку.", "", 0)}
                            </div>
                            <div class="ci-slip${state.receiptOpen ? " is-open" : ""}">
                                ${state.receiptOpen ? `<div class="ci-stamp" aria-hidden="true">ФЕЙК</div>` : ""}
                                <div class="ci-slip-top">
                                    <div>
                                        <small>Чек Наташи · первая сделка</small>
                                        <b class="num">+184 000 ₽</b>
                                    </div>
                                    ${state.receiptOpen
                                        ? `<span class="ci-slip-flag">Раскрыто</span>`
                                        : `<button type="button" class="ci-slip-btn" data-wipe="1">${IC.eraser}<span>Стереть</span></button>`}
                                </div>
                                <div class="ci-foil${state.receiptOpen ? " open" : ""}">
                                    <div class="ci-fcol"><small>Вторая сделка</small><b class="num">−211 000 ₽</b></div>
                                    <div class="ci-fcol r"><small>Итог дня</small><b class="num">−27 000 ₽</b></div>
                                    ${state.receiptOpen ? "" : `<canvas class="ci-foil-cv" data-foil="1"></canvas><div class="ci-foil-cue">Проведи пальцем по фольге</div>`}
                                </div>
                            </div>
                        `,
                        foot: `<button type="button" class="ci-cta" data-next="2">${state.receiptOpen ? "Слушать Павла" : "Показать схему на пирожках"} ${IC.arrow}</button>`,
                    };
                }
                case 2: {
                    return {
                        body: `
                            ${kicker()}
                            <div class="ci-dlg">
                                ${bubble("pavel", "Павел Инаков", "Объясню на пирожках. В ларьке слева пирожок стоит 80 ₽, через дорогу в кафе — 100 ₽.", "", 0)}
                                ${bubble("speedy", "Спиди", state.pieDone
                                    ? "Купил за 80 ₽, тут же отдал за 100 ₽ — и +20 ₽ сразу в кармане без угадайки."
                                    : "Беру слева за 80 ₽, сразу отдаю справа за 100 ₽ — и разница моя?", "", 60)}
                            </div>
                            ${state.pieDone ? `
                                <div class="ci-strip is-win num">
                                    <div class="ci-stat"><small>Ларёк → Кафе</small><b>80 ₽ → 100 ₽</b></div>
                                    <div class="ci-stat r is-pos"><small>Разница сразу</small><b>+20 ₽</b></div>
                                </div>
                            ` : `
                                <button type="button" class="ci-pie-act num" data-pie="1">
                                    <span><b>Ларёк 80 ₽</b> → <b>Кафе 100 ₽</b></span>
                                    <em>Забрать +20 ₽</em>
                                </button>
                            `}
                        `,
                        foot: `<button type="button" class="ci-cta" data-next="3">Понял, а при чём тут биржа ${IC.arrow}</button>`,
                    };
                }
                case 3: {
                    const crashBox = state.crashTested
                        ? `<div class="ci-crash-grid num">
                            <div class="ci-cbox"><small>MOEX (лонг)</small><span>8 000 → 7 360 ₽</span><b class="neg">−640 ₽</b></div>
                            <div class="ci-cbox"><small>Мир (шорт)</small><span>8 320 → 7 360 ₽</span><b class="pos">+960 ₽</b></div>
                            <div class="ci-csum"><span>Рынок рухнул на −8%, а прибыль осталась</span><b class="pos">+320 ₽/г</b></div>
                        </div>`
                        : `<div class="ci-crash-idle">
                            <div class="ci-strip num">
                                <div class="ci-stat"><small>Купил · MOEX</small><b>8 000 ₽/г</b></div>
                                <div class="ci-stat r is-pos"><small>Продал · Мир</small><b>8 320 ₽/г</b></div>
                            </div>
                            <button type="button" class="ci-crash-btn" data-crash="1">${IC.bolt}<span>Проверить обвал курса −8%</span></button>
                        </div>`;
                    return {
                        body: `
                            ${kicker()}
                            <div class="ci-dlg">
                                ${bubble("pavel", "Павел Инаков", state.crashTested
                                    ? "Первая сделка упала, вторая выросла — они перекрыли друг друга. Куда пойдёт курс, нам всё равно."
                                    : "С золотом так же. На Мосбирже 8 000 ₽, на мировом рынке — 8 320 ₽. Берём обе сделки в одну секунду.", "", 0)}
                                ${state.crashTested ? "" : bubble("speedy", "Спиди", "А если курс рухнет вниз, как на графике сзади?", "", 60)}
                            </div>
                            ${crashBox}
                        `,
                        foot: `<button type="button" class="ci-cta" data-next="4">${state.crashTested ? "А в чём подвох" : "Дальше · как мы это ловим"} ${IC.arrow}</button>`,
                    };
                }
                case 4: {
                    return {
                        body: `
                            ${kicker()}
                            <div class="ci-dlg">
                                ${bubble("pavel", "Павел Инаков", "Руками две цены не поймать. Поэтому у нас готовая система: наши знания + софт + связи.", "", 0)}
                            </div>
                            <div class="ci-pillars num">
                                <div class="ci-pil" style="--d:40ms">${IC.check}<b>Сканер</b><span>ловит спред</span></div>
                                <div class="ci-pil" style="--d:100ms">${IC.check}<b>0 ₽ свопы</b><span>без потерь</span></div>
                                <div class="ci-pil" style="--d:160ms">${IC.check}<b>Проп 1 млн</b><span>100к + 900к</span></div>
                            </div>
                            <button type="button" class="ci-proof" data-zoom="1">
                                <img src="${ART.proof57k}" alt="+57 000 ₽ чистыми с арбитража золота">
                                <div class="ci-proof-txt">
                                    <b class="num">+57 000 ₽ чистыми</b>
                                    <span>Реальная сделка по золоту · нажми, чтобы увеличить</span>
                                </div>
                                <span class="ci-proof-ico">${IC.zoom}</span>
                            </button>
                        `,
                        foot: `<button type="button" class="ci-cta" data-next="5">Финал · офис в Москва-Сити ${IC.arrow}</button>`,
                    };
                }
                default: {
                    return {
                        body: `
                            ${kicker()}
                            <div class="ci-dlg">
                                ${bubble("pavel", "Павел Инаков", "Систему ты понял. Выбирай свой старт и забирай разбор — а потом гоняй в 3D-раннер, закрывай ачивки и выбивай героев.", "", 0)}
                            </div>
                            <div class="ci-cap-box">
                                <div class="ci-cap-lbl">Прикинь свой старт</div>
                                <div class="ci-caps" role="radiogroup" aria-label="Стартовый капитал">
                                    ${START_TIERS.map((t) => `<button type="button" class="ci-cap${state.tier.id === t.id ? " on" : ""}" data-tier="${t.id}" role="radio" aria-checked="${state.tier.id === t.id ? "true" : "false"}">${t.label}</button>`).join("")}
                                </div>
                                <p class="ci-cap-note" data-cap-note>${state.tier.note}</p>
                            </div>
                        `,
                        foot: `
                            <button type="button" class="ci-cta" data-act="anketa">Хочу к Паше и Спиди · анкета (+2 500 NSS) ${IC.arrow}</button>
                            <button type="button" class="ci-sec" data-act="runner">${replay ? "Вернуться в меню 3D-раннера" : "В 3D-раннер · задания и ачивки"} ${IC.arrow}</button>
                        `,
                    };
                }
            }
        }

        function mountFoilCanvas() {
            const cv = stageEl.querySelector('[data-foil="1"]');
            if (!cv) return;
            const ctx = cv.getContext("2d", { willReadFrequently: true });
            let W = 320, H = 56, down = false, lastX = 0, lastY = 0;

            const drawFoil = () => {
                const r = cv.getBoundingClientRect();
                W = Math.max(200, Math.round(r.width));
                H = Math.max(52, Math.round(r.height));
                cv.width = W; cv.height = H;
                ctx.globalCompositeOperation = "source-over";
                ctx.fillStyle = "#cfd5e2";
                ctx.fillRect(0, 0, W, H);
                ctx.strokeStyle = "rgba(110, 120, 142, 0.26)";
                ctx.lineWidth = 8;
                for (let x = -H; x < W + H; x += 18) {
                    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H * 0.65, H); ctx.stroke();
                }
            };
            requestAnimationFrame(drawFoil);

            const revealReceipt = () => {
                if (state.receiptOpen) return;
                state.receiptOpen = true;
                sfx.slam();
                shakePhone();
                pulseFlash("neg");
                fx.burst("#e5484d", 0.5, 0.72, 16);
                tg.haptic("heavy");
                render();
            };

            const scratch = (cx, cy, connect) => {
                if (state.receiptOpen) return;
                const r = cv.getBoundingClientRect();
                const pr = phone.getBoundingClientRect();
                const x = ((cx - r.left) / r.width) * W;
                const y = ((cy - r.top) / r.height) * H;
                ctx.globalCompositeOperation = "destination-out";
                ctx.strokeStyle = ctx.fillStyle = "#000";
                ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 36;
                ctx.beginPath();
                if (connect) { ctx.moveTo(lastX, lastY); ctx.lineTo(x, y); ctx.stroke(); }
                else { ctx.arc(x, y, 18, 0, Math.PI * 2); ctx.fill(); }
                lastX = x; lastY = y;

                fx.flakes(cx - pr.left, cy - pr.top, 4);
                sfx.scratch();

                const data = ctx.getImageData(0, 0, W, H).data;
                let clear = 0, total = 0;
                for (let i = 3; i < data.length; i += 32) { total++; if (data[i] < 40) clear++; }
                if (clear / Math.max(1, total) >= 0.26) revealReceipt();
            };

            cv.addEventListener("pointerdown", (e) => { down = true; cv.setPointerCapture(e.pointerId); scratch(e.clientX, e.clientY, false); });
            cv.addEventListener("pointermove", (e) => { if (down) scratch(e.clientX, e.clientY, true); });
            cv.addEventListener("pointerup", () => { down = false; });
            cv.addEventListener("pointercancel", () => { down = false; });
        }

        function renderTop() {
            const segs = Array.from({ length: TOTAL }, (_, i) => {
                const cls = i < state.step ? "done" : i === state.step ? "on" : "";
                return `<button type="button" class="ci-seg ${cls}" data-jump="${i}" aria-label="Кадр ${i + 1} из ${TOTAL}"></button>`;
            }).join("");

            topEl.innerHTML = `
                <div class="ci-top-l">
                    ${state.step > 0
                        ? `<button type="button" class="ci-icon" data-prev="1" aria-label="Назад">${IC.back}</button>`
                        : `<span class="ci-pill num">1 / ${TOTAL}</span>`}
                    <div class="ci-prog" role="tablist" aria-label="Страницы комикса">${segs}</div>
                </div>
                <div class="ci-top-r">
                    <button type="button" class="ci-icon" data-mute="1" aria-label="Звук">${sfx.enabled ? IC.volOn : IC.volOff}</button>
                    <button type="button" class="ci-skip" data-skip="1">${replay ? "Закрыть" : "Пропустить"}</button>
                </div>
            `;

            topEl.querySelector("[data-skip]")?.addEventListener("click", () => finish("skip"));
            topEl.querySelector("[data-prev]")?.addEventListener("click", () => go(state.step - 1));
            topEl.querySelector("[data-mute]")?.addEventListener("click", (e) => {
                const on = sfx.toggle();
                e.currentTarget.innerHTML = on ? IC.volOn : IC.volOff;
            });
            topEl.querySelectorAll("[data-jump]").forEach((b) => {
                b.onclick = () => go(Number(b.dataset.jump));
            });
        }

        function render() {
            renderTop();
            const { body, foot } = renderStepContent();
            stageEl.innerHTML = body;
            footEl.innerHTML = foot;

            footEl.querySelector("[data-next]")?.addEventListener("click", (e) => go(Number(e.currentTarget.dataset.next)));

            stageEl.querySelectorAll("[data-bet]").forEach((b) => {
                b.onclick = () => {
                    state.betPick = Number(b.dataset.bet);
                    sfx.loss();
                    shakePhone();
                    pulseFlash("neg");
                    tg.haptic("warning");
                    render();
                };
            });

            stageEl.querySelector("[data-wipe]")?.addEventListener("click", () => {
                state.receiptOpen = true;
                sfx.slam();
                shakePhone();
                pulseFlash("neg");
                fx.burst("#e5484d", 0.5, 0.72, 16);
                tg.haptic("heavy");
                render();
            });

            stageEl.querySelector("[data-pie]")?.addEventListener("click", () => {
                state.pieDone = true;
                sfx.coin();
                pulseFlash("pos");
                fx.burst("#e3b456", 0.5, 0.76, 14);
                tg.haptic("success");
                render();
            });

            stageEl.querySelector("[data-crash]")?.addEventListener("click", () => {
                state.crashTested = true;
                sfx.crashLock();
                shakePhone();
                pulseFlash("neg");
                fx.burst("#4cc38a", 0.5, 0.45, 22);
                tg.haptic("heavy");
                render();
            });

            stageEl.querySelector("[data-zoom]")?.addEventListener("click", () => {
                sfx.tick();
                lbEl.hidden = false;
            });

            stageEl.querySelectorAll("[data-tier]").forEach((b) => {
                b.onclick = () => {
                    const found = START_TIERS.find((t) => t.id === b.dataset.tier);
                    if (!found) return;
                    state.tier = found;
                    stageEl.querySelectorAll("[data-tier]").forEach((el) => {
                        const on = el === b;
                        el.classList.toggle("on", on);
                        el.setAttribute("aria-checked", on ? "true" : "false");
                    });
                    const note = stageEl.querySelector("[data-cap-note]");
                    if (note) note.textContent = found.note;
                    sfx.tick();
                    tg.haptic("light");
                };
            });

            footEl.querySelector('[data-act="anketa"]')?.addEventListener("click", () => {
                sfx.coin();
                tg.haptic("success");
                finish("anketa");
            });
            footEl.querySelector('[data-act="runner"]')?.addEventListener("click", () => {
                sfx.page();
                tg.haptic("success");
                finish(replay ? "menu" : "run");
            });

            if (state.step === 1 && !state.receiptOpen) mountFoilCanvas();
        }

        syncBackdrop(true);
        render();
    });
}
