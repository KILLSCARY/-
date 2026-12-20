// Единая сюжетная погоня за Наташей Инфокоуч (один этап в тандеме с интро и TikTok-эфиром).
// 1. В правом углу идёт живой PiP-стрим Наташи с мини-чатом зрителей; в левом — цель и 2 улики.
// 2. 3D-Наташа реально оббегает КАМАЗы, преграды, баки и таблички — перестраивается с наклоном и перепрыгивает низкие препятствия.
// 3. При поимке PiP-окошко стрима плавно раскрывается из угла на весь экран прямо в интерактивный TikTok-эфир (без резкой склейки).

import * as THREE from "./vendor/three.module.js";
import { tg } from "./tg.js";

const POINT_A_AT = 48;

const CLUES = [
    {
        id: "receipt",
        slot: "Чек",
        tag: "Чек −211к",
        toastTitle: "Чек найден (1/2)",
        toastSub: "Во второй строке −211 000 ₽.",
        goalAfter: "Теперь подбери ключ эфира.",
        dropAt: 105,
        pose: "nervous",
        pipLine: "«Эй, верни мой чек»",
        viewers: "1,9к",
    },
    {
        id: "livekey",
        slot: "Ключ эфира",
        tag: "Вход в эфир",
        toastTitle: "Ключ эфира найден",
        toastSub: "Павел готов показать чек.",
        goalAfter: "Подключаемся к эфиру.",
        dropAt: 195,
        pose: "panic",
        pipLine: "«Стой, не выключай эфир»",
        viewers: "2,4к",
    },
];

const PIP_CHAT = [
    ["danya", "за ней бегут"],
    ["katya", "покажи правду"],
    ["serega", "спалят её чек"],
    ["alina", "догоняй её"],
    ["egor", "что во второй строке?"],
    ["maks", "вижу чек"],
];

const LANE_NAMES = ["слева", "по центру", "справа"];
const CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

function drawRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
}

function makeLabelSprite(text, bg = "rgba(11, 13, 20, 0.9)", accent = "#e3b456") {
    const cv = document.createElement("canvas");
    cv.width = 384;
    cv.height = 84;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = bg;
    ctx.beginPath();
    drawRoundRect(ctx, 6, 10, cv.width - 12, cv.height - 20, 18);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#eef0f5";
    ctx.font = '600 30px "Inter Tight", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cv.width / 2, cv.height / 2 + 1);
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(2.3, 0.5, 1);
    sp.userData.disposeTex = tex;
    return sp;
}

function makeNatashaTag() {
    const cv = document.createElement("canvas");
    cv.width = 320;
    cv.height = 64;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "rgba(11, 13, 20, 0.88)";
    ctx.beginPath();
    drawRoundRect(ctx, 8, 8, cv.width - 16, cv.height - 16, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(238, 240, 245, 0.22)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#e5484d";
    ctx.beginPath();
    drawRoundRect(ctx, 20, 20, 62, 24, 6);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = '700 16px "Inter Tight", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LIVE", 51, 33);
    ctx.fillStyle = "#eef0f5";
    ctx.font = '600 22px "Inter Tight", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "left";
    ctx.fillText("Наташа · стрим", 94, 33);
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(1.95, 0.39, 1);
    sp.userData.disposeTex = tex;
    return sp;
}

function makeClueTexture(kind) {
    const cv = document.createElement("canvas");
    cv.width = 256;
    cv.height = 320;
    const ctx = cv.getContext("2d");
    if (kind === "receipt") {
        ctx.fillStyle = "#f5f6f8";
        ctx.fillRect(0, 0, 256, 320);
        ctx.fillStyle = "#676f82";
        ctx.font = "600 22px Consolas, monospace";
        ctx.fillText("XAU · 18:40", 20, 44);
        ctx.fillStyle = "#137a46";
        ctx.font = "700 40px sans-serif";
        ctx.fillText("+184 000", 20, 102);
        ctx.fillStyle = "#11141c";
        ctx.fillRect(16, 138, 224, 152);
        ctx.fillStyle = "#ff545c";
        ctx.font = "700 38px sans-serif";
        ctx.fillText("-211 000", 28, 204);
        ctx.fillStyle = "#a5acb9";
        ctx.font = "600 22px sans-serif";
        ctx.fillText("ИТОГ -27 000", 28, 258);
    } else {
        ctx.fillStyle = "#11141c";
        ctx.fillRect(0, 0, 256, 320);
        ctx.strokeStyle = "#e3b456";
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, 240, 304);
        ctx.fillStyle = "#e5484d";
        ctx.fillRect(28, 36, 94, 42);
        ctx.fillStyle = "#ffffff";
        ctx.font = "700 26px sans-serif";
        ctx.fillText("LIVE", 42, 66);
        ctx.fillStyle = "#eef0f5";
        ctx.font = "700 34px sans-serif";
        ctx.fillText("В ЭФИР", 28, 154);
        ctx.fillStyle = "#e3b456";
        ctx.font = "600 24px sans-serif";
        ctx.fillText("С ПАВЛОМ", 28, 210);
        ctx.fillStyle = "#4cc38a";
        ctx.font = "700 32px sans-serif";
        ctx.fillText("+57 000 ₽", 28, 272);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

function makeClueMesh(clue) {
    const group = new THREE.Group();
    const tex = makeClueTexture(clue.id);
    const bodyGeo = clue.id === "signal"
        ? new THREE.BoxGeometry(0.68, 1.08, 0.08)
        : new THREE.BoxGeometry(0.86, 1.04, 0.07);
    const faceMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    const sideMat = new THREE.MeshBasicMaterial({ color: clue.id === "receipt" ? 0xd9dee8 : 0xe3b456, toneMapped: false });
    const card = new THREE.Mesh(bodyGeo, [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]);
    card.position.y = 1.25;
    group.add(card);

    const ringGeo = new THREE.RingGeometry(0.58, 0.82, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xe3b456, side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false, toneMapped: false });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    group.add(ring);

    const beamGeo = new THREE.CylinderGeometry(0.035, 0.06, 3.2, 8, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xe3b456, transparent: true, opacity: 0.24, depthWrite: false, toneMapped: false });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 1.6;
    group.add(beam);

    const label = makeLabelSprite(clue.tag);
    label.position.y = 2.45;
    group.add(label);

    group.userData = { card, ring, beam, label, tex, clue };
    return group;
}

function disposeGroup(g) {
    if (!g) return;
    g.parent?.remove(g);
    g.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
                if (m.map) m.map.dispose();
                m.dispose();
            }
        }
        if (o.userData?.disposeTex) o.userData.disposeTex.dispose();
    });
}

// Проверяет, мешает ли конкретное 3D-препятствие Наташе на полосе laneIdx/laneX в зоне её бега (runnerZ).
// Точно повторяет физику js/world.js и js/game.js: top — перепрыгиваемые, barrier — подкат, остальные — объезд.
export function obstacleThreat(o, laneIdx, laneX, runnerZ, speed) {
    const d = o.userData;
    if (!o.visible || !d || d.type === "decor" || d.type === "letter") return null;
    const onLane = (typeof d.lane === "number" && d.lane === laneIdx) || Math.abs(o.position.x - laneX) < 1.35;
    if (!onLane) return null;

    const halfZ = d.halfZ ?? (d.type === "truck" ? 5.5 : d.type === "car" ? 2.2 : 0.7);
    const nearZ = o.position.z + halfZ; // передний край к игроку (+Z)
    const farZ = o.position.z - halfZ;  // дальний край вглубь дороги (−Z)

    // Препятствие уже полностью позади Наташи
    if (farZ > runnerZ + 0.85) return null;

    const overlapping = nearZ >= runnerZ - 1.15 && farZ <= runnerZ + 0.95;
    const rawDist = overlapping ? 0 : Math.max(0, runnerZ - nearZ);
    const relSpeed = d.oncoming ? (speed + d.oncoming) / Math.max(10, speed) : 1;
    const effDist = rawDist / relSpeed;
    if (!overlapping && effDist > 28) return null;

    const jumpable = !!(d.top && d.type !== "truck");
    const duckable = d.type === "barrier";
    const solid = !jumpable && !duckable;
    return { dist: rawDist, effDist, overlapping, jumpable, duckable, solid, top: d.top || 0, type: d.type, nearZ, farZ };
}

export class ChaseMission {
    constructor(game) {
        this.game = game;
        this.active = false;
        this.runner = null;
        this.runnerIs3D = false;
        this.runnerTag = null;
        this.clueObj = null;
        this.hud = null;
        this.morphLayer = null;
        this.toastTimer = 0;
        this.pipChatTimer = 0;
        this.morphTimers = [];
        this.resetState();
    }

    resetState() {
        this.collected = 0;
        this.chaseStarted = false;
        this.nextClueIdx = 0;
        this.nextDropAt = CLUES[0].dropAt;
        this.runnerLane = 1;
        this.runnerX = 0;
        this.runnerVX = 0;
        this.runnerY = 0;
        this.runnerVY = 0;
        this.runnerDuck = 0;
        this.runnerZ = -15.5;
        this.laneTimer = 1.6;
        this.stumblePush = 0;
        this.hitStop = 0;
        this.speedScale = 1;
        this.finishing = false;
        this.finishT = 0;
        this.morphStarted = false;
        this.triggeredStream = false;
        this.pipChatIdx = 0;
        this.lastPose = "talk";
    }

    ensureHud() {
        if (this.hud) return;
        const el = document.createElement("div");
        el.id = "chase-hud";
        el.hidden = true;
        el.innerHTML = `
            <div class="cm-top">
                <div class="cm-card">
                    <div class="cm-head">
                        <span class="cm-title">До Наташи</span>
                        <span class="cm-dist" data-cm="dist">15 м</span>
                    </div>
                    <div class="cm-goal" data-cm="goal"></div>
                    <div class="cm-slots" data-cm="slots">
                        ${CLUES.map((c, i) => `<span class="cm-slot ${i === 0 ? "is-next" : ""}" data-slot="${i}">${CHECK_SVG}${c.slot}</span>`).join("")}
                    </div>
                </div>
                <div class="cm-pip" data-cm="pip">
                    <img class="cm-pip-img on" data-pose="smug" src="img/station/natasha_smug.jpg" alt="">
                    <img class="cm-pip-img" data-pose="talk" src="img/station/natasha_talk.jpg" alt="">
                    <img class="cm-pip-img" data-pose="nervous" src="img/station/natasha_nervous.jpg" alt="">
                    <img class="cm-pip-img" data-pose="panic" src="img/station/natasha_panic.jpg" alt="">
                    <div class="cm-pip-shade" aria-hidden="true"></div>
                    <div class="cm-pip-bar">
                        <span class="cm-live">LIVE</span>
                        <span class="cm-viewers" data-cm="viewers">1,5к</span>
                    </div>
                    <div class="cm-pip-foot">
                        <div class="cm-pip-cap" data-cm="cap">«Я в плюсе!»</div>
                        <div class="cm-pip-chat" data-cm="pipchat"><b>danya</b>за ней бегут</div>
                    </div>
                </div>
            </div>
            <div class="cm-toast" data-cm="toast"></div>
            <div class="cm-cue" data-cm="cue"></div>
        `;
        const morph = document.createElement("div");
        morph.className = "cm-morph-layer";
        morph.innerHTML = `
            <div class="cm-morph-backdrop"></div>
            <div class="cm-morph-card" data-cm="mcard">
                <img class="cm-morph-from" src="img/station/natasha_panic.jpg" alt="">
                <img class="cm-morph-to" src="img/station/natasha_smug.jpg" alt="">
                <div class="cm-morph-shade" aria-hidden="true"></div>
                <div class="cm-morph-badge"><i>LIVE</i><span>Наташа · прямой эфир</span></div>
                <div class="cm-morph-foot">Чек и ключ на месте. Подключаемся…</div>
            </div>
        `;
        document.body.append(el, morph);
        this.hud = el;
        this.morphLayer = morph;
    }

    q(name) { return this.hud?.querySelector(`[data-cm="${name}"]`); }

    setPose(pose, caption, viewers) {
        if (!this.hud) return;
        this.lastPose = pose;
        this.hud.querySelectorAll("[data-pose]").forEach((img) => img.classList.toggle("on", img.dataset.pose === pose));
        if (caption) this.q("cap").textContent = caption;
        if (viewers) this.q("viewers").textContent = viewers;
    }

    tickPipChat() {
        if (!this.active || !this.hud) return;
        const [u, txt] = PIP_CHAT[this.pipChatIdx++ % PIP_CHAT.length];
        const el = this.q("pipchat");
        if (el) el.innerHTML = `<b>${u}</b>${txt}`;
    }

    showToast(title, sub) {
        if (!this.hud) return;
        const el = this.q("toast");
        el.innerHTML = `<b>${title}</b><span>${sub}</span>`;
        el.classList.add("on");
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => el.classList.remove("on"), 2100);
    }

    setCue(htmlText) {
        if (!this.hud) return;
        const el = this.q("cue");
        if (!htmlText) { el.classList.remove("on"); return; }
        el.innerHTML = htmlText;
        el.classList.add("on");
    }

    updateSlots() {
        if (!this.hud) return;
        this.hud.querySelectorAll("[data-slot]").forEach((sp) => {
            const idx = +sp.dataset.slot;
            sp.classList.toggle("is-got", idx < this.collected);
            sp.classList.toggle("is-next", idx === this.collected);
        });
    }

    ensureRunner() {
        const g = this.game;
        if (this.runner && this.runnerIs3D) return this.runner;
        const model = g.world.makeChaser();
        if (model) {
            if (this.runner) this.dropRunner();
            this.runner = model;
            this.runnerIs3D = true;
            this.runner.rotation.y = Math.PI;
            this.runnerTag = makeNatashaTag();
            this.runnerTag.position.set(0, 2.38, 0);
            this.runner.add(this.runnerTag);
            g.scene.add(this.runner);
            return this.runner;
        }
        if (!this.runner) {
            const wrap = new THREE.Group();
            const sp = makeNatashaTag();
            sp.position.set(0, 1.9, 0);
            wrap.add(sp);
            this.runner = wrap;
            this.runnerIs3D = false;
            g.scene.add(wrap);
        }
        return this.runner;
    }

    dropRunner() {
        if (!this.runner) return;
        if (this.runnerTag) {
            this.runnerTag.parent?.remove(this.runnerTag);
            if (this.runnerTag.userData?.disposeTex) this.runnerTag.userData.disposeTex.dispose();
            this.runnerTag.material?.dispose();
            this.runnerTag = null;
        }
        if (this.runnerIs3D) this.game.world.dropObstacle(this.runner);
        else disposeGroup(this.runner);
        this.runner = null;
        this.runnerIs3D = false;
    }

    dropClue() {
        if (this.clueObj) {
            disposeGroup(this.clueObj);
            this.clueObj = null;
        }
        this.setCue("");
    }

    clearMorph() {
        this.morphTimers.splice(0).forEach(clearTimeout);
        if (this.hud) this.hud.classList.remove("is-morphing");
        if (this.morphLayer) {
            this.morphLayer.classList.remove("on", "expand", "fadeout");
            const card = this.morphLayer.querySelector('[data-cm="mcard"]');
            if (card) { card.style.cssText = ""; }
        }
    }

    start() {
        this.stop("force");
        this.ensureHud();
        this.resetState();
        this.active = true;
        this.hud.hidden = false;
        this.hud.classList.remove("is-morphing");
        this.hud.classList.add("is-warmup");
        this.updateSlots();
        this.q("goal").textContent = matchMedia("(pointer: coarse)").matches ? "Свайп вбок — смени полосу." : "← и → меняют полосу.";
        this.setPose("talk", "«Я в плюсе!»", "1,5к");
        this.tickPipChat();
        this.pipChatTimer = setInterval(() => this.tickPipChat(), 2400);
        this._distEl = this.q("dist");
        this._lastMeters = 15;
        this._distEl.textContent = "15 м";
        this.ensureRunner();
        if (this.runner) {
            this.runnerZ = -26;
            this.runnerLane = 1;
            this.runnerX = this.game.world.lanes[1];
            this.runner.position.set(this.runnerX, 0, this.runnerZ);
            this.runner.scale.set(1, 1, 1);
            this.runner.visible = false;
        }
        this.showToast("Москва · Разгон", "Собирай золото — скоро выйдем на точку");
    }

    triggerPointA() {
        if (this.chaseStarted) return;
        this.chaseStarted = true;
        this.hud.classList.remove("is-warmup");
        const r = this.ensureRunner();
        if (r) {
            this.runnerZ = -24;
            for (const o of this.game.world.obstacles) {
                if (o.visible && o.userData?.type !== "decor" && Math.abs(o.position.z - this.runnerZ) < 12) {
                    o.visible = false;
                    o.userData.type = "decor";
                }
            }
            this.runnerLane = 1;
            this.runnerX = this.game.world.lanes[1];
            r.position.set(this.runnerX, 0, this.runnerZ);
            r.visible = true;
        }
        this.game.audio?.play?.("swipe");
        tg.haptic("medium");
        this.showToast("Спиди: «Опять разводит людей в эфире»", "Догоняем Наташу и покажем правду");
    }

    stop(keepMorph = false) {
        this.active = false;
        this.speedScale = 1;
        clearTimeout(this.toastTimer);
        clearTimeout(this.stumblePoseTimer);
        clearInterval(this.pipChatTimer);
        this.dropClue();
        this.dropRunner();
        if (this.hud) {
            this.hud.hidden = true;
            this.q("toast")?.classList.remove("on");
            this.q("cue")?.classList.remove("on");
        }
        const forceClear = keepMorph === "force" || (!keepMorph && !this.morphStarted);
        if (forceClear) {
            this.morphStarted = false;
            this.clearMorph();
        }
    }

    // Умный объезд препятствий: Наташа никогда не бежит сквозь КАМАЗы, машины, банкоматы, блоки, ДПС, барьеры и баки.
    pickSafeLane(preferredLane) {
        const g = this.game;
        const lanes = g.world.lanes;
        const obs = g.world.obstacles;
        const speed = Math.max(12, g.speed || 18);

        const info = lanes.map((lx, idx) => {
            let minEffDist = 999;
            let anyOverlap = false;
            let anySolidSoon = false;
            let closest = null;
            for (const o of obs) {
                const th = obstacleThreat(o, idx, lx, this.runnerZ, speed);
                if (!th) continue;
                if (th.overlapping) anyOverlap = true;
                if (th.solid && th.effDist < 22) anySolidSoon = true;
                if (th.effDist < minEffDist) { minEffDist = th.effDist; closest = th; }
            }
            return { idx, minEffDist, anyOverlap, anySolidSoon, closest };
        });

        const reachable = (targetIdx) => {
            if (targetIdx === this.runnerLane) return true;
            if (info[targetIdx].anyOverlap) return false;
            if (Math.abs(targetIdx - this.runnerLane) === 2 && info[1].anyOverlap) return false;
            return true;
        };

        const cur = info[this.runnerLane];
        let chosenLane = this.runnerLane;

        if (!cur.anyOverlap && cur.minEffDist > 19) {
            // Текущая полоса чиста — переходим на preferredLane только если он тоже чист и путь свободен
            if (preferredLane !== this.runnerLane && reachable(preferredLane) && info[preferredLane].minEffDist > 22) {
                chosenLane = preferredLane;
            }
        } else {
            // Впереди препятствие — заранее выбираем самую чистую достижимую полосу
            const candidates = info.filter((l) => reachable(l.idx));
            candidates.sort((a, b) => {
                const aClear = !a.anyOverlap && a.minEffDist > 19 ? 1 : 0;
                const bClear = !b.anyOverlap && b.minEffDist > 19 ? 1 : 0;
                if (aClear !== bClear) return bClear - aClear;
                if (aClear && bClear) {
                    const aStep = Math.abs(a.idx - this.runnerLane);
                    const bStep = Math.abs(b.idx - this.runnerLane);
                    if (aStep !== bStep) return aStep - bStep;
                    return Math.abs(a.idx - preferredLane) - Math.abs(b.idx - preferredLane);
                }
                if (a.anyOverlap !== b.anyOverlap) return a.anyOverlap ? 1 : -1;
                if (a.anySolidSoon !== b.anySolidSoon) return a.anySolidSoon ? 1 : -1;
                return b.minEffDist - a.minEffDist;
            });
            if (candidates.length) chosenLane = candidates[0].idx;
        }

        // Проверяем препятствие прямо по текущему X Наташи — если все полосы заняты, прыгаем или пригибаемся
        let jump = false;
        let duck = false;
        for (const o of obs) {
            const th = obstacleThreat(o, -1, this.runnerX, this.runnerZ, speed);
            if (!th) continue;
            if (th.jumpable && (th.dist < 6.8 || (th.overlapping && this.runnerY < th.top))) jump = true;
            if (th.duckable && (th.dist < 6.2 || th.overlapping)) duck = true;
        }
        const urgent = cur.anyOverlap || cur.minEffDist < 12;
        return { lane: chosenLane, jump, duck, urgent };
    }

    onStumble(o) {
        const g = this.game;
        const side = g.sideHit(o);
        if (side) g.lane = g.prevLane;
        else if (o?.isObject3D) {
            g.blow(o, { power: 0.9 });
            o.userData.type = "decor";
            g.world.flash(o.position.clone().setY(1.1));
        }
        g.starsT = 1.4;
        g.trip = 0.45;
        g.slowLeft = 0.55;
        g.fx.safe = Math.max(g.fx.safe, 1.6);
        this.stumblePush = 3.2;
        g.audio.play("hit");
        tg.haptic("warning");
        g.kick(0.28, 5);
        g.world.splash(g.x, 0, 16, 1.1);
        if (!this.finishing) {
            this.setPose("smug", "«Не догонишь»");
            clearTimeout(this.stumblePoseTimer);
            this.stumblePoseTimer = setTimeout(() => {
                if (!this.active || this.finishing) return;
                const prev = this.collected > 0 ? CLUES[this.collected - 1] : null;
                this.setPose(prev ? prev.pose : "talk", prev ? prev.pipLine : "«Я в плюсе!»");
            }, 1500);
        }
    }

    spawnClue(idx) {
        this.dropClue();
        const g = this.game;
        const clue = CLUES[idx];
        const lanes = g.world.lanes;
        const candidates = [0, 1, 2].filter((l) => l !== g.lane);
        const lane = candidates[Math.floor(Math.random() * candidates.length)];
        const z = -54;

        for (const o of g.world.obstacles) {
            if (!o.visible || o.userData.type === "decor") continue;
            if (Math.abs(o.position.z - z) < 16 && Math.abs(o.position.x - lanes[lane]) < 1.3) {
                o.visible = false;
                o.userData.type = "decor";
            }
        }

        const mesh = makeClueMesh(clue);
        mesh.position.set(lanes[lane], 0, z);
        mesh.userData.lane = lane;
        mesh.userData.clueIdx = idx;
        g.scene.add(mesh);
        this.clueObj = mesh;
        this.setCue(`${clue.slot} <b>${LANE_NAMES[lane]}</b>`);
    }

    collectClue(idx) {
        const g = this.game;
        const clue = CLUES[idx];
        const pos = this.clueObj ? this.clueObj.position.clone() : new THREE.Vector3(g.x, 1, 0);
        this.dropClue();
        this.collected = Math.min(CLUES.length, idx + 1);
        this.nextClueIdx = this.collected;
        if (this.collected < CLUES.length) {
            this.nextDropAt = Math.max(CLUES[this.collected].dropAt, g.distance + 80);
        }

        g.world.flash(pos.setY(1.2));
        g.world.splash(g.x, 0, 26, 1.4);
        g.world.ring(g.x, 0, 2.2, 0.5);
        g.kick(0.18, 5);
        g.audio.play("boost");
        tg.haptic("success");
        this.hitStop = 0.22;

        this.updateSlots();
        this.q("goal").textContent = clue.goalAfter;
        this.setPose(clue.pose, clue.pipLine, clue.viewers);
        this.showToast(clue.toastTitle, clue.toastSub);

        if (this.collected >= CLUES.length) {
            this.finishing = true;
            this.finishT = 0;
            g.world.noCars = true;
            // Расчищаем впереди дорогу для красивого финишного рывка
            for (const o of g.world.obstacles) {
                if (o.visible && o.position.z < -2 && o.position.z > -45 && o.userData.type !== "decor") {
                    o.visible = false;
                    o.userData.type = "decor";
                }
            }
            this.setCue("Чек и ключ собраны");
            // Прогреваем кэш iframe эфира за ~900 мс до морфа, чтобы на 3G/4G не было чёрной вспышки
            fetch("scenes/station/index.html", { credentials: "same-origin" }).catch(() => {});
            fetch("scenes/station/scene.js", { credentials: "same-origin" }).catch(() => {});
            fetch("scenes/station/style.css", { credentials: "same-origin" }).catch(() => {});
        }
    }

    // Плавный кинематографичный переход: PiP-карточка разворачивается из правого угла в полноэкранный TikTok-эфир
    beginSmoothMorph() {
        if (this.morphStarted) return;
        this.morphStarted = true;
        const g = this.game;
        const s = g.story;
        const pip = this.q("pip");
        const layer = this.morphLayer;
        const card = layer.querySelector('[data-cm="mcard"]');
        const r = pip.getBoundingClientRect();

        // Целевые размеры карточки эфира (clientWidth/Height точнее window.inner* в Telegram WebView)
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const vh = document.documentElement.clientHeight || window.innerHeight;
        const dstW = Math.min(440, vw);
        const dstH = vw >= 540 ? Math.min(844, vh - 24) : vh;
        const dstL = (vw - dstW) / 2;
        const dstT = (vh - dstH) / 2;

        // Задаём целевую геометрию и сжимаем через transform точно в позицию PiP-окошка (только GPU transform!)
        const sx = r.width / dstW;
        const sy = r.height / dstH;
        const dx = r.left - dstL;
        const dy = r.top - dstT;

        card.style.transition = "none";
        card.style.left = `${dstL}px`;
        card.style.top = `${dstT}px`;
        card.style.width = `${dstW}px`;
        card.style.height = `${dstH}px`;
        card.style.transformOrigin = "top left";
        card.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
        card.style.borderRadius = `${Math.round(12 / Math.max(0.1, sx))}px`;

        this.hud.classList.add("is-morphing");
        layer.classList.add("on");
        void card.offsetWidth;

        // Запускаем плавное раскрытие PiP → полный экран эфира
        card.style.transition = "";
        layer.classList.add("expand");
        card.style.transform = "translate3d(0, 0, 0) scale(1, 1)";
        card.style.borderRadius = vw >= 540 ? "24px" : "0px";

        // Пока карточка разворачивается (на 340 мс), под ней уже монтируем настоящий интерактивный iframe эфира!
        let minReady = false;
        let frameReady = false;
        let faded = false;
        const finishReveal = () => {
            if (faded) return;
            faded = true;
            layer.classList.add("fadeout");
            this.morphTimers.push(setTimeout(() => {
                this.morphStarted = false;
                this.clearMorph();
            }, 440));
        };
        const tryFade = () => { if (minReady && frameReady) finishReveal(); };

        this.morphTimers.push(setTimeout(() => {
            if (!this.triggeredStream) {
                this.triggeredStream = true;
                this.stop(true);
                if (s) g.enterStoryRoute(s);
                const iframe = document.getElementById("chapter-activity");
                if (iframe) {
                    iframe.addEventListener("load", () => { frameReady = true; tryFade(); }, { once: true });
                } else {
                    frameReady = true;
                }
            }
        }, 340));

        // Минимум 780 мс чтобы 680 мс морф полностью раскрылся; максимум 1450 мс страховка
        this.morphTimers.push(setTimeout(() => { minReady = true; tryFade(); }, 780));
        this.morphTimers.push(setTimeout(() => { frameReady = true; minReady = true; finishReveal(); }, 1450));
    }

    update(dt, move) {
        if (!this.active) return;
        const g = this.game;
        const lanes = g.world.lanes;

        if (this.hitStop > 0) this.hitStop = Math.max(0, this.hitStop - dt);
        if (this.stumblePush > 0) this.stumblePush = Math.max(0, this.stumblePush - dt * 2.2);

        // Плавная шкала скорости улицы: лёгкое замедление при подборе улики и плавный кино-тормоз при поимке
        if (this.finishing && this.finishT > 0.45) {
            const k = Math.min(1, (this.finishT - 0.45) / 0.45);
            this.speedScale = 1 - k * 0.84;
        } else {
            this.speedScale = this.hitStop > 0 ? 0.38 : 1;
        }

        if (!this.chaseStarted) {
            if (g.distance >= POINT_A_AT) this.triggerPointA();
            else {
                if (this.runner) this.runner.visible = false;
                return;
            }
        }

        const r = this.ensureRunner();
        if (r) {
            r.visible = true;
            this.laneTimer -= dt;
            let preferred = this.runnerLane;
            if (this.finishing) {
                preferred = g.lane;
            } else if (!this.clueObj && this.laneTimer <= 0) {
                preferred = [0, 1, 2][Math.floor(Math.random() * 3)];
                this.laneTimer = 2.0 + Math.random() * 1.4;
            }

            // Умный объезд и перепрыгивание препятствий (работает и на финише, чтобы никогда не сквозь объекты)
            const nav = this.pickSafeLane(preferred);
            if (nav.lane !== this.runnerLane) {
                this.runnerLane = nav.lane;
                this.laneTimer = Math.max(this.laneTimer, 1.0);
            }
            if (nav.jump && this.runnerY <= 0.01) {
                this.runnerVY = 11.8;
            }
            if (nav.duck) {
                this.runnerDuck = Math.max(this.runnerDuck, 0.42);
            }

            // Плавный, но быстрый уход на чистую полосу + естественный наклон корпуса при объезде
            const targetX = lanes[this.runnerLane];
            const prevX = this.runnerX;
            const steerRate = nav.urgent ? 14.5 : 11.5;
            this.runnerX += (targetX - this.runnerX) * Math.min(1, dt * steerRate);
            this.runnerVX = dt > 0.001 ? (this.runnerX - prevX) / dt : 0;

            // Физика прыжка и приседа Наташи
            if (this.runnerY > 0 || this.runnerVY > 0) {
                this.runnerVY -= 32 * dt;
                this.runnerY = Math.max(0, this.runnerY + this.runnerVY * dt);
                if (this.runnerY === 0) this.runnerVY = 0;
            }
            if (this.runnerDuck > 0) this.runnerDuck = Math.max(0, this.runnerDuck - dt);

            const baseTargetZ = this.finishing
                ? -7.6 + Math.min(1, this.finishT / 0.90) * 4.8
                : [-15.2, -9.8, -5.0][this.collected] - this.stumblePush;
            this.runnerZ += (baseTargetZ - this.runnerZ) * Math.min(1, dt * 3.0);

            r.position.set(this.runnerX, this.runnerY, this.runnerZ);
            const lean = Math.max(-0.28, Math.min(0.28, -this.runnerVX * 0.028));
            r.rotation.z = lean;
            if (r.userData?.mixer) {
                // В финальный момент поимки слегка оборачивается на камеру
                const lookBack = this.finishing ? Math.min(0.5, this.finishT * 0.55) : 0;
                r.rotation.y = Math.PI + lean * 0.7 - lookBack;
                r.scale.y = this.runnerDuck > 0 ? 0.58 : 1;
                const animRate = this.finishing && this.finishT > 0.70 ? 0.22 : Math.max(0.95, g.speed / 13.5);
                r.userData.mixer.update(dt * animRate);
            }
        }

        // Спавн и движение текущей 3D-улики
        if (!this.finishing && !this.clueObj && this.nextClueIdx < CLUES.length && g.distance >= this.nextDropAt) {
            this.spawnClue(this.nextClueIdx);
        }
        if (this.clueObj) {
            const c = this.clueObj;
            c.position.z += move;
            c.userData.card.rotation.y += dt * 2.4;
            c.userData.card.position.y = 1.2 + Math.sin(g.t * 4.5) * 0.14;
            const s = 1 + Math.sin(g.t * 6) * 0.08;
            c.userData.ring.scale.set(s, s, 1);

            const dx = Math.abs(c.position.x - g.x);
            const dz = c.position.z;
            if (dx < 1.38 && dz > -1.75 && dz < 1.65) {
                this.collectClue(c.userData.clueIdx);
            } else if (dz > 3.6) {
                const missedIdx = c.userData.clueIdx;
                this.dropClue();
                this.nextDropAt = g.distance + 64;
                this.setPose("smug", "«Мимо»");
                this.setCue("");
                this.showToast("Мимо", `${CLUES[missedIdx].slot} появится снова.`);
            }
        }

        // Обновление HUD дистанции и прогресса без лишних querySelector и DOM-записей на каждом кадре
        const meters = Math.max(0, Math.round(Math.abs(this.runnerZ) - 2.3));
        if (meters !== this._lastMeters && this._distEl) {
            this._lastMeters = meters;
            this._distEl.textContent = `${meters} м`;
        }

        // Финальный рывок с плавным замедлением и морфом PiP → полный экран эфира
        if (this.finishing) {
            this.finishT += dt;
            if (this.finishT >= 0.90 && !this.morphStarted) {
                this.beginSmoothMorph();
            }
        }
    }
}
