// Учебный эфир станции. Контрольные точки принадлежат родительскому профилю.
const params = new URLSearchParams(location.search);
const embedded = params.get("play") === "1";
const preview = params.get("preview") === "1";
const inGame = embedded && window.parent !== window;
const initStep = params.get("step") || "";

// Пробрасываем безопасные отступы Telegram Fullscreen (Bot API 8.0+) из родительского окна в iframe
function applySafeArea(top, bottom) {
  const t = Math.max(0, Math.min(180, Number(top) || 0));
  const b = Math.max(0, Math.min(80, Number(bottom) || 0));
  document.documentElement.style.setProperty("--safe-top", `${t}px`);
  document.documentElement.style.setProperty("--safe-bottom", `${b}px`);
}
applySafeArea(params.get("safeTop"), params.get("safeBottom"));
let lastPrizeMsg = null;
function applyPrizeMsg() {
  if (!lastPrizeMsg || !inGame || preview) return;
  const place = $("station-prize");
  if (!place) return;
  place.textContent = lastPrizeMsg.text;
  place.classList.toggle("confirmed", lastPrizeMsg.confirmed === true);
}
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.source !== window.parent) return;
  if (e.data?.type === "station-prize" && inGame && !preview) {
    if (typeof e.data.text === "string") {
      lastPrizeMsg = { text: e.data.text, confirmed: e.data.confirmed === true };
      applyPrizeMsg();
    }
    return;
  }
  if (e.data?.type !== "safe-area") return;
  applySafeArea(e.data.top, e.data.bottom);
});
window.addEventListener("pagehide", () => {
  if (audioCtx) { try { audioCtx.close(); } catch {} audioCtx = null; }
});

const HERO = {
  natasha: "../../img/heroes/mizulina.webp",
  pavel: "../../img/heroes/pavel.jpg",
  speedy: "../../img/heroes/speedy.webp",
};

const COMIC_PANELS = [
  {
    idx: 0,
    tag: "01 · На пирожках",
    art: "../../img/comic/pies.jpg",
    alt: "Павел объясняет Спиди принцип разницы цен на примере ларька и кафе",
    bubbles: [
      {
        who: "Павел Инаков",
        role: "pavel",
        text: "Объясню на пирожках. В ларьке слева пирожок стоит 80 ₽, а через дорогу в кафе — 100 ₽.",
      },
      {
        who: "Спиди",
        role: "speedy",
        text: "Беру слева за 80 ₽, сразу отдаю справа за 100 ₽ — в кармане +20 ₽?",
      },
    ],
    statLeftLabel: "Ларёк → Кафе",
    statLeftVal: "80 ₽ → 100 ₽",
    statRightLabel: "Разница сразу",
    statRightVal: "+20 ₽",
    statRightTone: "pos",
    cta: "Понял, а при чём тут биржа",
  },
  {
    idx: 1,
    tag: "02 · То же самое с золотом",
    art: "../../img/comic/gold.jpg",
    alt: "Павел и Спиди держат два связанных слитка золота, пока график позади падает вниз",
    bubbles: [
      {
        who: "Павел Инаков",
        role: "pavel",
        text: "С золотом так же. На Мосбирже оно 8 000 ₽, на мировом рынке — 8 320 ₽. Берём обе сделки в одну секунду.",
      },
      {
        who: "Спиди",
        role: "speedy",
        text: "А если курс рухнет вниз, как на графике сзади?",
      },
      {
        who: "Павел Инаков",
        role: "pavel",
        text: "Неважно. Первая сделка упала, вторая выросла — они перекрыли друг друга. Разница +320 ₽ с грамма осталась у нас.",
      },
    ],
    statLeftLabel: "MOEX ↔ Мир",
    statLeftVal: "8 000 ₽ ↔ 8 320 ₽",
    statRightLabel: "Угадывать курс не надо",
    statRightVal: "+320 ₽/г",
    statRightTone: "pos",
    cta: "А в чём подвох",
  },
  {
    idx: 2,
    tag: "03 · Сканер Павла",
    art: "../../img/comic/scanner.jpg",
    alt: "Павел проецирует с телефона мятную 3D-полосу на улицу к Москва-Сити, Спиди готов к забегу",
    bubbles: [
      {
        who: "Спиди",
        role: "speedy",
        text: "Звучит просто, но руками я эти две цены никогда не поймаю…",
      },
      {
        who: "Павел Инаков",
        role: "pavel",
        text: "Поэтому у нас есть Сканер. Он сам находит разницу и подсвечивает полосу. Держи телефон — проверишь прямо сейчас в забеге.",
      },
    ],
    statLeftLabel: "Софт ПМБ · Сканер",
    statLeftVal: "3 окна сделки",
    statRightLabel: "Цель забега",
    statRightVal: "+57 000 ₽",
    statRightTone: "gold",
    cta: "Включить Сканер и бежать",
    final: true,
  },
];

// Заранее подгружаем кадры комикса в фоне, чтобы переключение было мгновенным.
for (const panel of COMIC_PANELS) {
  const pre = new Image();
  pre.decoding = "async";
  pre.src = panel.art;
}

const IC = {
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  thumbDown: '<path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/>',
  msg: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" x2="12" y1="2" y2="15"/>',
  volOn: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  volOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  chevUp: '<path d="m18 15-6-6-6 6"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  arrowUp: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  eraser: '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
};
const ic = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[name] || ""}</svg>`;
const $ = (id) => document.getElementById(id);
const html = (s) => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild; };
const fmt = (n) => (n < 0 ? "−" : "") + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
const signed = (n) => (n > 0 ? "+" : "") + fmt(n);

function postParent(msg) {
  if (!embedded || window.parent === window) return;
  try { window.parent.postMessage(msg, location.origin); } catch {}
}

let toastT = 0;
function showToast(text) {
  const el = $("tt-toast");
  el.textContent = text;
  el.classList.add("on");
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove("on"), 1800);
}

// ---------- Синтезированный звук ----------
let audioCtx = null;
let soundOn = true;
function ensureAudio() {
  if (!soundOn) return null;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  } catch { return null; }
}
const sfx = {
  lastScratch: 0,
  scratch() {
    const now = performance.now();
    if (now - this.lastScratch < 55) return;
    this.lastScratch = now;
    const ctx = ensureAudio(); if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * 0.03);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1850;
    const g = ctx.createGain(); g.gain.value = 0.05;
    src.connect(f).connect(g).connect(ctx.destination); src.start();
  },
  tick() {
    const ctx = ensureAudio(); if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(620, ctx.currentTime);
    g.gain.setValueAtTime(0.035, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.045);
  },
  slice() {
    const ctx = ensureAudio(); if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(210, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(52, ctx.currentTime + 0.14);
    g.gain.setValueAtTime(0.18, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.17);
  },
  bust() {
    const ctx = ensureAudio(); if (!ctx) return;
    [320, 210].forEach((hz, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sawtooth"; const t = ctx.currentTime + i * 0.09;
      o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * 0.62, t + 0.22);
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 820;
      g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(f).connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.25);
    });
  },
  join() {
    const ctx = ensureAudio(); if (!ctx) return;
    [523.25, 659.25, 783.99].forEach((hz, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; const t = ctx.currentTime + i * 0.08;
      o.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.28);
    });
  },
};

// ---------- Чат зрителей ----------
const COLORS = ["#c9a768", "#7aa2d4", "#6ab38c", "#c9859e", "#9aa1b2", "#cf996b"];
// ---------- Лёгкий слой реакций и частиц фольги ----------
function startFX(canvas) {
  const ctx = canvas.getContext("2d");
  const particles = [];
  let W = 390, H = 800, dpr = 1;
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    W = r.width || 390; H = r.height || 800; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  new ResizeObserver(resize).observe(canvas); resize();

  function spawnReaction(kind = "heart", burst = 1) {
    for (let i = 0; i < burst; i++) {
      particles.push({
        type: kind === "bust" ? "bust" : "heart",
        x: W - 24 + (Math.random() - 0.5) * 16,
        y: H - 64 + (Math.random() - 0.5) * 12,
        vy: -(48 + Math.random() * 28),
        phase: Math.random() * Math.PI * 2,
        amp: 6 + Math.random() * 8,
        size: 5.5 + Math.random() * 2.5,
        color: kind === "bust" ? "#e5484d" : kind === "gold" ? "#e3b456" : "#e5484d",
        t: 0, life: 1.9 + Math.random() * 0.5,
      });
    }
  }
  function spawnFlakes(x, y) {
    for (let i = 0; i < 3; i++) {
      particles.push({
        type: "flake", x, y,
        vx: (Math.random() - 0.5) * 56, vy: -14 - Math.random() * 28,
        size: 2 + Math.random() * 2, color: i % 2 ? "#dcdfe8" : "#bfc5d4",
        t: 0, life: 0.36 + Math.random() * 0.14,
      });
    }
  }

  function drawHeart(x, y, s, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.35);
    ctx.bezierCurveTo(x - s, y - s * 0.35, x - s * 0.55, y - s * 1.15, x, y - s * 0.4);
    ctx.bezierCurveTo(x + s * 0.55, y - s * 1.15, x + s, y - s * 0.35, x, y + s * 0.35);
    ctx.fill();
  }
  function drawBust(x, y, s, color) {
    ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - s * 0.4, y - s * 0.4); ctx.lineTo(x + s * 0.4, y + s * 0.4);
    ctx.moveTo(x + s * 0.4, y - s * 0.4); ctx.lineTo(x - s * 0.4, y + s * 0.4);
    ctx.stroke();
  }

  let last = performance.now(), running = false;
  function wake() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, W, H);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.t += dt;
      if (p.t >= p.life) { particles.splice(i, 1); continue; }
      const ratio = p.t / p.life;
      if (p.type === "flake") {
        p.vy += 220 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        ctx.globalAlpha = 1 - ratio;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else {
        p.y += p.vy * dt;
        const x = p.x + Math.sin(p.t * 2.6 + p.phase) * p.amp;
        ctx.globalAlpha = p.t < 0.2 ? p.t / 0.2 : (1 - ratio) * 0.72;
        if (p.type === "bust") drawBust(x, p.y, p.size, p.color);
        else drawHeart(x, p.y, p.size, p.color);
      }
    }
    ctx.globalAlpha = 1;
    if (particles.length) requestAnimationFrame(frame);
    else running = false;
  }
  const origSpawnReaction = spawnReaction;
  const origSpawnFlakes = spawnFlakes;
  return {
    spawnReaction: (...args) => { origSpawnReaction(...args); wake(); },
    spawnFlakes: (...args) => { origSpawnFlakes(...args); wake(); },
  };
}

// ---------- Смена эмоций Наташи ----------
const sceneEl = $("scene");
const POSES = { smug: $("img-smug"), talk: $("img-talk"), nervous: $("img-nervous"), panic: $("img-panic") };
let calmTimer = null;
function showPose(name) {
  if (name !== "smug" && calmTimer) { clearTimeout(calmTimer); calmTimer = null; }
  for (const [k, el] of Object.entries(POSES)) el.classList.toggle("on", k === name);
}
function enterCalm(targetPose = "talk") {
  if (calmTimer) { clearTimeout(calmTimer); calmTimer = null; }
  showPose("smug");
  calmTimer = later(() => { calmTimer = null; if (!S.busted) showPose(targetPose); }, 650);
}

// ---------- Состояние ----------
const S = {
  round: 0, busted: false, likes: 4210, comments: 318, shares: 94, timers: [],
};
const later = (fn, ms) => { const id = setTimeout(fn, ms); S.timers.push(id); return id; };
const clearTimers = () => {
  if (calmTimer) { clearTimeout(calmTimer); calmTimer = null; }
  S.timers.splice(0).forEach(clearTimeout);
};

function reportStep(step) {
  sceneEl.dataset.state = step;
  postParent({ type: "chapter-step", step });
}

document.querySelectorAll("[data-icon]").forEach((el) => { el.innerHTML = ic(el.dataset.icon); });
$("host-ava").style.backgroundImage = `url(${HERO.natasha})`;
$("btn-exit").innerHTML = ic(inGame ? "close" : "rotate");
$("btn-exit").setAttribute("aria-label", inGame ? "В меню" : "Начать эфир заново");
$("rail-like-ic").innerHTML = ic("heart");
$("tt-cmt-send").innerHTML = ic("arrowUp");
const updateSoundBtn = () => {
  const svg = ic(soundOn ? "volOn" : "volOff");
  $("btn-sound").innerHTML = svg;
  const comicSound = $("cm-sound");
  if (comicSound) comicSound.innerHTML = svg;
};
updateSoundBtn();
$("btn-sound").onclick = () => { soundOn = !soundOn; updateSoundBtn(); if (soundOn) sfx.tick(); };
$("btn-exit").onclick = () => {
  if (inGame) postParent({ type: "chapter-exit" });
  else startRound(0);
};

const fx = startFX($("tt-fx"));

function setCaption(who, text, panic = false) {
  const box = $("tt-caption");
  box.className = "tt-sub" + (panic ? " panic" : "");
  $("cap-who").textContent = who + ":";
  $("cap-text").textContent = text;
}
function addComment(text, { mine = false, user = "Лена" } = {}) {
  const u = mine ? "Вы" : user;
  const col = mine ? "#e3b456" : COLORS[u.length % COLORS.length];
  const cls = mine ? "mine" : "";
  const row = html(`<div class="tt-c ${cls}">
    <span class="tt-c-dot" style="background:${col}"></span>
    <span class="tt-c-body"><b></b></span>
  </div>`);
  row.querySelector(".tt-c-dot").textContent = (u[0] || "?").toUpperCase();
  row.querySelector(".tt-c-body b").textContent = u;
  row.querySelector(".tt-c-body").append(document.createTextNode(text));
  const box = $("tt-chat");
  box.append(row);
  while (box.children.length > 6) box.firstElementChild.remove();
  S.comments++;
  $("rail-cmt-n").textContent = fmt(S.comments);
}
function quickComments(first, second) {
  [...quickBar.children].forEach((button, i) => { button.textContent = i ? second : first; });
}

function renderRound1(restored = false) {
  S.busted = false;
  sceneEl.classList.remove("split", "offline", "comic");
  const comicEl = $("tt-comic");
  if (comicEl) { comicEl.hidden = true; comicEl.replaceChildren(); }
  sceneEl.dataset.state = "intro";
  $("broadcast-name").textContent = "Наташа";
  $("on-air").textContent = "Эфир";
  $("host-ava").style.backgroundImage = `url(${HERO.natasha})`;
  $("viewers").textContent = fmt(1482);
  $("rail-like-ic").innerHTML = ic("heart");
  $("tt-chat").replaceChildren();
  addComment("А нижнюю строчку покажешь?", { user: "Лена" });
  quickComments("Что под фольгой?", "Можно весь чек?");
  setCaption("Наташа", "Смотри, на золоте у меня плюс 184 тысячи. Вот чек.");
  $("tt-foot-hint").textContent = "1 / 2";
  enterCalm("talk");

  const wrap = html(`<div class="tt-stack">
    <div class="slip" data-k="card">
      <div class="slip-head">
        <div>
          <span class="slip-meta">Золото · первая сделка</span>
          <div class="slip-plus">+184 000 ₽</div>
        </div>
        <div class="slip-right">
          <button class="slip-quick" type="button" data-k="quick">Стереть</button>
          <span class="st-badge light" data-k="badge" style="display:none">Чек раскрыт</span>
        </div>
      </div>
      <div class="slip-foil">
        <div class="slip-reveal-col" aria-hidden="true"><small>Вторая сделка</small><b>−211 000 ₽</b></div>
        <div class="slip-reveal-col r" aria-hidden="true"><small>Итог дня</small><b>−27 000 ₽</b></div>
        <canvas class="slip-cv" data-k="cv"></canvas>
        <div class="slip-cue" data-k="cue"><span>${ic("eraser")} Проведи по фольге</span></div>
      </div>
    </div>
    <div data-k="invite-slot"></div>
  </div>`);

  $("tt-stage").replaceChildren(wrap);
  const cv = wrap.querySelector('[data-k="cv"]');
  const cue = wrap.querySelector('[data-k="cue"]');
  const quickBtn = wrap.querySelector('[data-k="quick"]');
  const badge = wrap.querySelector('[data-k="badge"]');
  const inviteSlot = wrap.querySelector('[data-k="invite-slot"]');

  const ctx = cv.getContext("2d", { willReadFrequently: true });
  let W = 320, H = 58, down = false, done = false, nervousShown = false, lastX = 0, lastY = 0;

  function initFoil() {
    const r = cv.getBoundingClientRect();
    W = Math.max(200, Math.round(r.width)); H = Math.max(54, Math.round(r.height));
    cv.width = W; cv.height = H;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#cfd5e2";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(110,120,142,0.22)"; ctx.lineWidth = 8;
    for (let x = -H; x < W + H; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H * 0.65, H); ctx.stroke(); }
  }
  requestAnimationFrame(initFoil);

  function reveal() {
    if (done) return;
    done = true; S.busted = true;
    cv.classList.add("cleared");
    cue.classList.add("off");
    wrap.querySelectorAll(".slip-reveal-col").forEach(col => col.removeAttribute("aria-hidden"));
    quickBtn.style.display = "none";
    badge.style.display = "inline-flex";
    requestAnimationFrame(() => badge.classList.add("on"));
    showPose("panic");
    $("viewers").textContent = fmt(2140);
    setCaption("Наташа", "Да, это обе мои сделки. Нижнюю строку я закрыла.");
    addComment("Теперь вижу итог дня. Минус 27 тысяч.", { user: "Лена" });
    if (!restored) { sfx.bust(); fx.spawnReaction("bust", 3); }
    const inv = html(`<button class="g-cta" type="button" id="btn-accept-pavel">Подключить Павла к эфиру ${ic("arrow")}</button>`);
    inviteSlot.replaceChildren(inv);
    // После стирания WebView иногда подавляет click и у следующего тапа.
    // Свайп, начатый на фольге, не считается нажатием на приглашение.
    let touch;
    inv.addEventListener("touchstart", event => {
      touch = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    inv.ontouchcancel = () => { touch = null; };
    inv.addEventListener("touchend", event => {
      const end = event.changedTouches[0];
      const tapped = touch && end && touch.identifier === end.identifier && Math.hypot(end.clientX - touch.clientX, end.clientY - touch.clientY) <= 10;
      touch = null;
      if (!tapped) return;
      // Не даём WebView послать click в кнопку расчёта, которая появится на этом месте.
      event.preventDefault();
      startRound(1);
    }, { passive: false });
    inv.onclick = () => { if (inv.isConnected) startRound(1); };
    reportStep("single-result");
  }

  function scratchAt(clientX, clientY, connect) {
    if (done) return;
    const r = cv.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * W;
    const y = ((clientY - r.top) / r.height) * H;
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = ctx.fillStyle = "#000";
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 36;
    ctx.beginPath();
    if (connect) { ctx.moveTo(lastX, lastY); ctx.lineTo(x, y); ctx.stroke(); }
    else { ctx.arc(x, y, 18, 0, Math.PI * 2); ctx.fill(); }
    lastX = x; lastY = y;
    cue.classList.add("off");
    const dev = sceneEl.getBoundingClientRect();
    fx.spawnFlakes(clientX - dev.left, clientY - dev.top);
    sfx.scratch();

    const data = ctx.getImageData(0, 0, W, H).data;
    let clear = 0, total = 0;
    for (let i = 3; i < data.length; i += 32) { total++; if (data[i] < 40) clear++; }
    const ratio = clear / Math.max(1, total);
    if (ratio >= 0.08 && !nervousShown) {
      nervousShown = true;
      showPose("nervous");
      setCaption("Наташа", "Подожди, там ещё одна сделка…", true);
    }
    if (ratio >= 0.32) reveal();
  }

  cv.addEventListener("pointerdown", (e) => { down = true; cv.setPointerCapture(e.pointerId); scratchAt(e.clientX, e.clientY, false); });
  cv.addEventListener("pointermove", (e) => { if (down) scratchAt(e.clientX, e.clientY, true); });
  cv.addEventListener("pointerup", () => { down = false; });
  cv.addEventListener("pointercancel", () => { down = false; });
  quickBtn.onclick = reveal;
  if (restored) reveal();
}

// ---------- Часть 1 · Комикс Паши «На пирожках» (3 кадра) ----------
let comicTouch = null;
const comicHost = $("tt-comic");
comicHost.addEventListener("touchstart", (e) => {
  if (e.touches.length !== 1 || e.target.closest("button")) { comicTouch = null; return; }
  comicTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
comicHost.addEventListener("touchend", (e) => {
  if (!comicTouch || S.round < 1) return;
  const end = e.changedTouches[0];
  const dx = end.clientX - comicTouch.x;
  const dy = end.clientY - comicTouch.y;
  comicTouch = null;
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
  if (dx < 0 && S.round < 3) { sfx.tick(); startRound(S.round + 1); }
  else if (dx > 0 && S.round > 1) { sfx.tick(); startRound(S.round - 1); }
}, { passive: true });

function renderComicPanel(panelIdx) {
  const panel = COMIC_PANELS[Math.max(0, Math.min(COMIC_PANELS.length - 1, panelIdx))];
  const isFinal = !!panel.final;
  S.busted = true;
  sceneEl.classList.remove("split", "offline");
  sceneEl.classList.add("comic");
  comicHost.hidden = false;

  const progress = COMIC_PANELS.map((p, i) => {
    const cls = i < panel.idx ? "done" : i === panel.idx ? "on" : "";
    return `<button type="button" class="cm-seg ${cls}" data-jump="${i + 1}" aria-label="Кадр ${i + 1} из ${COMIC_PANELS.length}"></button>`;
  }).join("");

  const bubblesHtml = panel.bubbles.map((b, i) => `
    <div class="cm-bubble is-${b.role}" style="--d:${i * 55}ms">
      <img class="cm-ava" src="${HERO[b.role]}" alt="${b.who}">
      <div class="cm-btext">
        <span class="cm-who">${b.who}</span>
        <p>${b.text}</p>
      </div>
    </div>
  `).join("");

  const footerActions = isFinal ? `
    ${inGame && !preview ? '<p class="cm-prize" id="station-prize" role="status"></p>' : ""}
    <button class="cm-cta" type="button" data-a="scanner">${panel.cta} ${ic("arrow")}</button>
    <div class="cm-sub-actions">
      ${!preview ? '<button class="cm-ghost" type="button" data-a="lead">Анкета · +2 500 NSS</button>' : ""}
      <button class="cm-ghost" type="button" data-a="done">${preview ? "Закрыть просмотр" : inGame ? "В меню" : "Начать заново"}</button>
    </div>
  ` : `
    <button class="cm-cta" type="button" data-next="${panel.idx + 2}">${panel.cta} ${ic("arrow")}</button>
  `;

  comicHost.innerHTML = `
    <header class="cm-top">
      <div class="cm-top-l">
        ${panel.idx > 0
          ? `<button class="tt-icon-btn" type="button" data-back="${panel.idx}" aria-label="Предыдущий кадр">${ic("arrowLeft")}</button>`
          : `<span class="cm-step-pill num">${panel.idx + 1} / ${COMIC_PANELS.length}</span>`}
        <div class="cm-prog" role="tablist" aria-label="Кадры комикса">${progress}</div>
      </div>
      <div class="cm-top-r">
        <button class="tt-icon-btn" id="cm-sound" type="button" aria-label="Звук">${ic(soundOn ? "volOn" : "volOff")}</button>
        <button class="tt-icon-btn" id="cm-exit" type="button" aria-label="${inGame ? "В меню" : "Начать эфир заново"}">${ic(inGame ? "close" : "rotate")}</button>
      </div>
    </header>

    <div class="cm-body">
      <figure class="cm-frame">
        <img class="cm-art" src="${panel.art}" alt="${panel.alt}">
        <figcaption class="cm-tag num">${panel.tag}</figcaption>
      </figure>

      <div class="cm-dialogue">${bubblesHtml}</div>

      <div class="cm-strip num">
        <div class="cm-stat">
          <small>${panel.statLeftLabel}</small>
          <b>${panel.statLeftVal}</b>
        </div>
        <div class="cm-stat r is-${panel.statRightTone}">
          <small>${panel.statRightLabel}</small>
          <b>${panel.statRightVal}</b>
        </div>
      </div>
    </div>

    <footer class="cm-foot">
      ${footerActions}
    </footer>
  `;

  comicHost.querySelector("#cm-sound").onclick = () => {
    soundOn = !soundOn;
    updateSoundBtn();
    if (soundOn) sfx.tick();
  };
  comicHost.querySelector("#cm-exit").onclick = () => {
    if (inGame) postParent({ type: "chapter-exit" });
    else startRound(0);
  };
  comicHost.querySelector("[data-back]")?.addEventListener("click", () => {
    sfx.tick();
    startRound(panel.idx);
  });
  comicHost.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.onclick = () => {
      const target = Number(btn.dataset.jump);
      if (target && target !== S.round) { sfx.tick(); startRound(target); }
    };
  });

  if (!isFinal) {
    comicHost.querySelector("[data-next]").onclick = () => {
      sfx.tick();
      startRound(panel.idx + 2);
    };
  } else {
    applyPrizeMsg();
    let submitted = false;
    function finish(mode) {
      if (!inGame) {
        if (mode === "lead") showToast("Анкета доступна в основной игре");
        else if (mode === "scanner") {
          window.location.href = "../../index.html?scanner=1";
        } else {
          startRound(0);
        }
        return;
      }
      if (submitted) return;
      submitted = true;
      postParent(preview ? { type: "chapter-exit" } : {
        type: "chapter-complete",
        outcome: "paired",
        openLead: mode === "lead",
        openScanner: mode === "scanner",
      });
    }
    comicHost.querySelector('[data-a="scanner"]')?.addEventListener("click", () => { sfx.join(); finish("scanner"); });
    comicHost.querySelector('[data-a="lead"]')?.addEventListener("click", () => finish("lead"));
    comicHost.querySelector('[data-a="done"]')?.addEventListener("click", () => finish("done"));
  }

  reportStep(isFinal ? "pair-result" : "pair-ready");
}

function startRound(idx, restored = false) {
  clearTimers();
  setQuickOpen(false);
  const prev = S.round;
  S.round = idx;
  if (idx === 0) renderRound1(restored);
  else {
    if (prev === 0 && idx === 1 && !restored) sfx.join();
    renderComicPanel(idx - 1);
  }
}

// ---------- Интерактивные комментарии зрителя в эфир ----------
const cmtForm = $("tt-composer");
const cmtInput = $("tt-cmt-in");
const cmtSend = $("tt-cmt-send");
const footHint = $("tt-foot-hint");
const quickBar = $("tt-quick-bar");
const railCmt = $("rail-cmt");

function setQuickOpen(open) {
  quickBar.hidden = !open;
  railCmt.classList.toggle("active", open);
}
function syncComposer() {
  const hasText = cmtInput.value.trim().length > 0;
  cmtSend.hidden = !hasText;
  footHint.hidden = hasText;
}
function sendUserComment(raw) {
  const text = String(raw || "").trim().slice(0, 64);
  if (!text) return;
  addComment(text, { mine: true, user: "Вы" });
  fx.spawnReaction(S.round >= 1 ? "gold" : "heart", 1);
  sfx.tick();
  cmtInput.value = "";
  syncComposer();
  setQuickOpen(false);
  const responses = {
    "Что под фольгой?": "Там вторая сделка и итог дня.",
    "Можно весь чек?": "Проведи по нижней полоске чека.",
    "Как считали продажу?": "Продал за 8 320, выкупил за 8 100. Осталось 220 ₽.",
    "А комиссии?": "Здесь суммы до расходов. Комиссии за обе сделки нужно вычесть.",
  };
  if (responses[text]) addComment(responses[text], { user: S.round ? "Павел" : "Лена" });
}

cmtInput.addEventListener("input", syncComposer);
cmtInput.addEventListener("focus", () => setQuickOpen(true));
cmtInput.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { e.stopPropagation(); cmtInput.blur(); setQuickOpen(false); }
});
cmtForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendUserComment(cmtInput.value);
  cmtInput.blur();
});
railCmt.onclick = () => {
  const open = quickBar.hidden;
  setQuickOpen(open);
  if (open) cmtInput.focus();
  sfx.tick();
};
quickBar.querySelectorAll(".tt-qchip").forEach((btn) => {
  btn.addEventListener("pointerdown", (e) => e.preventDefault());
  btn.addEventListener("click", () => sendUserComment(btn.textContent));
});
document.addEventListener("pointerdown", (e) => {
  if (quickBar.hidden) return;
  if (e.target.closest("#tt-composer, #tt-quick-bar, #rail-cmt")) return;
  setQuickOpen(false);
});

$("rail-like").onclick = () => {
  S.likes += 1;
  $("rail-like-n").textContent = (S.likes / 1000).toFixed(1).replace(".", ",") + "к";
  $("rail-like").classList.add("liked");
  fx.spawnReaction(S.busted && S.round === 0 ? "bust" : S.round >= 1 ? "gold" : "heart", 3);
  sfx.tick();
};
$("rail-share").onclick = async () => {
  try {
    await navigator.clipboard.writeText(new URL("../../", location.href).href);
  } catch {
    showToast("Браузер запретил копирование ссылки");
    return;
  }
  $("rail-share-n").textContent = fmt(++S.shares);
  showToast("Ссылка на игру скопирована");
};
$("cam-host").addEventListener("dblclick", () => $("rail-like").click());

document.addEventListener("keydown", (e) => {
  if (!inGame || !["Escape", "Backspace"].includes(e.key) || e.target === cmtInput) return;
  e.preventDefault();
  postParent({ type: "chapter-exit" });
});

if (initStep === "pair-result") startRound(3, true);
else if (initStep === "pair-ready") startRound(1, true);
else startRound(0, initStep === "single-result");
