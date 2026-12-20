// 3D-забег со «Сканером Паши» прямо внутри основного 3D-движка игры (js/game.js).
// Первые 45 м игрок осваивает управление до включения подсветки.
// Со следующего участка: 3D-волна сканера, живой мятно-золотой GPS-коридор, обходящий реальные машины/фуры/барьеры,
//                 красные 3D-рамки опасности над препятствиями и 3 сделки до +57 000 ₽ чистыми.
// После третьих ворот: замедление, расчёт сделок и выбор дальнейшего действия.

import * as THREE from "./vendor/three.module.js";
import { obstacleThreat } from "./chase-mission.js";
import { openPmbAnketa } from "./anketa.js";
import { tg } from "./tg.js";

const SCAN_ACTIVATE_AT = 45;

const VOLUME = 50;
const ROUND_TRIP_FEE = 2000;
const number = new Intl.NumberFormat("ru-RU");
const fmtRub = (n) => `+${number.format(Math.round(n))} ₽`;
const DEALS = [
    {
        dropAt: 88, buy: 8000, sell: 8320,
        pillar: "Сканер",
        shortRub: "+14к",
        gateTitle: "1 · Сканер спреда",
        afterLine: "Сканер сам поймал разницу. Впереди второе окно — без ночных свопов.",
    },
    {
        dropAt: 168, buy: 7880, sell: 8300,
        pillar: "0 ₽ свопы",
        shortRub: "+19к",
        gateTitle: "2 · 0 ₽ свопы ПМБ",
        afterLine: "На спецусловиях ПМБ ночь не съедает прибыль. Осталось третье окно — проп.",
    },
    {
        dropAt: 248, buy: 7900, sell: 8420,
        pillar: "Проп до 1 млн",
        shortRub: "+24к",
        gateTitle: "3 · Проп до 1 млн",
        afterLine: "Все три окна закрыты · +57 000 ₽. Заходим в офис в Москва-Сити.",
    },
].map((item, i) => {
    const spread = item.sell - item.buy;
    const addRub = spread * VOLUME - ROUND_TRIP_FEE;
    return {
        ...item,
        spread,
        addRub,
        slot: item.pillar,
        gateSub: `${number.format(item.buy)} → ${number.format(item.sell)} · ${fmtRub(addRub)}`,
        toastTitle: `${item.pillar} · ${fmtRub(addRub)}`,
        toastSub: `${spread} ₽ × ${VOLUME} г − ${number.format(ROUND_TRIP_FEE)} ₽`,
    };
});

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
        note: "Сразу полный рабочий объём на двух площадках и разбор сделок с командой.",
    },
];

const ICO_CHECK = `<svg class="sm-chk" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
const ICO_ARROW = `<svg class="sm-arr" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`;


function drawRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
}

function makeCanvasTex(w, h, draw) {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    draw(cv.getContext("2d"), w, h);
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

function makeChevronMat() {
    const tex = makeCanvasTex(192, 192, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = "#3fd2c3";
        ctx.lineWidth = 20;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(32, 140);
        ctx.lineTo(w / 2, 46);
        ctx.lineTo(w - 32, 140);
        ctx.stroke();
        ctx.strokeStyle = "#e3b456";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(60, 134);
        ctx.lineTo(w / 2, 78);
        ctx.lineTo(w - 60, 134);
        ctx.stroke();
    });
    return {
        tex,
        mat: new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            toneMapped: false,
        }),
    };
}

function makeDangerSpriteMat() {
    const tex = makeCanvasTex(256, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        // Clean red AR corner brackets + minimal danger tag
        ctx.strokeStyle = "#e5484d";
        ctx.lineWidth = 8;
        const pad = 16, len = 28;
        ctx.beginPath();
        ctx.moveTo(pad, pad + len); ctx.lineTo(pad, pad); ctx.lineTo(pad + len, pad);
        ctx.moveTo(w - pad - len, pad); ctx.lineTo(w - pad, pad); ctx.lineTo(w - pad, pad + len);
        ctx.moveTo(pad, h - pad - len); ctx.lineTo(pad, h - pad); ctx.lineTo(pad + len, h - pad);
        ctx.moveTo(w - pad - len, h - pad); ctx.lineTo(w - pad, h - pad); ctx.lineTo(w - pad, h - pad - len);
        ctx.stroke();

        ctx.fillStyle = "rgba(18, 12, 14, 0.88)";
        drawRoundRect(ctx, 44, 38, w - 88, 52, 12);
        ctx.fill();
        ctx.strokeStyle = "rgba(229, 72, 77, 0.75)";
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = "#ff9ea1";
        ctx.font = '600 26px "Inter Tight", "Segoe UI", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("Объезд", w / 2, h / 2 + 1);
    });
    return {
        tex,
        mat: new THREE.SpriteMaterial({
            map: tex,
            transparent: true,
            depthWrite: false,
            fog: false,
            toneMapped: false,
        }),
    };
}

function makeDealGate(deal) {
    const group = new THREE.Group();
    const disposables = [];

    const pillarGeo = new THREE.BoxGeometry(0.14, 2.35, 0.14);
    const pillarMat = new THREE.MeshBasicMaterial({ color: 0x3fd2c3, transparent: true, opacity: 0.92, toneMapped: false });
    disposables.push(pillarGeo, pillarMat);
    for (const sx of [-0.76, 0.76]) {
        const p = new THREE.Mesh(pillarGeo, pillarMat);
        p.position.set(sx, 1.18, 0);
        group.add(p);
    }

    const archGeo = new THREE.TorusGeometry(0.76, 0.085, 8, 22, Math.PI);
    const archMat = new THREE.MeshBasicMaterial({ color: 0xe3b456, toneMapped: false });
    disposables.push(archGeo, archMat);
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.position.set(0, 2.32, 0);
    group.add(arch);

    const fieldGeo = new THREE.PlaneGeometry(1.42, 2.4);
    const fieldMat = new THREE.MeshBasicMaterial({
        color: 0x3fd2c3,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
    });
    disposables.push(fieldGeo, fieldMat);
    const field = new THREE.Mesh(fieldGeo, fieldMat);
    field.position.set(0, 1.25, 0);
    group.add(field);

    // Twin linked gold bullion floating in gate center
    const barGeo = new THREE.BoxGeometry(0.38, 0.2, 0.72);
    const barMat = new THREE.MeshStandardMaterial({
        color: 0xf4c54d,
        emissive: 0xd1941f,
        emissiveIntensity: 0.55,
        metalness: 0.7,
        roughness: 0.24,
    });
    disposables.push(barGeo, barMat);
    const bars = new THREE.Group();
    bars.position.set(0, 1.22, 0);
    const b1 = new THREE.Mesh(barGeo, barMat); b1.position.set(-0.26, 0, 0); b1.rotation.z = 0.15;
    const b2 = new THREE.Mesh(barGeo, barMat); b2.position.set(0.26, 0, 0); b2.rotation.z = -0.15;
    bars.add(b1, b2);
    group.add(bars);

    // Crisp 3D banner sprite over the archway
    const labelTex = makeCanvasTex(512, 128, (ctx, w, h) => {
        ctx.fillStyle = "rgba(11, 13, 20, 0.94)";
        drawRoundRect(ctx, 6, 8, w - 12, h - 16, 20);
        ctx.fill();
        ctx.strokeStyle = "#3fd2c3";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = "#eef0f5";
        ctx.font = '600 30px "Inter Tight", "Segoe UI", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(deal.gateTitle, w / 2, 46);
        ctx.fillStyle = "#4cc38a";
        ctx.font = '600 28px "Inter Tight", "Segoe UI", sans-serif';
        ctx.fillText(deal.gateSub, w / 2, 88);
    });
    const labelMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    disposables.push(labelTex, labelMat);
    const label = new THREE.Sprite(labelMat);
    label.position.set(0, 3.65, 0);
    label.scale.set(3.2, 0.8, 1);
    group.add(label);

    group.userData = { bars, disposables, deal };
    return group;
}

function disposeGroup(g) {
    if (!g) return;
    g.parent?.remove(g);
    if (g.userData?.disposables) {
        for (const d of g.userData.disposables) d.dispose?.();
    }
    g.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
                if (m.map) m.map.dispose();
                m.dispose();
            }
        }
    });
}

export class ScannerMission {
    constructor(game) {
        this.game = game;
        this.active = false;
        this.hud = null;
        this.root3D = null;
        this.chevrons = [];
        this.rails = [];
        this.dangerSprites = [];
        this.scanWave = null;
        this.dealGate = null;
        this.toastTimer = 0;
        this.resetState();
    }

    resetState() {
        this.scannerOn = false;
        this.waveT = 0;
        this.collected = 0;
        this.nextDealIdx = 0;
        this.nextDropAt = DEALS[0].dropAt;
        this.profit = 0;
        this.displayProfit = 0;
        this.guideLane = 1;
        this.scanIn = 0;
        this.threats = [];
        this.speedScale = 1;
        this.hitStop = 0;
        this.finishing = false;
        this.finishT = 0;
        this.finishShown = false;
    }

    ensureHud() {
        if (this.hud) return;
        // Подгружаем финальный комикс-кадр заранее во время забега.
        const pre = new Image();
        pre.decoding = "async";
        pre.src = "img/comic/moscowcity.jpg";

        const totalRub = DEALS.reduce((sum, deal) => sum + deal.addRub, 0);
        this.selectedTier = START_TIERS[1];

        const el = document.createElement("div");
        el.id = "scanner-hud";
        el.hidden = true;
        el.innerHTML = `
            <div class="sm-top">
                <div class="sm-card" data-sm="card">
                    <div class="sm-head">
                        <span class="sm-badge" data-sm="badge">Окна · 0/3</span>
                        <span class="sm-rub num" data-sm="rub">0 ₽</span>
                    </div>
                    <div class="sm-bar"><i data-sm="bar"></i></div>
                    <div class="sm-slots" data-sm="slots">
                        ${DEALS.map((d, i) => `<span class="sm-slot" data-p="${i}">${d.pillar}</span>`).join("")}
                    </div>
                </div>
                <div class="sm-comms" data-sm="comms">
                    <div class="sm-ava">
                        <img src="img/heroes/pavel.jpg" alt="Павел Инаков">
                        <span class="sm-dot" aria-hidden="true"></span>
                    </div>
                    <div class="sm-cbody">
                        <div class="sm-cname">Павел Инаков</div>
                        <div class="sm-cline" data-sm="line">Свайп вбок — смени полосу. Собери три окна системы.</div>
                    </div>
                </div>
            </div>
            <div class="sm-toast" data-sm="toast"></div>
            <div class="sm-finish" data-sm="finish" role="dialog" aria-modal="true" aria-labelledby="scanner-total" hidden>
                <div class="sm-fcard">
                    <div class="sm-fhero">
                        <img class="sm-fimg" src="img/comic/moscowcity.jpg" alt="Павел Инаков и Спиди в офисе в Москва-Сити у сейфа со слитками">
                        <div class="sm-fscrim" aria-hidden="true"></div>
                        <div class="sm-ftotal">
                            <div class="sm-ftotal-l">
                                <span class="sm-ftag">Офис · Москва-Сити</span>
                                <small>Итог за три окна</small>
                            </div>
                            <b class="num" id="scanner-total">${fmtRub(totalRub)}</b>
                        </div>
                    </div>
                    <div class="sm-fbody">
                        <div class="sm-fbubble">
                            <img class="sm-fbava" src="img/heroes/pavel.jpg" alt="Павел Инаков">
                            <div class="sm-fbtext">
                                <span>Павел Инаков</span>
                                <p>Вот так работает наша система вживую: Сканер, 0 ₽ свопы и проп. С каким стартом хочешь зайти?</p>
                            </div>
                        </div>
                        <div class="sm-pillars num" aria-label="Три кита системы">
                            ${DEALS.map(d => `<div class="sm-pil">${ICO_CHECK}<span>${d.pillar}</span><b>${d.shortRub}</b></div>`).join("")}
                        </div>
                        <div class="sm-cap-wrap">
                            <div class="sm-cap-label">Прикинь свой старт</div>
                            <div class="sm-caps" role="radiogroup" aria-label="Стартовый капитал">
                                ${START_TIERS.map((t, i) => `<button type="button" class="sm-cap${i === 1 ? " on" : ""}" data-tier="${t.id}" role="radio" aria-checked="${i === 1 ? "true" : "false"}">${t.label}</button>`).join("")}
                            </div>
                            <p class="sm-cap-note" data-sm="cap-note">${START_TIERS[1].note}</p>
                        </div>
                        <button type="button" class="sm-btn-main" data-sm="anketa">Хочу к Паше и Спиди · анкета (+2 500 NSS) ${ICO_ARROW}</button>
                        <div class="sm-factions">
                            <button type="button" class="sm-btn-sec" data-sm="free">В меню · забеги</button>
                            <button type="button" class="sm-btn-sec" data-sm="replay">Ещё раз со сканером</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(el);
        this.hud = el;

        const capButtons = [...el.querySelectorAll("[data-tier]")];
        const capNote = this.q("cap-note");
        capButtons.forEach((btn) => {
            btn.onclick = () => {
                const tier = START_TIERS.find((t) => t.id === btn.dataset.tier);
                if (!tier) return;
                this.selectedTier = tier;
                capButtons.forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle("on", active);
                    b.setAttribute("aria-checked", active ? "true" : "false");
                });
                if (capNote) capNote.textContent = tier.note;
                tg.haptic("light");
            };
        });

        el.querySelector('[data-sm="anketa"]').onclick = () => {
            const chosenCapital = this.selectedTier?.capital || "";
            this.stop();
            this.game.toMenuNow?.();
            openPmbAnketa(this.game, {
                extra: "После финала в Москва-Сити (Сканер Павла)",
                capital: chosenCapital,
            });
        };
        el.querySelector('[data-sm="replay"]').onclick = () => {
            this.stop();
            this.game.startScannerPreview?.();
        };
        el.querySelector('[data-sm="free"]').onclick = () => {
            this.stop();
            this.game.toMenuNow?.();
            this.game.hub?.toast?.("Свободные забеги, бусты и герои открыты");
        };
    }

    q(k) { return this.hud?.querySelector(`[data-sm="${k}"]`); }

    ensure3D() {
        if (this.root3D) return;
        const root = new THREE.Group();
        const chevGeo = new THREE.PlaneGeometry(1.18, 1.18);
        const { tex: chevTex, mat: chevMat } = makeChevronMat();
        this.chevrons = [];
        for (let i = 0; i < 12; i++) {
            const m = new THREE.Mesh(chevGeo, chevMat);
            m.rotation.x = -Math.PI / 2;
            m.position.set(0, 0.055, -2.6 - i * 3.1);
            m.visible = false;
            root.add(m);
            this.chevrons.push(m);
        }

        // Thin AR corridor side rails hugging the active scanner lane
        const railGeo = new THREE.PlaneGeometry(0.08, 3.0);
        const railMat = new THREE.MeshBasicMaterial({
            color: 0x3fd2c3,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
            toneMapped: false,
        });
        this.rails = [];
        for (let i = 0; i < 12; i++) {
            const pair = new THREE.Group();
            const l = new THREE.Mesh(railGeo, railMat);
            const r = new THREE.Mesh(railGeo, railMat);
            l.rotation.x = -Math.PI / 2; r.rotation.x = -Math.PI / 2;
            l.position.x = -0.74; r.position.x = 0.74;
            pair.add(l, r);
            pair.position.set(0, 0.045, -2.6 - i * 3.1);
            pair.visible = false;
            root.add(pair);
            this.rails.push(pair);
        }

        const { tex: dangerTex, mat: dangerMat } = makeDangerSpriteMat();
        this.dangerSprites = [];
        for (let i = 0; i < 4; i++) {
            const sp = new THREE.Sprite(dangerMat);
            sp.scale.set(1.65, 0.82, 1);
            sp.visible = false;
            root.add(sp);
            this.dangerSprites.push(sp);
        }

        // Expanding 3D radar scan sweep plane across all 3 lanes
        const waveGeo = new THREE.PlaneGeometry(6.8, 1.8);
        const waveMat = new THREE.MeshBasicMaterial({
            color: 0x3fd2c3,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
        });
        const wave = new THREE.Mesh(waveGeo, waveMat);
        wave.rotation.x = -Math.PI / 2;
        wave.position.set(0, 0.14, 0);
        wave.visible = false;
        root.add(wave);
        this.scanWave = wave;

        root.userData.disposables = [chevGeo, chevTex, chevMat, railGeo, railMat, dangerTex, dangerMat, waveGeo, waveMat];
        this.game.scene.add(root);
        this.root3D = root;
    }

    dropGate() {
        if (!this.dealGate) return;
        disposeGroup(this.dealGate);
        this.dealGate = null;
    }

    showToast(title, sub) {
        const el = this.q("toast");
        if (!el) return;
        el.innerHTML = `<b>${title}</b><span>${sub}</span>`;
        el.classList.add("on");
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => el.classList.remove("on"), 2300);
    }

    start() {
        this.stop();
        this.ensureHud();
        this.ensure3D();
        this.resetState();
        this.active = true;
        this.hud.hidden = false;
        this.hud.classList.remove("is-scan", "is-done");
        this.q("finish").hidden = true;
        this.q("badge").textContent = "Окна · 0/3";
        this.q("rub").textContent = "0 ₽";
        this.q("bar").style.transform = "scaleX(0)";
        this.hud?.querySelectorAll?.(".sm-slot")?.forEach((s) => s.classList.remove("done"));
        this.q("line").textContent = matchMedia("(pointer: coarse)").matches ? "Свайп вбок — смени полосу. Впереди 3 окна системы." : "← и → меняют полосу. Впереди 3 окна системы.";
    }

    stop() {
        this.active = false;
        this.speedScale = 1;
        clearTimeout(this.toastTimer);
        this.dropGate();
        if (this.game?.world) this.game.world.noCars = false;
        if (this.root3D) {
            disposeGroup(this.root3D);
            this.root3D = null;
            this.chevrons = [];
            this.rails = [];
            this.dangerSprites = [];
            this.scanWave = null;
        }
        if (this.hud) {
            this.hud.hidden = true;
            this.hud.classList.remove("is-scan", "is-done");
            this.q("toast")?.classList.remove("on");
            const fin = this.q("finish");
            if (fin) fin.hidden = true;
        }
    }

    activateScanner() {
        if (this.scannerOn) return;
        this.scannerOn = true;
        this.waveT = 0.001;
        const g = this.game;
        this.hud.classList.add("is-scan");
        this.q("badge").textContent = "Сканер активен · 0/3";
        this.q("line").textContent = "Держи мятную полосу — впереди 3 окна системы.";
        g.audio.play("boost");
        g.kick(0.24, 6);
        g.world.ring(g.x, 0, 3.2, 0.65);
        tg.haptic("success");
        if (this.scanWave) {
            this.scanWave.visible = true;
            this.scanWave.position.set(0, 0.14, 0);
            this.scanWave.material.opacity = 0.85;
        }
        for (const ch of this.chevrons) ch.visible = true;
        for (const rl of this.rails || []) rl.visible = true;
    }

    onStumble(o) {
        const g = this.game;
        if (o?.isObject3D) {
            g.blow(o, { power: 0.95 });
            o.userData.type = "decor";
            g.world.flash(o.position.clone().setY(1.1));
        }
        g.starsT = 1.1;
        g.trip = 0.4;
        g.slowLeft = 0.45;
        g.fx.safe = Math.max(g.fx.safe, 1.5);
        g.audio.play("hit");
        tg.haptic("warning");
        g.kick(0.26, 5);
        this.showToast("Столкновение", "Обойди препятствие. Сумма сохранена.");
    }

    pickBestLaneAt(zSample) {
        const g = this.game;
        const lanes = g.world.lanes;
        const obs = g.world.obstacles || [];
        const gateLane = (this.dealGate && this.dealGate.position.z < 1 && this.dealGate.position.z > -62 && Math.abs(zSample - this.dealGate.position.z) < 26)
            ? this.dealGate.userData.lane
            : -1;
        let best = gateLane >= 0 ? gateLane : this.guideLane;
        let bestScore = -1e9;
        for (let l = 0; l < 3; l++) {
            let blocked = 0;
            for (const o of obs) {
                const th = obstacleThreat(o, l, lanes[l], zSample, g.speed || 15);
                if (th && (th.overlapping || th.effDist < 12)) {
                    blocked += th.solid ? 120 : 45;
                }
            }
            const gateBonus = l === gateLane ? 55 : 0;
            const score = gateBonus - blocked - Math.abs(l - this.guideLane) * 2;
            if (score > bestScore) { bestScore = score; best = l; }
        }
        return best;
    }

    spawnDeal(idx) {
        this.dropGate();
        const g = this.game;
        const deal = DEALS[idx];
        const lanes = g.world.lanes;
        const lane = [2, 0, 1][idx % 3];
        const z = -56;

        // Clear any conflicting obstacles near the deal gate so the corridor stays 100% fair
        for (const o of g.world.obstacles || []) {
            if (!o.visible || o.userData?.type === "decor") continue;
            if (Math.abs(o.position.z - z) < 18 && Math.abs(o.position.x - lanes[lane]) < 1.1) {
                o.visible = false;
                o.userData.type = "decor";
            }
        }

        const gate = makeDealGate(deal);
        gate.position.set(lanes[lane], 0, z);
        gate.userData.lane = lane;
        gate.userData.dealIdx = idx;
        g.scene.add(gate);
        this.dealGate = gate;
        this.q("line").textContent = `${deal.gateTitle} — ворота ${["слева", "по центру", "справа"][lane]}.`;
    }

    collectDeal(idx) {
        const g = this.game;
        const deal = DEALS[idx];
        const pos = this.dealGate ? this.dealGate.position.clone() : new THREE.Vector3(g.x, 1, 0);
        this.dropGate();
        this.collected = Math.min(DEALS.length, idx + 1);
        this.nextDealIdx = this.collected;
        this.profit += deal.addRub;
        this.q("bar").style.transform = `scaleX(${this.collected / DEALS.length})`;
        if (this.collected < DEALS.length) {
            this.nextDropAt = Math.max(DEALS[this.collected].dropAt, g.distance + 82);
        }

        // Real 3D game juice: flash, splash, ring, ×2 coin boost, haptic
        g.world.flash(pos.setY(1.25));
        g.world.splash(g.x, 0, 28, 1.45);
        g.world.ring(g.x, 0, 2.5, 0.55);
        g.fx.boost = Math.max(g.fx.boost || 0, 6);
        g.kick(0.22, 6);
        g.audio.play("boost");
        tg.haptic("success");
        this.hitStop = 0.18;

        this.q("badge").textContent = `Окна · ${this.collected}/${DEALS.length}`;
        this.hud?.querySelector?.(`.sm-slot[data-p="${idx}"]`)?.classList.add("done");
        this.q("line").textContent = deal.afterLine;
        this.showToast(deal.toastTitle, deal.toastSub);

        if (this.collected >= DEALS.length) {
            this.finishing = true;
            this.finishT = 0;
            g.world.noCars = true;
            for (const o of g.world.obstacles || []) {
                if (o.visible && o.position.z < -2 && o.position.z > -50 && o.userData?.type !== "decor") {
                    o.visible = false;
                    o.userData.type = "decor";
                }
            }
        }
    }

    update(dt, move) {
        if (!this.active) return;
        const g = this.game;
        const lanes = g.world.lanes;

        if (this.hitStop > 0) this.hitStop = Math.max(0, this.hitStop - dt);
        if (this.finishing) {
            this.finishT += dt;
            const k = Math.min(1, this.finishT / 0.85);
            this.speedScale = Math.max(0.08, 1 - k * 0.92);
            if (this.finishT >= 0.9 && !this.finishShown) {
                this.finishShown = true;
                this.hud.classList.add("is-done");
                this.q("finish").hidden = false;
                this.q("anketa").focus({ preventScroll: true });
                for (const sp of this.dangerSprites) sp.visible = false;
            }
        } else {
            this.speedScale = this.hitStop > 0 ? 0.42 : 1;
        }

        // Включаем подсветку на установленной отметке.
        if (!this.scannerOn && g.distance >= SCAN_ACTIVATE_AT) {
            this.activateScanner();
        }

        // Animate 3D expanding scan wave
        if (this.waveT > 0 && this.scanWave) {
            this.waveT += dt;
            const p = Math.min(1, this.waveT / 0.72);
            this.scanWave.position.z = -p * 78;
            this.scanWave.scale.set(1 + p * 0.45, 1 + p * 1.4, 1);
            this.scanWave.material.opacity = (1 - p) * 0.82;
            if (p >= 1) { this.scanWave.visible = false; this.waveT = 0; }
        }

        // Update live 3D mint corridor chevrons + side rails curving smoothly around real obstacles
        if (this.scannerOn && !this.finishShown) {
            this.scanIn -= dt;
            const rescan = this.scanIn <= 0;
            if (rescan) {
                this.scanIn = 0.1;
                this.guideLane = this.pickBestLaneAt(-4);
            }

            for (let i = 0; i < this.chevrons.length; i++) {
                const ch = this.chevrons[i];
                const rl = this.rails?.[i];
                ch.visible = true;
                ch.position.z += move;
                const wrapped = ch.position.z > -1;
                if (wrapped) ch.position.z -= this.chevrons.length * 3.1;
                if (wrapped || rescan || ch.userData.lane === undefined) ch.userData.lane = this.pickBestLaneAt(ch.position.z);
                const localX = lanes[ch.userData.lane];
                ch.position.x += (localX - ch.position.x) * Math.min(1, dt * 10);
                if (rl) {
                    rl.visible = true;
                    rl.position.set(ch.position.x, 0.045, ch.position.z);
                }
            }

            // Highlight nearest real hazards ahead with red 3D AR brackets
            const threats = this.threats;
            if (rescan) {
                threats.length = 0;
                for (const o of g.world.obstacles || []) {
                    const d = o.userData;
                    if (o.visible && d && d.type !== "decor" && d.type !== "letter" && o.position.z < -4 && o.position.z > -54) threats.push(o);
                }
                threats.sort((a, b) => b.position.z - a.position.z);
            }
            for (let i = 0; i < this.dangerSprites.length; i++) {
                const sp = this.dangerSprites[i];
                const o = threats[i];
                if (o?.visible) {
                    sp.visible = true;
                    const yTop = o.userData?.type === "truck" ? 3.2 : o.userData?.type === "car" ? 2.2 : 1.9;
                    sp.position.set(o.position.x, yTop + Math.sin(g.t * 6 + i) * 0.08, o.position.z);
                } else {
                    sp.visible = false;
                }
            }
        }

        // Spawn & check 3D Deal Gates
        if (this.scannerOn && !this.finishing && !this.dealGate && this.nextDealIdx < DEALS.length && g.distance >= this.nextDropAt) {
            this.spawnDeal(this.nextDealIdx);
        }
        if (this.dealGate) {
            const gate = this.dealGate;
            gate.position.z += move;
            if (gate.userData.bars) {
                gate.userData.bars.rotation.y += dt * 2.5;
                gate.userData.bars.position.y = 1.2 + Math.sin(g.t * 4.5) * 0.12;
            }
            const dx = Math.abs(gate.position.x - g.x);
            const dz = gate.position.z;
            if (dx < 1.15 && dz > -1.8 && dz < 1.55) {
                this.collectDeal(gate.userData.dealIdx);
            } else if (dz > 3.8) {
                this.dropGate();
                this.nextDropAt = g.distance + 58;
                this.q("line").textContent = "Мимо. Эти ворота появятся снова.";
                this.showToast("Сделка пропущена", "Учебная сумма осталась прежней.");
            }
        }

        // Smooth ruble counter & progress bar update
        if (this.displayProfit < this.profit) {
            this.displayProfit = Math.min(this.profit, this.displayProfit + Math.max(1200, (this.profit - this.displayProfit) * dt * 7));
            const rubEl = this.q("rub");
            if (rubEl) rubEl.textContent = fmtRub(this.displayProfit);
        }
    }
}
