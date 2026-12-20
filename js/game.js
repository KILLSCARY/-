// «Покоритель Московской Биржи» — раннер: крыс бежит по ночному району, собирает USDT,
// прыгает через баки, подкатывается под «блокировки» и объезжает тачки.

import { questAdd } from "./quests.mjs";
import { achReady } from "./achievements.mjs";
import { bossEntry, restoreBossJournal, needsBossSync, deliverBossRewards } from "./boss-sync.mjs";
import { HERO_QUIRKS, TRUCKS, BOOST_TIME, NPCS, FREE_BOSS, NIKITA_BAG, bagLoot, bagRisk, NIKITA_PEEL, BALANCE, LINKS, DEATH_TEXT, TIPS, BOOT_TIPS, CHARACTERS, VIETNAM,QUALITY, QUALITY_TIERS, HERO_PERKS, UPGRADES, APPEAL_PRICE, APPEAL_ENABLED, CHAPTERS, POWERUPS, WALLS, QUESTIONS, CLIENT_TYPES, LANE_LABELS, WIND, VENT, HERO_SKILLS, BOSS, CHAPTER_BOSSES, BOSS_FIGHT, ARCHES, POLICE_OFFICER, CHASER, SKY, HERO_LINES, CHASER_LINES, BOOSTS, BOOST_LIMIT, STORIES, FIGHTERS, GORILLA, CHASE_GRUDGE, LOOK2, HEAT_AFTER, CINE, SOUNDS, CHASERS, heroFighter, GORILLA_HINT_CH2, CARDS, CARD_SHOP, CARD_DASH, LETTERS, CONTINUE_TIME, INTRO_CHASE } from "./config.js";
import { CURVE, curveUniform, curveSide } from "./curve.js";
import { RecordScreen } from "./record-screen.js";
import { CatchScene, CATCH_END, aim as aimBone } from "./catch-scene.js";
import { showStoryRoute } from "./story-route.js";
import { STORY_ROUTES } from "./story-routes.mjs";
import { PhoneScene } from "./phone-scene.js";
import { StoryStage } from "./story-stage.js";
import { ChapterScene } from "./chapter-scene.js";
import { PerfHud } from "./perf.js";
import { FramePacer, FrameMeter } from "./frame-timing.js";
import { RenderScene } from "./render-scene.js";
import { CardGirls } from "./cards.js";
import { Hecklers } from "./hecklers.js";
import { ChaseMission } from "./chase-mission.js";
import { ScannerMission } from "./scanner-mission.js";
import { openPmbAnketa } from "./anketa.js";
import { prize } from "./prize.js";
import { metaApi } from "./meta-client.js";
import { META } from "./meta-rules.mjs";
import { Profile } from "./profile.js";
import { Hub } from "./hub.js";
import { createRat, animateRat, attachModel } from "./rat.js";
import { World, SPAWN_Z, buildEnvironment, goldTexture } from "./world.js";
import { WINTER } from "./winter.js";
import * as THREE from "./vendor/three.module.js";
import { EffectComposer } from "./vendor/jsm/EffectComposer.js";
import { RenderPass } from "./vendor/jsm/RenderPass.js";
import { UnrealBloomPass } from "./vendor/jsm/UnrealBloomPass.js";
import { ShaderPass } from "./vendor/jsm/ShaderPass.js";
import { HeroGlowPass, markGlow } from "./heroglow.js";
import { loadModel, releaseQueue, preloadModel, setModelAnisotropy, sharpen, upgradeTextures, setKtx2Renderer, disposeObject3D } from "./models.js";
import { Audio } from "./audio.js";
import { tg } from "./tg.js";

// Полифил CanvasRenderingContext2D.roundRect для iOS 15.0–15.3 и старых Android WebView (< 99)
if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii = 0) {
        const r = Math.min(Array.isArray(radii) ? radii[0] : radii, Math.abs(w) / 2, Math.abs(h) / 2);
        this.moveTo(x + r, y);
        this.arcTo(x + w, y, x + w, y + h, r);
        this.arcTo(x + w, y + h, x, y + h, r);
        this.arcTo(x, y + h, x, y, r);
        this.arcTo(x, y, x + w, y, r);
        this.closePath();
        return this;
    };
}

// hex-цвета материалов — в sRGB, как в дизайне
THREE.ColorManagement.legacyMode = false;

// Финальный проход после bloom: ACES-тонмаппинг, sRGB, виньетка и «киношная» обработка (CINE в config.js):
// ca — хроматика к краям кадра, speed — размытие по краям на скорости (0…1 ставит игра), shadow/light — цвет теней
// и света (тени в холод, свет в тепло вместо сплошного фиолетового), grain — зерно (если FXAA выключен; иначе — в нём),
// soft — меню: фон мягко размыт, вокруг героя (focus — где он на экране, 0…1; aspect — ширина/высота) резко
const OutputShader = {
    uniforms: { tDiffuse: { value: null }, exposure: { value: 1.1 }, sat: { value: 1 }, contrast: { value: 1 }, vig: { value: SKY.vignette ?? 0.55 },
        ca: { value: 0 }, speed: { value: 0 }, grain: { value: 0 }, time: { value: 0 }, grade: { value: 0 },
        soft: { value: 0 }, focus: { value: new THREE.Vector2(0.5, 0.6) }, aspect: { value: 0.5 },
        shadowTint: { value: new THREE.Vector3(1, 1, 1) }, lightTint: { value: new THREE.Vector3(1, 1, 1) } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
        uniform sampler2D tDiffuse; uniform float exposure, sat, contrast, vig, ca, speed, grain, time, grade, soft, aspect; uniform vec3 shadowTint, lightTint;
        uniform vec2 focus;
        varying vec2 vUv;
        vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
            vec2 d = vUv - 0.5; float r2 = dot(d, d);
            vec3 h = texture2D(tDiffuse, vUv).rgb;
            if (ca > 0.0) { // хроматика: красный и синий чуть расходятся к краям, как у объектива
                vec2 o = d * r2 * ca;
                h.r = texture2D(tDiffuse, vUv + o).r; h.b = texture2D(tDiffuse, vUv - o).b;
            }
            if (speed > 0.0) { // скорость: по краям кадр «смазан» к центру, середина (герой) — резкая
                // сдвиг выборок — случайный на пиксель: без него видны «ступеньки» (отдельные копии окон)
                vec2 s = d * speed * 0.03 * smoothstep(0.04, 0.3, r2); float j = hash(vUv * 731.0 + time);
                h = (h + texture2D(tDiffuse, vUv - s * (0.5 + j)).rgb + texture2D(tDiffuse, vUv - s * (1.5 + j)).rgb + texture2D(tDiffuse, vUv - s * (2.5 + j)).rgb) * 0.25;
            }
            if (soft > 0.0) { // меню: мягкое размытие фона (как малая глубина резкости), герой в фокусе
                float m = soft * smoothstep(0.12, 0.34, length((vUv - focus) * vec2(aspect, 1.0)));
                if (m > 0.002) {
                    vec2 px = vec2(1.0 / aspect, 1.0) * 0.0055 * m; // радиус — доля высоты кадра
                    float a = hash(vUv * 517.0) * 6.2832; // поворот узора выборок на пиксель — без «двоения»
                    vec3 sum = h;
                    for (int i = 0; i < 8; i++) {
                        float t = a + float(i) * 0.7854, rr = i < 4 ? 1.0 : 0.55;
                        sum += texture2D(tDiffuse, vUv + vec2(cos(t), sin(t)) * px * rr).rgb;
                    }
                    h = sum / 9.0;
                }
            }
            vec3 c = aces(h * exposure);
            c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
            float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
            c *= mix(vec3(1.0), mix(shadowTint, lightTint, smoothstep(0.08, 0.7, l)), grade); // тени в холод, свет в тепло
            c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, sat); // насыщенность
            c = clamp((c - 0.5) * contrast + 0.5, 0.0, 1.0);              // контраст
            float v = smoothstep(0.95, 0.35, length(d));
            c *= mix(vig, 1.0, v);
            if (grain > 0.0) c += (hash(vUv * 1024.0 + time) - 0.5) * grain * (1.0 - l * 0.6);
            gl_FragColor = vec4(c, 1.0);
        }`,
};

// Сглаживание краёв (FXAA) — последним проходом, по готовой картинке. Холст без своего сглаживания (antialias: false —
// после bloom оно всё равно терялось), и столбы, провода, полосы и край героя шли «лесенкой». res — 1/размер в пикселях
const FxaaShader = {
    uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1 / 1024, 1 / 1024) }, grain: { value: 0 }, time: { value: 0 } },
    vertexShader: OutputShader.vertexShader,
    fragmentShader: `
        uniform sampler2D tDiffuse; uniform vec2 res; uniform float grain, time; varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
            const vec3 L = vec3(0.299, 0.587, 0.114);
            vec3 nw = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * res).rgb, ne = texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * res).rgb;
            vec3 sw = texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * res).rgb, se = texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * res).rgb;
            vec3 m = texture2D(tDiffuse, vUv).rgb;
            float lnw = dot(nw, L), lne = dot(ne, L), lsw = dot(sw, L), lse = dot(se, L), lm = dot(m, L);
            float lmin = min(lm, min(min(lnw, lne), min(lsw, lse))), lmax = max(lm, max(max(lnw, lne), max(lsw, lse)));
            vec2 dir = vec2(-((lnw + lne) - (lsw + lse)), (lnw + lsw) - (lne + lse));
            float red = max((lnw + lne + lsw + lse) * 0.03125, 1.0 / 128.0);
            dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8.0, 8.0) * res;
            vec3 a = 0.5 * (texture2D(tDiffuse, vUv - dir / 6.0).rgb + texture2D(tDiffuse, vUv + dir / 6.0).rgb);
            vec3 b = a * 0.5 + 0.25 * (texture2D(tDiffuse, vUv - dir * 0.5).rgb + texture2D(tDiffuse, vUv + dir * 0.5).rgb);
            float lb = dot(b, L);
            vec3 c = lb < lmin || lb > lmax ? a : b;
            // зерно — после сглаживания (иначе FXAA принимает его за края и размазывает)
            if (grain > 0.0) c += (hash(vUv * 1024.0 + time) - 0.5) * grain * (1.0 - dot(c, L) * 0.6);
            gl_FragColor = vec4(c, 1.0);
        }`,
};

// Клип из JSON (clipsUrl). В файлах Гориллы у клипов uuid = null, а Three.js кэширует действия микшера по uuid:
// все клипы становились одним действием — включали «бег» и тут же гасили «стойку» (тот же объект), и Горилла ехала
// застывшей фигурой. Без uuid — выдаём свой
const parseClip = (json) => { const c = THREE.AnimationClip.parse(json); if (!c.uuid) c.uuid = THREE.MathUtils.generateUUID(); return c; };
const $ = (id) => document.getElementById(id);
// сколько длится «споткнулся» (с) — кусок Sliding Stumble из Meshy: запнулся, махнул руками, выровнялся
const TRIP = 0.85;
// Телефон: сцена упиралась в видеочип, а главный расход — физический свет на каждый пиксель. Без отражений окружения
// (noEnv) от него остаётся почти незаметный блик, поэтому считаем только рассеянный свет, а карты нормалей и шероховатости
// не читаем. Материалы и модели те же: подменяются куски шейдера до первой сборки
function cheapLighting() {
    const C = THREE.ShaderChunk;
    const pars = C.lights_physical_pars_fragment;
    C.lights_physical_pars_fragment = pars
        .replace(/\treflectedLight\.directSpecular \+= irradiance \* BRDF_GGX\( directLight[^\n]*\n/, "")
        .replace(/\tvec3 singleScattering = vec3\( 0\.0 \);[\s\S]*?reflectedLight\.indirectDiffuse \+= diffuse \* cosineWeightedIrradiance;\n/, "");
    if (C.lights_physical_pars_fragment.length > pars.length - 500) throw new Error("cheapLighting: шейдер three.js изменился");
    const special = "defined( USE_CLEARCOAT ) || defined( USE_SHEEN ) || defined( USE_IRIDESCENCE ) || defined( USE_TRANSMISSION ) || defined( IOR )";
    C.lights_physical_fragment = `#if ${special}
${C.lights_physical_fragment}
#else
PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb * ( 1.0 - 0.5 * metalnessFactor );
material.roughness = 1.0;
material.specularColor = vec3( 0.0 );
material.specularF90 = 0.0;
#endif`;
    C.normal_fragment_maps = "";
    C.roughnessmap_fragment = "float roughnessFactor = roughness;";
    C.metalnessmap_fragment = "float metalnessFactor = metalness;";
}

const RAGE_RED = new THREE.Color(0xff1a00);
const DIVE_TOP = 1.26; // на этой высоте таз Никиты: сидит на крышке (бак — 1,05 м, таз у модели ниже кости), ноги свисают перед баком
const LANE_SPRING = 26, LANE_LEAN = 0.02, LANE_YAW = 0.018; // перестроение: жёсткость пружины, наклон и доворот от скорости
// фура: насколько сбоку от её оси ещё держит крыша (соседние крыши перекрываются — между ними не проваливаешься),
// на сколько выше себя герой встаёт на крышу и на пандус за кадр (дальше — это удар в борт)
const TRUCK_REACH = 0.9, STEP_UP = 0.45, RAMP_STEP = 1.2;
// бросок кожуры (Никита): по доле броска — куда смотрят плечо и предплечье правой руки в осях героя (x вправо, y вверх,
// z назад): снизу спереди рука уходит вверх и за плечо. PEEL_TWIST — поворот корпуса к погоне, PEEL_LOOK — голова сверх него
const PEEL_ARM = [
    [0.25, [0.35, -0.6, -0.72], [0.2, -0.15, -0.97]],
    [0.5, [0.3, 0.8, 0.52], [0.2, 0.35, 0.92]],
    [0.7, [0.4, 0.35, 0.85], [0.3, -0.15, 0.94]],
];
const PEEL_TWIST = -1.05, PEEL_LOOK = -0.5;
const DIVE_DUCK = 0.6; // нырок в бак: во сколько раз бак ниже в подкате (под блокировку с перекладиной ~1 м)
const FLY_COUNT = 3, FLY_SIZE = 0.09; // мухи вокруг Никиты: сколько и какого размера
const MENU_FOV = 60; // угол камеры в меню на узком экране
const SKY_DRIFT = { zoom: 0.12, period: 140 }; // небо: на сколько крупнее экрана (запас для движения) и цикл покачивания, с
const RES_MIN = 0.6; // ниже этой доли разрешения автоподстройка не опускает (шаги по 0,1: 1 → 0,9 → … → 0,6)
const TALK_CALM = 4.5; // сколько секунд после начала реплики дорога впереди пустая — её успевают прочитать
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
// число «досчитывается» от 0 (easeOutCubic); без анимаций — сразу итог
const countUp = (el, to, delay = 0, ms = 900) => {
    if (!to || matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = fmt(to); return; }
    const t0 = performance.now() + delay;
    const step = (t) => {
        const k = Math.min(1, Math.max(0, (t - t0) / ms));
        el.textContent = fmt(to * (1 - (1 - k) ** 3));
        if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
};
const fmt = (n) => Math.floor(n).toLocaleString("ru-RU").replace(/\s/g, " "); // разряды — неразрывным пробелом (узкого в шрифте Unbounded нет): «1 234» не переносится
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Слабый телефон — сразу низкая графика, чтобы не грелся. Бюджетный Android обычно с 8 ядрами, поэтому
// одних ядер мало: смотрим ещё память (Chrome отдаёт 0.5, 1, 2, 4, 8 ГБ) и название видеочипа.
// Telegram на Android сам пишет класс телефона в User-Agent: «Telegram-Android/11.2.0 (Модель; Android 14; SDK 34; LOW)»
// (LOW / AVERAGE / HIGH, Bot API 8.0). Ему верим больше, чем догадкам по памяти и видеочипу.
function tgPerfClass() {
    const m = navigator.userAgent.match(/Telegram-Android\/[^(]*\([^)]*;\s*(LOW|AVERAGE|HIGH)\s*\)/i);
    return m ? m[1].toUpperCase() : null;
}

function weakDevice() {
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    if (navigator.deviceMemory && navigator.deviceMemory <= 4) return true;
    if (!ios && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) return true;
    try {
        const gl = document.createElement("canvas").getContext("webgl");
        const info = gl?.getExtension("WEBGL_debug_renderer_info");
        const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
        // Mali-400/T-серия/G31–G57, Adreno 3xx–5xx и 610–613, PowerVR — видеочипы бюджетных телефонов
        return /Mali-(4|T\d|G(31|51|52|57)\b)|Adreno \(TM\) ([3-5]\d\d|61[0-3])\b|PowerVR/i.test(gpu);
    } catch {
        return false;
    }
}

// v2.8 §14.2: «2 000», «2,000», «2000 руб», «2к», «2k», «2 тыс. руб», «1,5к» → число
function parseAnswer(raw) {
    let t = String(raw).toLowerCase().replace(/\u00a0/g, " ").replace(/₽|руб[а-я.]*|р\.?$/g, "").trim();
    let mul = 1;
    const m = t.match(/(к|k|тыс[а-я.]*)\s*$/);
    if (m) { mul = 1000; t = t.slice(0, m.index); }
    t = t.replace(/\s+/g, "").replace(/\.$/, "");
    if (mul > 1) t = t.replace(",", "."); // «1,5к» — дробь
    else if (/^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, ""); // разделители тысяч
    else t = t.replace(",", ".");
    const v = Number(t) * mul;
    return Number.isFinite(v) ? Math.round(v) : NaN;
}

const FLY_TAKEOFF = 0.75; // с: набор высоты в полёте
const RUNOUT_TIME = 2; // с: герой сбегает на нет перед заставкой босса
const QUESTION_VISIBLE_AHEAD = 75; // метры до таблички, с которых читают вопрос

class Game {
    constructor() {
        this.camMix = 0;
        this.state = "menu"; // menu → countdown → playing ⇄ paused → over
        this.audio = new Audio();
        this.best = tg.localBest();
        this.t = 0;
        // рывки камеры: dip — присед по высоте (прыжок, приземление), shake — секунды тряски, fov — «удар» угла обзора
        this.camKick = { dip: 0, shake: 0, fov: 0 };
        this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches; // «уменьшить движение» — эффекты слабее

        // Авто начинает с одного прохода рендера. Высокая графика с отражениями — вручную:
        // мощный CPU/класс HIGH от Telegram не гарантирует запас GPU и охлаждения.
        const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 820);
        this.mobile = mobile; // телефон: 60 FPS по умолчанию, облегчённая хорошая графика (QUALITY_TIERS.high.phone)
        // телефон — средняя (была слабая: на плотном экране выходило мыло); слабая — только слабым устройствам
        this.quality = QUALITY === "auto" ? (tgPerfClass() === "LOW" || weakDevice() ? "low" : "medium") : QUALITY;
        this.resScale = 1;
        this.autoQuality = this.quality;
        this.storyModelLoader = loadModel; // сюжетные сцены грузят модели через него
        // настройки игрока (музыка, звуки, вибрация, графика) — из памяти телефона
        try { this.settings = JSON.parse(localStorage.getItem("pmb_settings") || "{}"); } catch { this.settings = {}; }
        // Сохраняем выбранные игроком графику и частоту, включая старые профили.
        if (this.settings.v !== 2) {
            this.settings.v = 2;
            try { localStorage.setItem("pmb_settings", JSON.stringify(this.settings)); } catch {}
        }
        // телефон: «Высокой» больше нет (iPhone на ней давал 29 FPS против 55 на средней при почти той же картинке) — сохранённую переводим на «Авто»
        if (mobile && this.settings.quality === "high") {
            delete this.settings.quality;
            try { localStorage.setItem("pmb_settings", JSON.stringify(this.settings)); } catch {}
        }
        const requestedLocation = new URLSearchParams(location.search).get("location");
        if (["winter", "street", "auto"].includes(requestedLocation)) {
            this.settings.location = requestedLocation;
            try { localStorage.setItem("pmb_settings", JSON.stringify(this.settings)); } catch {}
        }
        // режим: ?startapp=q / noq задаёт его и снимает выбор при первом входе
        const sp = (tg.startParam || "").toLowerCase();
        if (this.settings.quality && this.settings.quality !== "auto" && QUALITY_TIERS[this.settings.quality]) this.quality = this.settings.quality; // динамическое разрешение: при нехватке кадров сначала 0.85, 0.7 — и только потом графика ниже
        this.tier = { ...QUALITY_TIERS[this.quality], ...(this.mobile && QUALITY_TIERS[this.quality].phone) }; // с первого кадра — облегчения/резкость телефона

        try {
            this.renderer = new THREE.WebGLRenderer({ canvas: $("game"), antialias: this.quality !== "low", powerPreference: "high-performance" });
        } catch (error) {
            console.error("Не удалось запустить 3D-графику", error);
            $("boot-pct").hidden = $("boot-seg").hidden = $("boot-tip").hidden = true;
            $("boot-sub").textContent = "Устройство не смогло запустить 3D-графику. Можно повторить запуск или пройти учебную сцену с золотом.";
            $("boot-recovery").hidden = false;
            $("boot-retry").onclick = () => location.reload();
            $("boot-retry").focus();
            return;
        }
        // Защита от потери WebGL-контекста при сворачивании Telegram на iOS/Android
        const glCanvas = this.renderer.domElement;
        glCanvas.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            this.contextLost = true;
            if (this.frameRequest) { cancelAnimationFrame(this.frameRequest); this.frameRequest = null; }
            if (this.state === "playing") this.pause();
        }, false);
        glCanvas.addEventListener("webglcontextrestored", () => {
            this.contextLost = false;
            this.skyKey = null;
            this.stillDrawn = false;
            this.onResize();
            this.wakeLoop();
        }, false);
        window.game = this;
        this.bootWatch(); // стартовый экран загрузки — до готовности героя, улицы и моделей
        this.setupScene();
        // диагностика FPS (perf.js): настройка «Для теста», ?perf=1 или startapp=perf
        this.perf = new PerfHud(this);
        if (this.settings.perf || /[?&]perf=1/.test(location.search) || (tg.startParam || "").toLowerCase() === "perf") this.perf.toggle(true);
        this.world = new World(this.scene, BALANCE.laneWidth, this.tier);
        if (this.location) this.setLocation(this.location, true); // герой выбран раньше, чем построилась улица
        this.cards = new CardGirls(this); // девушки с золотым слитком у края дороги
        this.hecklers = new Hecklers(this); // активистки на обочине Дубая — кидаются в Диму и Сашу
        this.chaseMission = new ChaseMission(this); // единая 3D-погоня за Наташей в тандеме с TikTok-эфиром
        this.scannerMission = new ScannerMission(this); // 3D-забег со «Сканером Паши» прямо на основной улице
        this.world.camera = this.camera;
        this.rat = createRat();
        this.scene.add(this.rat, this.rat.userData.blob);
        this.showRat(false); // до загрузки модели героя не показываем никого — крыс из примитивов только запасной
        this.heroes = {}; // загруженные модели персонажей по id
        this.profile = new Profile();
        this.hub = new Hub(this, this.profile);
        let saved = null;
        try { saved = localStorage.getItem("pmb_hero"); } catch {}
        this.selectHero(CHARACTERS.find((c) => c.id === saved && !c.locked) ? saved : CHARACTERS[0].id);
        // невыкупленного героя (раньше все были бесплатными) меняем на стартового
        this.hub.render(); // кошелёк и плитки — сразу из локальной копии
        this.profile.ready.then(() => {
            this.syncRewards().catch((error) => console.warn("Синхронизация наград недоступна", error));
            if (prize.online) restoreBossJournal(this.profile, STORIES, STORY_ROUTES);
            this.resumePrizeSync();
            if (!this.profile.owns(this.heroId)) this.selectHero(CHARACTERS[0].id);
            this.hub.render();
            for (const g of this.profile.granted || []) { // разовое начисление (GRANTS) — сказать, что пришло (валюта одна — USDT)
                setTimeout(() => { this.hub.toast(`${g.text}: +${fmt(g.usdt)} золота`); this.audio.play("record"); }, 500);
            }
        });
        window.addEventListener("online", () => this.profile.retryCloud().then(() => this.resumePrizeSync()));

        this.setupInput();
        this.setupUI();
        this.resetRun();
        this.onResize();

        this.setQuality(this.quality);
        this.applySettings();

        tg.init();
        tg.getBest().then((b) => { this.best = Math.max(this.best, b); this.renderMenu(); });

        this.clock = new THREE.Clock();
        this.pacer = new FramePacer();
        this.frameMeter = new FrameMeter();
        this.tick = (now) => { this.frameRequest = null; this.loop(now); };
        // Перезапускаем остановленный цикл только при смене экрана/окна.
        // HUD и анимации интерфейса не требуют собственного игрового кадра.
        this.screenObserver = new MutationObserver(() => this.wakeLoop());
        for (const el of document.querySelectorAll(".screen, .modal, .view, #gorilla-guide, #case-open, #boss-splash")) {
            this.screenObserver.observe(el, { attributes: true, attributeFilter: ["hidden"] });
        }
        this.wakeLoop();
    }

    setupScene() {
        // Высокая графика сглаживается в буферах постобработки; холст не дублирует MSAA.
        // Прямой рендер (телефон по умолчанию) сглаживается самим холстом: для мобильных видеочипов это почти бесплатно.
        // Включается только при создании, поэтому выключен лишь там, где с самого старта слабая графика.
        if (this.mobile && this.quality !== "high") cheapLighting();
        this.renderer.outputEncoding = THREE.sRGBEncoding;
        // плоскость отсечения для боя: камера боя стоит сбоку за бордюром, и тротуар, сугробы, ограда на её стороне
        // закрывали бойцов (Fight.camera ставит плоскость по краю дороги). Включена всегда, в забеге отнесена далеко —
        // шейдеры собираются один раз, без рывка в начале боя
        this.clipPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e6);
        this.renderer.clippingPlanes = [this.clipPlane];
        setModelAnisotropy(Math.min(this.tier.aniso || 1, this.renderer.capabilities.getMaxAnisotropy())); // до загрузки моделей
        setKtx2Renderer(this.renderer); // какие сжатые форматы умеет видеокарта — для HD-текстур в KTX2

        this.scene = new RenderScene();
        // небо — картинка во весь экран (градиент, звёзды, луна; перерисовывается под размер экрана в onResize),
        // туман вдали — цвета горизонта (SKY)
        this.scene.background = new THREE.Color(SKY.color);
        // «Довести ночь» (LOOK2) — проба по флагу
        this.look2 = /[?&]look=2/.test(location.search) || (tg.startParam || "").toLowerCase() === "look" || !!this.settings?.look2;
        this.scene.fog = this.look2 ? new THREE.Fog(SKY.color, LOOK2.fog[0], LOOK2.fog[1]) : new THREE.Fog(SKY.color, 30, 85);
        this.paintSky();
        this.scene.environment = this.envCurrent = buildEnvironment(this.renderer);

        this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100); // дальше 100 м всё равно туман

        this.hemi = new THREE.HemisphereLight(SKY.hemi[0], SKY.hemi[1], this.look2 ? LOOK2.hemi : SKY.light);
        this.scene.add(this.hemi);
        // «луна» спереди-сверху: от неё тени крыса и препятствий падают к камере
        this.renderer.shadowMap.enabled = this.tier.shadows;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        const moon = new THREE.DirectionalLight(SKY.moon, 0.9);
        moon.castShadow = this.tier.shadows;
        moon.shadow.mapSize.set(1024, 1024);
        Object.assign(moon.shadow.camera, { left: -6, right: 6, top: 10, bottom: -10, near: 1, far: 40 });
        moon.shadow.bias = -0.0008;
        this.scene.add(moon, moon.target);
        this.moon = moon;
        // подсветка крыса, чтобы цепь «70» читалась
        this.rim = new THREE.PointLight(0xffe2d2, 1.0, 4, 2);
        this.rim.visible = !(this.mobile && this.quality !== "high"); // точечный свет считается на каждый пиксель сцены
        this.scene.add(this.rim);

        // постобработка: свечение окон, фонарей, фар и монет
        this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), this.look2 ? LOOK2.bloom : 0.8, 0.5, 0.92);
        this.composer.addPass(this.bloom);
        // «Ночь+»: мягкий ореол вокруг героя (js/heroglow.js) — после свечения окон, до тонмаппинга
        if (this.look2 && LOOK2.glow) {
            this.heroGlow = new HeroGlowPass(this.scene, this.camera, LOOK2.glow);
            this.composer.addPass(this.heroGlow); // герой (this.rat) помечается слоем при выборе модели — selectHero
        }
        const output = new ShaderPass(OutputShader);
        output.uniforms.exposure.value = this.look2 ? LOOK2.exposure : SKY.exposure;
        if (this.look2) { output.uniforms.sat.value = LOOK2.sat; output.uniforms.contrast.value = LOOK2.contrast; output.uniforms.vig.value = LOOK2.vignette; }
        else { output.uniforms.sat.value = CINE.sat; output.uniforms.contrast.value = CINE.contrast; } // «кино»: чуть контрастнее и сочнее
        this.composer.addPass(output);
        this.output = output;
        output.uniforms.shadowTint.value.fromArray(CINE.shadow); output.uniforms.lightTint.value.fromArray(CINE.light);
        this.fxaa = new ShaderPass(FxaaShader); // включает setQuality (QUALITY_TIERS[…].aa)
        this.composer.addPass(this.fxaa);

        window.addEventListener("resize", () => this.onResize());
        // Telegram разворачивает окно без события resize: холст растягивался стилями, а камера и буфер оставались под старый размер — картинка сплющена и размыта
        if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { const el = this.renderer.domElement; if (el.clientWidth !== this.drawnW || el.clientHeight !== this.drawnH) this.onResize(); }).observe(this.renderer.domElement);
    }

    onResize() {
        const el = this.renderer.domElement, w = el.clientWidth || window.innerWidth, h = el.clientHeight || window.innerHeight; // настоящий размер холста: window.inner* в Telegram отстаёт
        this.drawnW = el.clientWidth; this.drawnH = el.clientHeight;
        if (!w || !h) return; // окно ещё не развернулось (Telegram, фоновая вкладка): буферы нулевого размера — ошибки WebGL
        // адаптация и тепловой ограничитель на телефоне реально снижают плотность (до 0.85), чтобы держать ровные кадры
        const scale = (this.resScale || 1) * (this.heatScale || 1), full = Math.min(window.devicePixelRatio, this.tier.ratio);
        const ratio = this.mobile ? Math.min(full, Math.max(0.85, full * scale)) : full * scale;
        this.renderer.setPixelRatio(ratio);
        this.renderer.setSize(w, h, false);
        this.canvasRect = el.getBoundingClientRect();
        this.composer.setPixelRatio(this.direct ? 1 : ratio);
        this.composer.setSize(this.direct ? 1 : w, this.direct ? 1 : h);
        // свечение считается в уменьшенном буфере: в 2 раза на компьютере, в 4 на телефоне
        const div = this.tier.bloom || 4;
        this.bloom.setSize(this.direct ? 1 : w * ratio / div, this.direct ? 1 : h * ratio / div);
        this.bloom.enabled = this.tier.bloom > 0;
        this.fxaa.uniforms.res.value.set(1 / (w * ratio), 1 / (h * ratio));
        this.camera.aspect = w / h;
        this.paintSky(w, h);
        this.baseFov = w / h < 0.8 ? 72 : 58;
        this.camera.fov = this.baseFov + this.camKick.fov;
        this.camera.updateProjectionMatrix();
        this.hudCoin = null; // куда летят монеты — пересчитать под новый размер
        if (this.sceneCovered()) this.render(); // смена размера стирает холст — последний кадр рисуем заново
        this.stillDrawn = false; // и замершую картинку паузы/итога — тоже
        this.wakeLoop();
    }

    // Небо под пропорции экрана (иначе луна вытянется в овал): градиент, звёзды, луна с ореолом. Звёзды — одни и те же
    // при каждой перерисовке (свой генератор с зерном), чтобы при повороте экрана небо не «перемешивалось»
    paintSky(w = window.innerWidth, h = window.innerHeight) {
        if (!this.scene || !w || !h) return;
        const key = `${Math.round(w / h * 100)}_${this.location}`;
        if (this.skyKey === key) return;
        this.skyKey = key;
        // Компактный размер неба на мобильных (экономит ~11 МБ VRAM и время заливки в GPU)
        const W = this.mobile ? 384 : 640, H = Math.min(this.mobile ? 512 : 960, Math.round(W * h / w)), c = document.createElement("canvas");
        c.width = W; c.height = H;
        const g = c.getContext("2d");
        const vn = this.location === "vietnam" && VIETNAM.sky;
        const winter = this.location === "winter";
        const sky = winter ? WINTER.sky : vn || SKY;
        const grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, sky.zenith); grad.addColorStop(winter ? .3 : vn ? .24 : .5, sky.mid); grad.addColorStop(winter ? .65 : vn ? .55 : 1, sky.horizon);
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        if (winter) {
            if (!this.winterSky) {
                this.winterSky = new Image();
                this.winterSky.onload = () => { if (this.location === 'winter') { this.skyKey = null; this.paintSky(); this.stillDrawn = false; } };
                this.winterSky.src = 'textures/winter/sky-v1.webp';
            }
            if (this.winterSky.complete && this.winterSky.naturalWidth) {
                // Crop to the visible upper half of the viewport so the rosy horizon remains above the road.
                const img = this.winterSky, visibleH = H * .6, sourceW = Math.min(img.width, img.height * W / visibleH);
                g.drawImage(img, (img.width - sourceW) / 2, 0, sourceW, img.height, 0, 0, W, visibleH);
                g.fillStyle = WINTER.sky.horizon; g.fillRect(0, visibleH, W, H - visibleH);
                this.setSkyCanvas(c); return;
            }
            // Soft cloud ribbons baked once into the background, no transparent cloud meshes.
            for (let i = 0; i < 14; i++) {
                const x = ((i * 317) % W), y = H * (.12 + (i % 5) * .065);
                const cloud = g.createRadialGradient(x, y, 0, x, y, W * .2);
                cloud.addColorStop(0, "rgba(245,207,226,.13)"); cloud.addColorStop(1, "rgba(245,207,226,0)");
                g.save(); g.translate(x, y); g.scale(1, .18); g.translate(-x, -y);
                g.fillStyle = cloud; g.fillRect(x - W * .2, y - W * .2, W * .4, W * .4); g.restore();
            }
            this.setSkyCanvas(c); return;
        }
        if (vn) {
            if (!this.dubaiSky) {
                this.dubaiSky = new Image();
                this.dubaiSky.onload = () => { if (this.location === "vietnam") { this.skyKey = null; this.paintSky(); this.stillDrawn = false; } };
                this.dubaiSky.src = VIETNAM.skyImage;
            }
            if (this.dubaiSky.complete && this.dubaiSky.naturalWidth) { // картинка — верх кадра, облака плывут (driftSky)
                const img = this.dubaiSky, visibleH = H * .6, sourceW = Math.min(img.width, img.height * W / visibleH);
                g.fillStyle = VIETNAM.skyFill; g.fillRect(0, 0, W, H);
                g.drawImage(img, (img.width - sourceW) / 2, 0, sourceW, img.height, 0, 0, W, visibleH);
                const d = VIETNAM.dusk, dusk = g.createLinearGradient(0, 0, 0, visibleH);
                dusk.addColorStop(0, d.top); dusk.addColorStop(.6, d.mid); dusk.addColorStop(1, d.low);
                g.globalCompositeOperation = "multiply"; g.fillStyle = dusk; g.fillRect(0, 0, W, visibleH);
                const sun = g.createRadialGradient(d.sun.x * W, d.sun.y * H, 0, d.sun.x * W, d.sun.y * H, d.sun.r * W);
                sun.addColorStop(0, `rgba(${d.sun.color},.85)`); sun.addColorStop(1, `rgba(${d.sun.color},0)`);
                g.globalCompositeOperation = "lighter"; g.fillStyle = sun; g.fillRect(0, 0, W, H);
                g.globalCompositeOperation = "source-over";
                return this.setSkyCanvas(c);
            }
            return this.paintSunset(g, W, H, vn, c);
        }
        let seed = 11;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        // звёзды: были одного размера — белые круглые точки, «снег» старой игры. Теперь почти все — пылинки
        // разного размера и яркости, чуть цветные; редкие яркие — с мягким ореолом; к горизонту (засветка города) гаснут
        for (let i = 0; i < SKY.stars; i++) {
            const x = rnd() * W, y = Math.pow(rnd(), 1.6) * H * 0.55, big = rnd() < 0.07;
            const fade = Math.pow(1 - y / (H * 0.55), 0.8);
            const a = (big ? 0.75 + rnd() * 0.25 : 0.15 + Math.pow(rnd(), 2) * 0.6) * fade;
            const tint = rnd() < 0.3 ? "200,210,255" : rnd() < 0.15 ? "255,226,200" : "255,255,255";
            if (big) {
                const halo = g.createRadialGradient(x, y, 0, x, y, 4.5);
                halo.addColorStop(0, `rgba(${tint},${a * 0.5})`); halo.addColorStop(1, `rgba(${tint},0)`);
                g.fillStyle = halo; g.fillRect(x - 5, y - 5, 10, 10);
            }
            g.fillStyle = `rgba(${tint},${a})`;
            g.beginPath(); g.arc(x, y, big ? 1.1 + rnd() * 0.5 : 0.35 + rnd() * 0.5, 0, 7); g.fill();
        }
        const m = SKY.moonDisc, mx = m.x * W, my = m.y * H, r = m.r * W;
        const halo = g.createRadialGradient(mx, my, r * 0.6, mx, my, r * 4);
        halo.addColorStop(0, "rgba(220,200,255,.45)"); halo.addColorStop(1, "rgba(220,200,255,0)");
        g.fillStyle = halo; g.fillRect(0, 0, W, H);
        g.fillStyle = "#f2eaff"; g.beginPath(); g.arc(mx, my, r, 0, 7); g.fill();
        g.fillStyle = "rgba(180,160,220,.35)";
        for (const [a, b, rr] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.15], [0.05, 0.35, 0.12]]) { g.beginPath(); g.arc(mx + a * r, my + b * r, rr * r, 0, 7); g.fill(); }
        this.setSkyCanvas(c);
    }

    // Небо не стоит на месте: картинка медленно плывёт туда-обратно (облака и звёзды «дрейфуют»), цикл — SKY_DRIFT.period с
    driftSky() {
        const tex = this.scene.background;
        if (!tex?.isTexture) return;
        if (this.location === "vietnam") { // Дубай: облака идут в одну сторону; край картинки отражается, шва нет
            tex.offset.set(this.t * 0.006, 0);
            return;
        }
        const a = (this.t / SKY_DRIFT.period) * Math.PI * 2, room = SKY_DRIFT.zoom;
        tex.offset.set(room * (0.5 + 0.5 * Math.sin(a)), room * (0.5 + 0.25 * Math.sin(a * 0.5 + 1)));
    }

    setSkyCanvas(c) {
        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        if (this.location === "vietnam") tex.wrapS = THREE.MirroredRepeatWrapping;
        tex.repeat.set(1 - SKY_DRIFT.zoom, 1 - SKY_DRIFT.zoom); // чуть крупнее экрана — есть куда плыть без краёв и повторов (driftSky)
        this.scene.background?.dispose?.();
        this.scene.background = tex;
    }

    // Sunset sky baked once at viewport size. Clouds add no meshes or per-frame work.
    paintSunset(g, W, H, sky, c) {
        let seed = 952;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const s = sky.sun, sx = s.x * W, sy = s.y * H, r = s.r * W;
        const halo = g.createRadialGradient(sx, sy, r * .4, sx, sy, r * 6);
        halo.addColorStop(0, "rgba(255,220,157,.38)"); halo.addColorStop(.4, "rgba(255,183,115,.1)"); halo.addColorStop(1, "rgba(255,160,100,0)");
        g.fillStyle = halo; g.fillRect(0, 0, W, H);
        g.fillStyle = s.color; g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill();
        for (let band = 0; band < 12; band++) {
            const y = (.06 + rnd() * .29) * H, x = rnd() * W;
            g.save(); g.translate(x, y); g.scale(1, .045 + rnd() * .03);
            const radius = W * (.2 + rnd() * .3), cloud = g.createRadialGradient(0, 0, 0, 0, 0, radius);
            cloud.addColorStop(0, band % 2 ? "rgba(255,200,161,.32)" : "rgba(116,93,126,.2)"); cloud.addColorStop(1, "rgba(200,144,146,0)");
            g.fillStyle = cloud; g.fillRect(-radius, -radius, radius * 2, radius * 2); g.restore();
        }
        // A faint distant urban silhouette underneath the actual 3D skyline, with no island hills.
        g.fillStyle = "rgba(147,111,123,.2)";
        for (let x = 0; x < W; x += 12 + rnd() * 18) {
            const h = (8 + rnd() * 32) * W / 1024;
            g.fillRect(x, H * .49 - h, 8 + rnd() * 15, h);
        }
        this.setSkyCanvas(c);
    }

    // ---- забег ---------------------------------------------------------------------------

    resetRun() {
        this.speechQ = []; this.speechNow = null; // реплики, ждущие, пока уберут карточку вопроса
        this.storyOk = 0; // верных ответов в этом забеге
        this.storyQ = 0; // сколько табличек главы уже выставлено в этом забеге
        this.pendingInput = null; // табличка с вводом числа: откроется, когда герой до неё добежит
        this.starsT = 0;
        this.fitLevel = 0; document.querySelector(".ticker")?.classList.remove("fit1", "fit2", "fit3"); // кегль капсулы — заново (fitTicker)
        this.afterSpawned = false;
        this.cordonReview = null;
        this.lastRoadReply = null;
        this.grudgeTold = false;
        clearTimeout(this.gorillaT); if ($("gorilla")) $("gorilla").hidden = true;
        this.storyOn = false;
        this.world.clear();
        this.lane = 1;
        this.x = 0;
        this.y = 0;
        this.vy = 0;
        this.questUsdt = 0;
        this.roofCounted = false;
        this.floor = 0; // высота опоры под героем: асфальт или пандус и крыша фуры (floorAt)
        this.fromRoof = false;
        this.jumping = false;
        this.slideLeft = 0;
        this.introChase = 0; // старт без отсчёта: погоня первые секунды за спиной (INTRO_CHASE)
        this.letterAt = LETTERS.at[0] + Math.random() * (LETTERS.at[1] - LETTERS.at[0]); // на каком метре буква слова
        this.letterSent = false;
        this.world.letterNext = null;
        clearInterval(this.contTick); // «Продолжить?» прошлого забега
        $("cont").hidden = true;
        this.speed = BALANCE.speedStart;
        this.runTime = 0;
        this.distance = 0;
        this.hudScore = 0;
        this.localRunId = null;
        this.usdt = 0;
        this.coinCount = 0;
        this.cards?.reset();
        this.hecklers?.reset();
        this.chaseLate = 0; // «Фора» за Карты: Мизулина стартует позже
        this.credited = { usdt: 0 }; // сколько из этого забега уже зачислено в кошелёк
        this.appealUsed = false;
        this.boostLeft = 0;
        this.fx = { magnet: 0, honey: 0, shield: 0, safe: 0, fly: 0, focus: 0, windproof: 0, forgive: 0, ram: 0 }; // добавки: секунды магнита, мёда и полёта, щит, неуязвимость
        this.runout = null;
        this.dropStage?.();
        this.stumble = 0;  // после первого удара: сколько ещё секунд ДПС на хвосте
        this.trip = 0;     // клип «споткнулся» (TRIP)
        this.windedAt = 0; // когда герой снова выдохнется (perk.winded)
        this.freeBoss = null; // бой свободного забега (startFreeBoss)
        this.bag = 0; // Никита: мусор в мешке
        this.rageOff();
        this.dropBrigade();
        for (const b of this.blownList || []) { // прошлый забег: инспекторов и погоню — на место
            if (!b.back) continue;
            const o = b.o;
            o.position.x = b.from[0]; o.position.y = b.from[1]; o.rotation.x = b.from[2]; o.rotation.z = b.from[3];
            o.visible = true; o.userData.blown = false;
        }
        this.blownList = [];
        for (const p of this.vapePuffs || []) p.visible = false;
        this.loadBrigade();
        this.quirkLeft = this.quirk.charges || 0;
        this.rageCoins = 0;
        this.invest = null;
        this.grabAt = 0;
        this.tomatoes = 0;
        this.peels = NIKITA_PEEL.start;
        this.throwT = 0;
        this.xv = 0;
        this.dropPeel();
        this.endDive(false);
        if (this.world) this.world.trashOn = !!this.perk.trash;
        if (this.world && this.perk.trash) this.loadDiveBin();
        this.renderBag();
        this.renderPeel();
        this.renderQuirk();
        this.freeBossAt = FREE_BOSS.at[0] + Math.random() * (FREE_BOSS.at[1] - FREE_BOSS.at[0]);
        this.freeBossAsked = false;
        this.talkCalm = 0; // сколько ещё секунд дорога пустая — на экране реплика (speech)
        this.sickCatch = null; this.sickDone = false; // больной герой: Мизулина ещё не догоняла
        this.slowLeft = 0;
        this.prevLane = 1;
        if (this.chaser) this.chaser.visible = false;
        this.chaseMission?.stop("force");
        this.scannerMission?.stop();
        this.flight = null;
        this.phase = 0;
        this.nextRowZ = this.location === 'winter' ? -28 : -40;
        // стены-возражения: где следующая, серия правильных, ошибки по типам клиентов за забег
        this.nextWallAt = this.wallGap(this.questions ? WALLS.firstAt : ARCHES.firstAt);
        this.endBossFight(true); // экзамен Инакова (this.boss) — часть финального боя
        this.bossCalm = null; // тишина перед боссом: { left: метров, i }
        this.bossTried = false; // босс в этом забеге уже был
        this.bossPendingAtStart = this.profile.bossReady();
        this.runChapter = null; // какую главу закрыл этот забег
        this.chooseLock = 0;
        this.walls = []; // стены впереди (на экзамене их бывает несколько сразу)
        this.wallStreak = 0;
        this.wallStats = {};
        this.world.noCars = false;
        // «Ислам дует»
        if (this.wind) this.world.dropObstacle(this.wind.npc);
        this.wind = null;
        this.nextWindAt = WIND.firstAt;
        // «Ислам вентилирует»
        if (this.vent) for (const o of [this.vent.fan, this.vent.npc]) this.world.dropObstacle(o);
        this.vent = null;
        this.nextVentAt = VENT.firstAt;
        this.ventPush = this.ventOff = 0;
        // умения героя: кнопка (раз за забег), «Таран», запасная жизнь, прощённая ошибка на стене
        this.skillUsed = false;
        this.ram = 0;
        this.ramBoost = 0; // сколько ударов тарана дал Берсерк (умение Саши не сгорает вместе с ним)
        this.lives = this.perk?.extraLife || 0;
        this.wallForgive = this.perk?.wallForgive || 0;
        this.fx.turbo = 0;
        this.renderSkill();
        this.boostsUsed = 0;
        this.renderBoosts();
        this.cause = null;
        this.rat.position.set(0, 0, 0);
        this.rat.rotation.set(0, 0, 0);
        this.updateHud();
    }

    // Старт только из меню или с экрана проигрыша. Отсчёт можно прервать (ушли в меню) — тогда забег не начнётся:
    // раньше он стартовал через 2,4 с всё равно, невидимо под меню
    async start({ fromJournal = false, profileReady = this.profile.ready } = {}) {
        if (this.hub.introOpen && !fromJournal) return;
        if (this.hub.guide.active) return;
        if ((this.state !== "menu" && this.state !== "over") || this.heroLoading) return;
        const entry = this.state;
        if (this.startPending) return;
        this.startPending = true;
        try { await profileReady; } finally { this.startPending = false; }
        if (this.state !== entry || this.heroLoading || this.hub.guide.active) return;
        // Свайп в журнале ведёт в обычный забег, даже если в старом профиле
        // осталась контрольная точка. Сама точка и результаты экзамена сохраняются.
        if (entry === "menu") this.journalRun = fromJournal;
        this.dropIntroStage();
        this.world.placeNikitas();
        const chapterStory = this.story;
        if (chapterStory && (this.profile.data.storyBoss === chapterStory.id || this.profile.data.story > 0)) {
            this.audio.unlock();
            this.recordStoryStart(chapterStory.id);
            return this.enterStoryRoute(chapterStory);
        }
        if (chapterStory) {
            // Каждая глава использует уже существующий район — без дополнительных постоянных источников света.
            // Смена района тяжёлая: применяем выбор под затемнением до первого кадра сцены.
            const toLocation = () => this.setLocation(this.runLocation(chapterStory));
            if (chapterStory.id === 1 && !this.profile.data.phoneSceneSeen) {
                // Новое телефонное интро уже проигралось до старта забега — сразу идём в 3D-погоню за Наташей
                this.profile.data.phoneSceneSeen = true;
                (this.profile.data.storyIntros ||= {})[1] = true;
                this.profile.save();
            } else if (chapterStory.id > 1 && !(this.profile.data.chapterScenes || {})[chapterStory.id]) {
                this.state = "storyintro";
                this.rat.position.set(0, 0, 0);
                this.rat.rotation.set(0, 0, 0);
                this.show("hud"); $("hud").hidden = true;
                const stage = new StoryStage(this.scene, chapterStory.id, 0, this.storyModelLoader);
                await this.underFade(async () => { toLocation(); for (let i = 0; i < 120 && !stage.ready; i++) await wait(50); this.initTextures(stage.root); });
                if (this.state !== "storyintro") { stage.dispose(); return; }
                this.clearStageSidewalk(stage); // Никита на баке и банкомат у края кадра — на время ролика прячем (на ПК его резало краем экрана)
                await new Promise(resolve => { this.chapterScene = new ChapterScene(this, chapterStory, resolve, stage); });
                this.chapterScene = null;
                for (const o of this.stageHidden || []) o.visible = true;
                this.stageHidden = null;
                if (this.state !== "storyintro") return;
                (this.profile.data.storyIntros ||= {})[chapterStory.id] = true;
                (this.profile.data.chapterScenes ||= {})[chapterStory.id] = true;
                this.profile.save();
                this.state = "menu";
            }
            this.state = "storyintro";
            await this.underFade(toLocation);
            if (this.state !== "storyintro") return;
            this.state = "menu";
        } else this.setLocation(this.heroLocation(this.heroId));
        this.endArrest();
        const run = this.runId = (this.runId || 0) + 1;
        this.audio.unlock();
        this.resetRun();
        if (this.questions && this.story) this.recordStoryStart(this.story.id);
        this.cardRunId = null; // «Карта»: сервер засекает старт забега и сам считает лимит карт
        prize.cardRun().then((r) => {
            if (this.runId !== run || !r?.runId) return;
            this.cardRunId = r.runId;
            if (typeof r.cards === "number") this.profile.setCards(r.cards); // баланс ведёт сервер
            for (const id of r.heroes || []) this.profile.unlockHero(id); // эксклюзивные герои, купленные за Карты (хранит сервер)
            this.cardPerks(r.perks || []); // сервер уже списал по одному каждого купленного
            const left = this.profile.data.cardPerksSrv;
            if (left) for (const id of r.perks || []) if (left[id] > 0) left[id]--;
        });
        $("daily").hidden = true; // ежедневная награда не висит поверх забега (заберётся в меню)
        $("mode").hidden = true;
        this.show("hud");
        // старт без отсчёта «3-2-1», как в раннерах: сразу «ПОГНАЛИ!» и бег, погоня первые секунды дышит в спину
        // (в главе с погоней и у больного героя своя погоня — там без этого)
        const cd = $("countdown");
        cd.hidden = false;
        cd.textContent = "ПОГНАЛИ!";
        cd.classList.remove("pop"); void cd.offsetWidth; cd.classList.add("pop");
        this.audio.play("go");
        setTimeout(() => { if (this.runId === run) cd.hidden = true; }, 700);
        if (!this.story?.chase && !this.heroCfg?.sick) this.introChase = INTRO_CHASE;
        this.applyBoosts(); // добавки тратятся, только когда забег точно начался
        // loadFriends() больше не бьёт top(50) на старте каждого забега — таблица грузится при открытии «Рейтинга»
        const st = this.story;
        const tandemChase = !!(st?.id === 1 && this.questions && !this.profile.data.mizBeaten);
        if (tandemChase) this.chaseMission.start();
        const nb = this.nextBoss();
        const ch2 = !st && this.questions && this.profile.chapter().index === 1; // глава 2: намёк «Горилла = Павел» (v2.7 §13.2)
        if (ch2) setTimeout(() => this.runId === run && this.state === "playing" && this.gorilla(GORILLA_HINT_CH2, false, 3400), 900);
        if (!st && nb) setTimeout(() => this.runId === run && this.state === "playing" && this.gorilla(nb.text, false, 5200), ch2 ? 5600 : 900);
        if (st && this.questions && !tandemChase) setTimeout(() => this.runId === run && this.state === "playing" && this.gorilla((st.chase && !this.grudge && st.chaseHint) || st.hub || `${st.name}: ${st.title}. Страх ${st.fear}. После вопросов выберешь свой маршрут.`, true, 4500), 900);
        this.chaserSaid = false;
        const sick = this.heroCfg?.sick;
        if (sick) setTimeout(() => this.runId === run && this.state === "playing" && this.hub.toast(sick.start), 1200);
        const lines = HERO_LINES[this.heroId];
        // реплика героя — после подсказки Гориллы о главе или боссе (она выходит на старте), а не поверх неё
        const told = this.questions && (this.story || this.nextBoss());
        if (lines && !tandemChase) setTimeout(() => { if (this.runId === run && this.state === "playing") this.speech(CHARACTERS.find((c) => c.id === this.heroId)?.name, pick(lines), 3000); }, told ? 9500 : 2600);
        this.state = "playing";
        if (fromJournal) this.move(1);
        this.renderBoosts(); // кнопки бустов оживают со стартом
        this.audio.music("run");
        tg.guardClose(true);
        if (document.hidden) this.pause(); // свернули приложение, пока забег запускался
    }

    // Живой 3D-забег со «Сканером Паши» прямо в основном 3D-движке (после эфира или ?scanner=1)
    startScannerPreview() {
        this.closeStoryRoute();
        this.storyOn = false;
        this.dropIntroStage();
        this.world.placeNikitas();
        this.setLocation("street");
        this.endArrest();
        const run = this.runId = (this.runId || 0) + 1;
        this.audio.unlock();
        this.resetRun();
        $("daily").hidden = true;
        $("mode").hidden = true;
        this.show("hud");
        this.introChase = 0;
        const cd = $("countdown");
        cd.hidden = false;
        cd.textContent = "ПОГНАЛИ!";
        cd.classList.remove("pop"); void cd.offsetWidth; cd.classList.add("pop");
        this.audio.play("go");
        setTimeout(() => { if (this.runId === run) cd.hidden = true; }, 650);
        this.scannerMission.start();
        this.state = "playing";
        this.wakeLoop?.();
        this.renderBoosts();
        this.audio.music("run");
        tg.guardClose(true);
    }

    // добавки из NS Store, купленные на этот забег: по одной каждой
    // Бусты из NS Store не включаются сами: в забеге справа кнопки купленных, нажал — сработал (как в Subway Surfers).
    // За забег — не больше BOOST_LIMIT. Автоматически — только ×2 на забеги из «Финансового Ебобо».
    applyBoosts() {
        this.boostsUsed = 0;
        const d = this.profile.data;
        if (d.x2runs > 0) { d.x2runs--; this.boostLeft = 600; this.hub.toast("В забеге: ×2 монеты"); this.profile.save(); } // «Финансовый Ебобо»
        // купленное за Карты — на этот забег (economy_v7)
        this.dashTo = 0;
        if (!prize.online) { // в Telegram купленное хранит сервер — придёт в ответе cardrun (cardPerks ниже)
            const perks = d.cardPerks || {}, took = [];
            for (const id of Object.keys(perks)) if (perks[id] > 0) { perks[id]--; took.push(id); }
            this.cardPerks(took);
            this.profile.save();
        }
        this.renderBoosts();
        this.updateHud();
    }

    renderBoosts() {
        const bar = $("boost-bar");
        for (const el of bar.querySelectorAll(".bst:not(.bst-skill)")) el.remove();
        const left = BOOST_LIMIT - (this.boostsUsed || 0);
        const next = this.profile.data.next || {};
        let n = 0;
        for (const b of BOOSTS) {
            if (!(next[b.id] > 0) || n >= 4) continue;
            n++;
            const el = document.createElement("button");
            el.className = b.name.length > 9 ? "bst long" : "bst"; // «Устойчивость» — подпись мельче, чтобы влезла
            el.dataset.id = b.id;
            el.disabled = left <= 0 || this.state !== "playing";
            el.innerHTML = `<img src="${b.art}" alt=""><b>${b.name}</b><i>${next[b.id]}</i>`;
            el.onclick = () => { if (this.boostTap()) this.useBoost(b.id); };
            bar.prepend(el);
        }
    }

    // кнопка буста или умения нажата тапом, а не концом свайпа, который начался на ней
    boostTap() {
        return performance.now() - (this.lastSwipe || 0) > 500;
    }

    useBoost(id) {
        const b = BOOSTS.find((x) => x.id === id), next = this.profile.data.next;
        if (!b || this.state !== "playing" || !(next[id] > 0) || (this.boostsUsed || 0) >= BOOST_LIMIT) return;
        next[id]--;
        this.boostsUsed = (this.boostsUsed || 0) + 1;
        this.profile.save();
        if (id === "fokus") { this.fx.magnet = Math.max(this.fx.magnet, BOOST_TIME); this.fx.focus = BOOST_TIME; }
        if (id === "ryvok") { this.fx.honey = BOOST_TIME; if (this.grudge && this.stumble > 0) this.grudgeSay("dash"); }
        if (id === "ustoychivost") this.fx.windproof = BOOST_TIME;
        if (id === "spokoystvie") this.fx.forgive = BOOST_TIME;
        if (id === "shchit") this.fx.shield = BOOST_TIME;
        if (id === "berserk") { // таран отсчитывается после посадки: стены на время полёта отодвигаются, в воздухе он бы пропал
            this.ram = (this.ram || 0) - (this.ramBoost || 0) + b.charges;
            this.ramBoost = b.charges;
            this.fx.ram = BOOST_TIME;
            this.fly(BOOST_TIME);
        }
        if (id === "magnit") this.fx.magnet = Math.max(this.fx.magnet, BOOST_TIME);
        this.hub.toast(`${b.name}: ${b.text}`);
        this.audio.play("boost");
        tg.haptic("heavy");
        this.kick(0.15, 5);
        this.renderBoosts();
        this.updateHud();
    }

    // Апелляция: продолжить с того же места за USDT (валюта одна), один раз за забег
    appeal() {
        if (!APPEAL_ENABLED || this.state !== "over" || this.appealUsed || !this.profile.pay({ usdt: APPEAL_PRICE })) return;
        // сцена задержания: Мизулина застыла в жесте «протокол» (бег остановлен), а класс arresting прячет
        // бусты и плашки добавок. Без этого после апелляции за героем ехала застывшая фигура, а кнопок бустов не было
        this.endArrest();
        this.appealUsed = true;
        this.audio.play("buy");
        for (const o of this.world.obstacles) {
            if (o.position.z > -25 && o.position.z < 6) { o.visible = false; o.userData.type = "decor"; }
        }
        this.fx.safe = 2;
        this.cause = null;
        this.show("hud");
        this.state = "playing";
        this.audio.music("run");
        tg.guardClose(true);
    }

    get perk() {
        return HERO_PERKS[this.heroId] || {};
    }

    // В меню с паузы или с экрана проигрыша. Ушёл с паузы — собранное в забеге всё равно в кошелёк.
    // камера не летит через дома от спины к лицу героя: затемнение, под ним всё переставляем, и меню проявляется
    async toMenu() {
        if (this.menuFade) return;
        this.menuFade = true;
        $("fade").classList.add("on");
        await wait(650); // затемнение .5 с стартует с задержкой кадра: перестановка только на полностью чёрном
        this.toMenuNow();
        this.camMix = 0;
        this.curveMix = 0;
        curveUniform.value = curveSide.value = 0;
        await wait(100); // кадр уже в меню, только потом проявляем
        $("fade").classList.remove("on");
        this.menuFade = false;
    }

    toMenuNow() {
        this.closeStoryRoute();
        this.chaseMission?.stop("force");
        this.scannerMission?.stop();
        this.world.placeNikitas();
        this.dropIntroStage();
        this.endArrest();
        if (this.state === "paused") {
            this.submitRun(); // вышел с паузы — набранное тоже результат забега
            const du = this.usdt - this.credited.usdt;
            this.credited = { usdt: this.usdt };
            if (du) {
                this.profile.earn(du);
                this.hub.toast(`В кошелёк +${fmt(du)} золота`);
            }
        }
        tg.guardClose(false);
        this.state = "menu";
        this.journalRun = false;
        this.audio.music("menu");
        this.resetRun();
        this.renderMenu();
        this.show("menu");
        setTimeout(() => this.state === "menu" && this.hub.showDaily(), 600); // награда, не забранная перед забегом
    }

    pause() {
        if (this.state !== "playing" || this.chaseMission?.morphStarted || this.scannerMission?.finishShown) return;
        this.state = "paused";
        this.audio.music("pause");
        this.show("pause");
    }

    resume() {
        if (this.state !== "paused") return;
        this.audio.unlock();
        this.state = "playing";
        this.audio.music("run");
        this.show("hud");
    }

    gameOver(cause) {
        this.rageOff();
        this.chaseMission?.stop("force");
        this.scannerMission?.stop();
        clearTimeout(this.headT);
        $("head-text").hidden = true;
        this.squash = null; // поймали в прыжке или на приземлении: шаг больше не идёт, и герой остался бы сжатым на всю сцену
        this.rat.scale.set(1, 1, 1);
        this.state = "over";
        tg.guardClose(false);
        this.cause = cause;
        this.audio.music("menu");
        this.audio.play("hit");
        if (cause === "cop" || cause === "caught") this.audio.play("busted");
        // поймала погоня — сцена задержания (герой лежит, Мизулина над ним, мигалки), потом экран проигрыша
        const arrest = (cause === "caught" || cause === "wall") && this.chaser?.visible && this.chaser.userData.mixer;
        if (arrest) this.startArrest();
        else if (this.chaser) this.chaser.visible = false;
        this.stumble = 0;
        tg.haptic("error");
        this.kick(0.5, 10);
        this.overAt = this.t;

        const caughtAfterChapter = cause === "caught" && this.grudge;
        const penalty = caughtAfterChapter ? Math.round(Math.max(0, this.usdt - this.credited.usdt) * CHASE_GRUDGE.penalty) : 0;
        this.usdt -= penalty;
        if (caughtAfterChapter) setTimeout(() => this.grudgeSay("caught", 3600), 300);
        const score = this.score();
        this.submitRun();
        this.hub.friendHint(score);
        const isBest = score > this.best, prevBest = this.best;
        if (isBest) {
            this.best = score;
            tg.saveBest(score);
            setTimeout(() => this.audio.play("record"), 700);
        }
        $("over-cause").textContent = cause === "caught" && this.grudge ? `${CHASERS[this.chaserKey()]?.name || CHASER.name}: «${this.grudgeLine("caught")}»`
            : cause === "caught" && this.sickDone && this.heroCfg?.sick ? this.heroCfg.sick.over
            : cause === "caught" && this.chaserKey() ? pick(this.chaserCfg().caught) : pick(DEATH_TEXT[cause]);
        $("over-new").hidden = !isBest;
        const reply = this.lastRoadReply;
        const showReply = reply && (this.runTime - reply.at <= 8 || this.speechQ.some(entry => entry.args[1] === reply.text));
        const review = $("over-road-reply");
        review.hidden = !showReply;
        review.querySelector("p").textContent = showReply ? reply.text : "";
        $("over-best").innerHTML = isBest ? "" : `Рекорд <b>${fmt(this.best)}</b>`;
        document.querySelector(".over-card").classList.toggle("is-best", isBest);

        // в кошелёк — то, что ещё не зачислено (после апелляции забег продолжается)
        const du = this.usdt - this.credited.usdt;
        this.credited = { usdt: this.usdt };
        this.profile.earn(du);
        // проиграл боссу — он ждёт в следующем забеге
        const lostBoss = this.bossFight?.cfg;
        this.endBossFight();
        this.bossCalm = null;
        if (lostBoss) $("over-cause").textContent = `${lostBoss.name}: «${lostBoss.lose}»`;
        $("over-wallet").innerHTML = `В кошелёк <b>+${fmt(du)} золота</b> · всего ${fmt(this.profile.usdt)} золота`
            + (penalty ? `<br>При поимке потеряно ${fmt(penalty)} золота` : "")
            + (this.cards.got ? `<br>Слитки <b>+${this.cards.got}</b> · всего ${this.profile.cards}` : "");
        $("over-cards").textContent = this.cards.got;
        const appeal = $("btn-appeal"), canAppeal = this.profile.usdt >= APPEAL_PRICE;
        // хватает на апелляцию — сначала «Продолжить?» с таймером (offerContinue); не успел — в итогах её уже нет
        const offer = APPEAL_ENABLED && !this.appealUsed && canAppeal;
        appeal.hidden = !APPEAL_ENABLED || this.appealUsed || offer;
        appeal.disabled = !canAppeal;
        $("appeal-sub").textContent = canAppeal ? "Продолжить с того же места" : `Нужно ${fmt(APPEAL_PRICE)} золота`;
        $("appeal-price").textContent = `${fmt(APPEAL_PRICE)} золота`;
        const counters = [["over-score", score, 0], ["over-usdt", this.usdt, 250], ["over-dist", this.distance, 320]];
        for (const [id] of counters) $(id).textContent = "0";
        // стены за забег — в профиль (по ним менеджер поймёт тип клиента)
        this.profile.addWallStats(this.wallStats);
        this.wallStats = {};
        $("wall-q").hidden = true;
        this.slowK = 1;
        if (this.slowmo) { this.slowmo = false; document.body.classList.remove("slowmo"); }
        $("wind-q").hidden = true;
        $("wind-hint").hidden = true;
        this.world.blowWind(null);
        this.windSlide = 0;
        $("vent-q").hidden = true; // вентилятор: забег кончился — ветер тоже (и после апелляции не дует дальше)
        if (this.vent) this.vent.state = "done";
        this.ventPush = this.ventOff = 0;
        // глава закрыта в этом забеге (победа над боссом); кодовая фраза — только в режиме с вопросами
        const chapter = this.runChapter;
        this.hub.learn?.overCard($("over-lesson")); // «Урок за минуту» после забега
        const phraseBox = $("over-phrase");
        phraseBox.hidden = chapter === null;
        if (chapter !== null) {
            const done = CHAPTERS[chapter - 1];
            phraseBox.innerHTML = `<span class="label">Глава ${chapter} «${done.name}» пройдена</span>`
                + (this.questions ? `<p>Кодовая фраза</p><b>${done.phrase}</b>
                <button class="btn-small" id="btn-phrase">${done.final ? "Забрать разбор →" : "Назвать менеджеру →"}</button>` : `<p>${chapter < CHAPTERS.length ? `Дальше: ${CHAPTERS[chapter].name}` : "Сезон 1 пройден!"}</p>`);
            const bp = $("btn-phrase");
            if (bp) bp.onclick = () => this.hub.razbor();
        }
        const showOver = () => {
            if (this.state !== "over") return;
            $("gorilla").hidden = true; // та же фраза уже в шторке
            this.show("over");
            $("arrest").hidden = true;
            for (const [id, to, delay] of counters) countUp($(id), to, delay);
        };
        const results = () => {
            if (this.state !== "over") return;
            if (isBest && score > 0) this.recordScreen = new RecordScreen(this, score, prevBest, showOver);
            else showOver();
        };
        setTimeout(() => {
            if (this.state !== "over") return;
            if (offer) this.offerContinue(results); else results();
        }, this.arrest?.scene ? CATCH_END * 1000 : arrest ? 2700 : 700);
    }

    // «Продолжить?» поверх замершего кадра удара: кольцо тает CONTINUE_TIME секунд (CSS, без перерисовки каждый кадр).
    // Апелляция — забег дальше с того же места; «нет» или время вышло — итоги забега (then)
    offerContinue(then) {
        const box = $("cont"), run = this.runId;
        let left = CONTINUE_TIME;
        $("cont-n").textContent = left;
        $("cont-price").textContent = `${fmt(APPEAL_PRICE)} золота`;
        box.style.setProperty("--t", `${CONTINUE_TIME}s`);
        box.classList.remove("go");
        box.hidden = false;
        void box.offsetWidth;
        box.classList.add("go");
        const close = (next) => {
            clearInterval(this.contTick);
            box.hidden = true;
            $("btn-cont").onclick = $("btn-cont-no").onclick = null;
            if (this.runId === run && this.state === "over") next?.();
        };
        clearInterval(this.contTick);
        this.contTick = setInterval(() => {
            if (this.runId !== run || this.state !== "over") return close();
            if (--left <= 0) close(then);
            else $("cont-n").textContent = left;
        }, 1000);
        $("btn-cont").onclick = () => close(() => this.appeal());
        $("btn-cont-no").onclick = () => close(then);
        tg.haptic("warning");
    }

    // Результат забега — в рейтинг: сервер проверит по своему времени старта (cardRunId) и оставит лучший результат.
    // Один забег можно прислать несколько раз (после апелляции очков больше) — в таблице всё равно максимум
    // надпись над головой героя вместо всплывашки сверху: следует за ним, пока не погаснет
    headText(text) {
        const el = $("head-text");
        el.textContent = text;
        el.hidden = false;
        el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
        this.headHalf = Math.min((el.offsetWidth || 160) / 2 + 8, innerWidth / 2);
        clearTimeout(this.headT);
        this.headT = setTimeout(() => { el.hidden = true; }, 2200);
        this.placeHeadText();
    }

    placeHeadText() {
        const el = $("head-text");
        if (el.hidden || !this.rat) return;
        const v = (this.headV ||= new THREE.Vector3()).set(this.x, this.y + 2.05, 0).project(this.camera);
        const y = Math.max(96, ((1 - v.y) / 2) * innerHeight), half = this.headHalf || 88;
        const x = Math.min(innerWidth - half, Math.max(half, ((v.x + 1) / 2) * innerWidth));
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    }

    // прогресс ежедневного задания; не сохраняем каждый прыжок — профиль пишется в конце забега
    quest(id, n = 1, mode) {
        questAdd(this.profile.data, id, n, mode);
    }

    submitRun() {
        if (!(this.distance > 0)) return;
        const beforeAch = achReady(this.profile.data);
        this.profile.data.bestDist = Math.max(this.profile.data.bestDist || 0, Math.floor(this.distance));
        this.quest("dist", this.distance, "max");
        this.quest("usdt", Math.max(0, this.usdt - (this.questUsdt || 0)));
        this.questUsdt = this.usdt; // после апелляции забег тот же: считаем только новое
        if (this.questRun !== this.runId) { this.questRun = this.runId; this.quest("runs"); }
        this.profile.save();
        this.hub.renderTasksDot();
        if (achReady(this.profile.data) > beforeAch) {
            setTimeout(() => this.hub.toast("Новая ачивка открыта · забери в «Заданиях»"), 450);
        }
        const got = (r) => { // NSS за забег: 1 за 200 м, начисляет сервер после проверки результата
            if (!r?.meta) return;
            this.hub.meta = r.meta;
            if (r.nss) this.hub.toast(`+${r.nss} NSS за забег`);
            this.hub.render();
        };
        if (prize.online) { if (this.cardRunId) prize.runScore(this.cardRunId, this.distance, this.usdt, this.heroId).then(got); }
        else got(metaApi.localRun(this.localRunId ||= `${Date.now().toString(36)}`, this.distance, this.heroId));
    }

    // очки = профит в USDT ×10 + пройденные метры (так же считает сервер рейтинга — api/_lib/rating.mjs)
    score() {
        return this.usdt * 10 + Math.floor(this.distance);
    }

    // ---- управление ----------------------------------------------------------------------

    move(dir) {
        if (this.state !== "playing") return;
        const lane = Math.max(0, Math.min(2, this.lane + dir));
        if (lane === this.lane) { // уже на крайней полосе: свайп в её сторону — выбор таблички, в которую и так бежим
            if (this.slowmo) this.chooseAnswer(this.walls.find((x) => !x.answered && !x.arch), lane);
            return;
        }
        this.prevLane = this.lane;
        this.lane = lane;
        if (this.quirk.grab && this.t >= (this.grabAt || 0)) { this.grabAt = this.t + this.quirk.grabEvery; this.fx.magnet = Math.max(this.fx.magnet, this.quirk.grab); } // Спиди: перехват
        // две таблички: свайп к ней — это и есть ответ (раньше герой ещё секунд 8 полз на малой скорости)
        if (this.slowmo) { const w = this.walls.find((x) => !x.answered && !x.arch); if (w && !w.chosen && w.answers.length === 2 && lane !== 1) this.chooseAnswer(w, lane); }
        this.ventOff = 0; // против ветра вентилятора: свайп — снова точно на полосе
        this.audio.play("swipe");
        tg.haptic("light");
    }

    jump() {
        if (this.state !== "playing" || this.jumping || this.flight) return;
        // в замедлении перед стеной свайп вверх — «выбираю ответ на своей полосе». Повторный свайп по той же стене —
        // ничего (раньше он выбирал ответ следующей стены — «двойной свайп»). После выбора 0,35 с без прыжка.
        if (this.slowmo || this.runTime < this.chooseLock) {
            const w = this.walls.find((x) => !x.answered && !x.arch);
            // две таблички, а герой посередине: выбирать нечего. Раньше свайп вверх «выбирал» пустую полосу, блокировал кнопки, и вопрос пропадал
            if (w && !w.chosen && w.answers.length === 2 && this.lane === 1) { this.hub.toast("Свайпни к табличке: влево или вправо"); return; }
            if (w && !w.chosen) this.chooseAnswer(w, this.lane);
            if (w || this.runTime < this.chooseLock) return;
        }
        this.jumping = true;
        this.slideLeft = 0;
        this.vy = BALANCE.jumpPower * (this.fx.honey > 0 ? 1.3 : 1); // «Рывок» — прыжок выше
        this.camKick.dip = -0.16; // камера на миг приседает и догоняет героя
        this.squash = { t: 0, up: 1 };
        this.quest("jump");
        this.audio.play("swipe");
        tg.haptic("medium");
    }

    slide() {
        if (this.state !== "playing") return;
        if (this.flight) return this.dropFlight();
        if (this.jumping) this.vy = -BALANCE.jumpPower * 1.4; // быстрое приземление, как в сабвее
        // уже в подкате: клип доиграл и замер бы на последнем кадре, пока идёт новый отсчёт, — начинаем кувырок заново
        const roll = this.rat.userData.actions?.slide;
        if (this.slideLeft > 0 && this.rat.userData.current === "slide" && roll) roll.reset().play();
        this.slideLeft = BALANCE.slideTime * (this.perk.slide || 1);
        this.quest("slide");
        this.world.splash(this.x, 0, 20, 1.2);
        this.world.ring(this.x, -0.2, 1.7, 0.5);
        this.audio.play("swipe");
        tg.haptic("light");
    }

    setupInput() {
        document.addEventListener("keydown", (e) => {
            if (this.hub.introOpen) return;
            // В формах, разделах и диалогах ввод принадлежит интерфейсу, а не забегу под ним.
            if (e.defaultPrevented || e.target.isContentEditable || e.target.closest?.("input, textarea, select, .modal, #learn-play, #view-learn")) return;
            if (this.state === "storyroute" || (this.state === "menu" && (this.hub.current !== "run" || this.menuModal()))) return;
            if ((this.state === "paused" && $("pause").hidden) || (this.state === "over" && $("over").hidden)) return;
            const k = e.code;
            if (e.repeat) return; // зажатая стрелка не должна перекидывать через полосы
            // Enter на кнопке нажимает саму кнопку — второй раз её действие не повторяем (было: «В меню» + старт)
            if ((k === "Enter" || k === "Space") && e.target.closest?.("button")) return;
            if (k === "ArrowLeft" || k === "KeyA") this.move(-1);
            else if (k === "ArrowRight" || k === "KeyD") this.move(1);
            else if (k === "ArrowUp" || k === "KeyW" || k === "Space") { e.preventDefault(); this.jump(); }
            else if (k === "ArrowDown" || k === "KeyS") this.slide();
            else if (k === "KeyE" || k === "ShiftLeft" || k === "ShiftRight") this.useSkill();
            else if (k === "KeyQ") this.throwPeel();
            else if (k === "KeyR") this.cashBag();
            else if (k === "KeyF") this.useQuirk();
            else if (/^Digit[1-4]$/.test(k)) { const el = $("boost-bar").querySelectorAll(".bst:not(.bst-skill)")[+k.slice(5) - 1]; if (el) this.useBoost(el.dataset.id); }
            else if (k === "Escape" || k === "KeyP") this.state === "paused" ? this.resume() : this.pause();
            else if (k === "Enter" && (this.state === "over" || (this.state === "menu" && this.hub.current === "run" && $("case-open").hidden))) this.start();
        });

        // свайпы: срабатывают ещё до отпускания пальца — так отзывчивее. Ловим их и с ряда бустов внизу:
        // оттуда большой палец чаще всего и свайпает вверх — буст тогда не срабатывает (он — по тапу, см. boostTap)
        let start = null;
        const area = $("game");
        const swipeFrom = (el) => el === area || !!el.closest?.("#boost-bar");
        document.addEventListener("touchstart", (e) => {
            if (!swipeFrom(e.target)) return;
            const t = e.changedTouches[0];
            start = { x: t.clientX, y: t.clientY, done: false };
        }, { passive: true });
        document.addEventListener("touchmove", (e) => {
            if (!start || start.done) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - start.x, dy = t.clientY - start.y;
            if (Math.hypot(dx, dy) < 30) return;
            start.done = true;
            this.lastSwipe = performance.now();
            if (this.wind?.state === "gust" || this.wind?.state === "inhale") return; // в порыв пальцы тапают, полосы не меняем
            if (Math.abs(dx) > Math.abs(dy)) this.move(dx > 0 ? 1 : -1);
            else if (dy < 0) this.jump();
            else this.slide();
        }, { passive: true });
        document.addEventListener("touchend", () => { start = null; }, { passive: true });
        // порыв ветра: каждое касание в любом месте экрана (и каждым пальцем) — «держусь»
        const tap = (n = 1) => {
            const w = this.wind;
            // на вдохе тапы не считаются: раньше 5 тапов набирались ещё до порыва, и он кончался в первый же кадр — Ислам не дул
            if (this.state !== "playing" || !w || w.state !== "gust") return false;
            w.taps += n;
            tg.haptic("light");
            this.x += this.wind.side * 0.12; // откат против ветра — видно, что тап помогает
            const box = $("wind-q");
            box.classList.remove("tap"); void box.offsetWidth; box.classList.add("tap");
            return true;
        };
        // pointerdown — одно событие на палец (касание + «эмулированный» клик мыши не считаются дважды)
        document.addEventListener("pointerdown", (e) => { if (!e.target.closest("button")) tap(); });
        document.addEventListener("contextmenu", (e) => e.preventDefault());

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) {
                this.pause();
                cancelAnimationFrame(this.frameRequest);
                this.frameRequest = null;
            } else {
                this.wakeLoop();
                this.profile.retryCloud();
                this.profile.ready.then(() => this.resumePrizeSync());
            }
        });
        window.addEventListener("pageshow", event => {
            this.wakeLoop();
            if (event.persisted) this.profile.ready.then(() => this.resumePrizeSync());
        });

        // музыка меню — с первого касания: раньше браузер звук не даст
        const wake = () => {
            this.audio.unlock();
            if (this.audio.mode === "off") this.audio.music(this.state === "playing" ? "run" : this.state === "paused" ? "pause" : "menu");
        };
        for (const ev of ["pointerdown", "keydown", "touchstart"]) document.addEventListener(ev, wake, { once: true, capture: true });
        // и дальше — на каждое касание: музыка встала (вернулись в игру из Telegram) — запустить снова
        for (const ev of ["pointerdown", "touchend"]) document.addEventListener(ev, () => this.audio.kick(), { capture: true, passive: true });
    }

    // ---- интерфейс -----------------------------------------------------------------------

    setupUI() {
        $("btn-play").onclick = () => this.start();
        $("btn-again").onclick = () => this.start();
        $("btn-pause").onclick = () => this.pause();
        $("btn-resume").onclick = () => this.resume();
        $("btn-menu").onclick = $("btn-over-menu").onclick = () => this.toMenu();
        $("btn-appeal").onclick = () => this.appeal();
        $("btn-share").onclick = () => tg.share(
            `Я поднял ${this.usdt} золота и набрал ${this.score()} очков в «Покорителе Московской Биржи» 🐀💸 Сможешь больше?`,
            LINKS.bot
        );
        // иконки монет, летящих в счётчик (coinFx)
        this.flyPool = Array.from({ length: 8 }, () => {
            const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            el.setAttribute("class", "fly-coin");
            el.innerHTML = '<use href="#ico-usdt"/>';
            document.body.append(el);
            return el;
        });
        // звук выключили — так и остаётся при следующем запуске
        let soundOff = false;
        try { soundOff = localStorage.getItem("pmb_sound") === "off"; } catch {}
        if (soundOff) this.audio.setEnabled(false);
        const soundIcon = () => {
            $("btn-sound").classList.toggle("off", !this.audio.enabled);
            $("btn-sound").setAttribute("aria-pressed", String(this.audio.enabled));
        };
        soundIcon();
        $("btn-skill").onclick = () => { if (this.boostTap()) this.useSkill(); };
        $("btn-peel").onclick = () => { if (this.boostTap()) this.throwPeel(); };
        $("btn-bag").onclick = () => { if (this.boostTap()) this.cashBag(); };
        $("btn-quirk").onclick = () => { if (this.boostTap()) this.useQuirk(); };
        $("btn-sound").onclick = () => {
            this.audio.setEnabled(!this.audio.enabled);
            try { localStorage.setItem("pmb_sound", this.audio.enabled ? "on" : "off"); } catch {}
            soundIcon();
        };
        this.renderMenu();
    }

    renderMenu() {
        this.hub.render(); // и рекорд в шапке — там же, рядом с кошельком
    }

    show(screen) {
        for (const el of document.querySelectorAll(".screen")) el.hidden = el.id !== screen;
    }

    // Длинные числа в капсуле HUD не обрезаются: ячейка не вмещает число — кегль на ступень меньше (CSS .ticker.fit1–3).
    // Было: ячейки сжимались вместе с капсулой, и «1 085» очков или «× 531» карт обрезались на узком телефоне.
    // Числа за забег только растут — ступень только увеличиваем (сброс — resetRun); проверка — когда число поменялось
    fitTicker() {
        const t = (this.tickerEl ||= document.querySelector(".ticker"));
        // меряем саму строку с числом: ячейка с полями не переполняется, а число уже вылезает за строку — и «металл»
        // очков (заливка по тексту — только в пределах строки) срезал последнюю цифру: «1 08»
        const over = () => [...t.querySelectorAll(".tk b")].some((el) => el.scrollWidth > el.clientWidth + 1);
        while ((this.fitLevel || 0) < 3 && over()) {
            t.classList.remove(`fit${this.fitLevel}`);
            this.fitLevel = (this.fitLevel || 0) + 1;
            t.classList.add(`fit${this.fitLevel}`);
        }
    }

    // В забеге HUD обновляется не чаще 10 раз в секунду (см. step), а в DOM пишем, только когда значение поменялось:
    // на телефоне каждая запись в textContent — пересчёт вёрстки. Вместимость ячеек меряем, только когда число стало длиннее
    updateHud() {
        const c = (this.hudCache ||= {});
        let changed = false;
        const text = (id, value) => { if (c[id] !== value) { if (String(c[id]).length !== String(value).length) changed = true; $(id).textContent = c[id] = value; } };
        text("hud-usdt", fmt(this.usdt));
        text("hud-cards", fmt(this.profile.cards));
        this.hudScore = Math.max(this.hudScore || 0, this.score()); // счёт на экране только растёт
        text("hud-score", fmt(this.hudScore));
        if (changed) this.fitTicker();
        const hurt = this.stumble > 0 && this.state === "playing";
        if (this.hudHurt !== hurt) document.body.classList.toggle("hurt", (this.hudHurt = hurt));
        // действующие добавки: плашка цвета добавки и полоска, сколько осталось (полное время — с момента, когда
        // таймер последний раз вырос: новая баночка или монета продлевает)
        const hex = (n) => `#${n.toString(16).padStart(6, "0")}`;
        this.renderFx([
            { id: "chase", name: this.chaserCfg().hud, left: this.stumble, color: "#e3343a", danger: true },
            { id: "fly", name: POWERUPS.testo.hud, left: this.flight ? this.fx.fly : 0, color: hex(POWERUPS.testo.color) },
            { id: "x2", name: "×2", left: this.boostLeft, color: "#e9c25a" },
            { id: "magnet", name: POWERUPS.choline.hud, left: this.fx.magnet, color: hex(POWERUPS.choline.color) },
            { id: "ezhovik", name: POWERUPS.ezhovik.hud, left: this.fx.ezhovik || 0, color: hex(POWERUPS.ezhovik.color) },
            { id: "honey", name: "Рывок", left: this.fx.honey, color: "#f0a33a" },
            { id: "shield", name: "Щит", left: this.fx.shield, color: "#ffffff" },
            { id: "focus", name: "Фокус", left: this.fx.focus, color: "#8fd3ff" },
            { id: "windproof", name: "Устойчивость", left: this.fx.windproof, color: "#a8e0c8" },
            { id: "forgive", name: "Спокойствие", left: this.fx.forgive, color: "#c9b6ff" },
            { id: "turbo", name: HERO_SKILLS[this.heroId]?.name || "Турбо", left: this.fx.turbo, color: "#35e39b" },
            { id: "ram", name: "Таран", left: this.ram > 0 ? (this.ram > this.ramBoost ? Infinity : this.fx.ram) : 0, color: "#ffffff" },
        ]);
    }

    renderFx(list) {
        const box = $("hud-fx");
        const els = (this.fxEls ||= {}), total = (this.fxTotal ||= {}), prev = (this.fxPrev ||= {});
        for (const f of list) {
            let el = els[f.id];
            const on = f.left > 0;
            if (!on) {
                if (el && !el.hidden) el.hidden = true;
                prev[f.id] = 0;
                continue;
            }
            if (!el) {
                el = els[f.id] = document.createElement("div");
                el.className = `fx${f.danger ? " fx-danger" : ""}`;
                el.style.setProperty("--c", f.color);
                el.innerHTML = `<span class="fx-name">${f.name}</span><b></b><i></i>`;
                box.append(el);
            }
            if (el.hidden) el.hidden = false;
            if (el.dataset.n !== f.name) { el.dataset.n = f.name; el.querySelector(".fx-name").textContent = f.name; } // погоня: Мизулина или Малахов
            if (f.left > (prev[f.id] || 0) + 0.01) total[f.id] = f.left; // таймер вырос — новое полное время
            prev[f.id] = f.left;
            const timed = Number.isFinite(f.left);
            const secs = timed ? String(Math.ceil(f.left)) : "";
            if (el.dataset.s !== secs) el.querySelector("b").textContent = el.dataset.s = secs;
            const k = timed ? Math.max(0, Math.min(1, f.left / (total[f.id] || f.left))) : 1;
            const kk = k.toFixed(2);
            if (el.dataset.k !== kk) { el.dataset.k = kk; el.querySelector("i").style.transform = `scaleX(${kk})`; }
        }
    }

    // ---- кадр ----------------------------------------------------------------------------

    wakeLoop() {
        if (!this.tick || this.frameRequest != null || document.hidden) return;
        // Пауза не входит в игровое время и замер FPS.
        this.clock.getDelta();
        this.pacer.reset();
        this.frameMeter.reset();
        this.dtS = 0;
        this.stillDrawn = false;
        this.frameRequest = requestAnimationFrame(this.tick);
    }

    loop(now = performance.now()) {
        // В фоне не прогреваем модели и не обновляем сцену. После возврата нет накопленного dt.
        if (document.hidden || this.contextLost || this.sceneCovered()) {
            this.clock.getDelta();
            this.pacer.reset();
            this.frameMeter.reset();
            return;
        }
        const still = this.state === "paused" || this.state === "quiz" || this.state === "deal" || this.menuModal()
            || (this.state === "over" && !this.arrest && this.t - (this.overAt || 0) > 3);
        if (still && this.stillDrawn) return;
        // Пауза и закрытая сцена обходятся без бесконечных пустых RAF.
        // Отложенную компиляцию моделей оставляем для живой сцены.
        if (!still) this.frameRequest = requestAnimationFrame(this.tick);
        // Бой сам загружает модели и компилирует шейдеры под сплошной заставкой.
        // Первый подготовленный кадр нужен сразу, до начала её затухания.
        if (this.state === "fight" && this.fight?.phase === "load") {
            this.clock.getDelta();
            return;
        }
        // Компиляцию шейдеров и прогрев текстур делаем только вне активного забега, чтобы не фризить игрока на 100–600 мс
        if (!still && this.state !== "playing" && this.world.warmQueue.length && now - (this.lastWarm || 0) > 400) this.warmUp();
        if (!still && !this.pacer.ready(now, this.frameBudget())) return;
        // шаг времени сглажен: таймер телефона «гуляет» на ±2–4 мс, и без сглаживания дорога едет рывками.
        // Настоящий провал кадра (шаг заметно длиннее обычного) не сглаживаем — иначе мир «отстанет»
        const raw = Math.min(this.clock.getDelta(), 0.05);
        this.dtS = this.dtS && Math.abs(raw - this.dtS) < this.dtS * 0.35 ? this.dtS * 0.8 + raw * 0.2 : raw;
        const dt = this.dtS;
        this.t += dt;
        // «кино»: зерно живёт (время), края смазываются на скорости забега (CINE.speedFrom…speedTo)
        const ou = this.output.uniforms, cine = this.tier.cine || 0;
        ou.time.value = this.fxaa.uniforms.time.value = this.t % 60;
        this.driftSky();
        ou.speed.value = this.state === "playing" && cine && this.tier.fx !== false ? Math.min(1, Math.max(0, (this.speed - CINE.speedFrom) / (CINE.speedTo - CINE.speedFrom))) * CINE.speed * cine : 0;
        // меню: фон мягко размыт (CINE.menu), в фокусе — герой (грудь и голова на экране); к забегу плавно становится резким
        const softTo = this.state === "menu" && cine && this.tier.fx !== false ? CINE.menu : 0;
        ou.soft.value += (softTo - ou.soft.value) * Math.min(1, dt * 4);
        if (ou.soft.value > 0.002) {
            const p = (this.focusV ||= new THREE.Vector3()).copy(this.rat.position);
            p.y += 1.1;
            p.project(this.camera);
            ou.focus.value.set((p.x + 1) / 2, (p.y + 1) / 2);
            ou.aspect.value = window.innerWidth / Math.max(1, window.innerHeight);
        } else ou.soft.value = softTo ? ou.soft.value : 0;
        this.frameStart = now; // для диагностики: время JS-кадра до отрисовки
        // пауза, окно поверх меню и итог забега (после падения) — картинка стоит: рисуем один кадр и дальше не перерисовываем
        // (раньше рисовали те же кадры 12 раз в секунду — расход батареи и нагрев впустую)
        if (this.state === "menu" && this.world.windLines?.visible) this.world.blowWind(null); // вышли из забега посреди порыва: штрихи ветра застывали над меню
        this.stillDrawn = still;

        // тепловой ограничитель: телефон долго держит 60 кадров — греется и сам начинает тормозить. После HEAT_AFTER с
        // игры подряд рисуем в меньшем разрешении (почти незаметно на маленьком экране), сброс — после 2 мин в меню
        if (this.tier.heat && !this.qualityLocked()) {
            if (this.state === "playing" || this.state === "fight") this.hot = (this.hot || 0) + dt;
            else if (this.state === "menu") this.hot = Math.max(0, (this.hot || 0) - dt * (HEAT_AFTER / 120));
            // Мобильный запас быстро уходит в Telegram: после 45 с понижаем площадь кадра, после 90 с — ещё раз.
            // Это снижает нагрев до того, как iOS сам урежет частоту и вызовет рывки.
            const want = this.mobile && this.hot > HEAT_AFTER * 2 ? 0.68
                : this.mobile && this.hot > HEAT_AFTER ? 0.8
                    : this.hot > HEAT_AFTER ? 0.85 : 1;
            if ((this.heatScale || 1) !== want && (want < 1 || this.state === "menu")) { this.heatScale = want; this.onResize(); }
        }

        if (this.state === "fight") { // бой на той же улице: дождь и NPC живут, улица стоит; камерой правит бой
            this.world.update(dt, 0, this.t, true);
            this.fight?.update(dt);
            this.updateFlies();
            this.render();
            if (this.fight?.phase === "fight") this.measureFps(); // тормозит бой — меньше пикселей (загрузку и заставки не меряем)
            return;
        }
        // мир-шар только в забеге; в заставках и меню плавно выпрямляется
        if (this.recordScreen) return this.recordScreen.update(dt); // экран рекорда: улица стоит и не рисуется
        curveSide.value = Math.sin((this.distance || 0) / CURVE.sideLen) * CURVE.side * (curveUniform.value / CURVE.strength);
        // набирается за время отсчёта, линейно и со сглаживанием: без скачка на старте
        const curveOn = (this.state === "countdown" || this.state === "playing" || this.state === "paused" || this.state === "over") && !this.arrest?.scene;
        this.curveMix = Math.min(1, Math.max(0, (this.curveMix || 0) + (curveOn ? dt : -dt) / CURVE.fade));
        curveUniform.value = CURVE.strength * this.curveMix * this.curveMix * (3 - 2 * this.curveMix);
        // скруглённый мир: дальше runFar даже верхушки домов уже за горизонтом, рисовать их незачем (без скругления, в меню — вся улица)
        const far = Math.round(Math.min(this.baseFar, this.baseFar + ((this.tier.runFar || this.baseFar) - this.baseFar) * this.curveMix));
        if (far !== this.camera.far) {
            this.camera.far = far;
            this.scene.fog.far = Math.min(this.baseFog, far - 4);
            this.camera.updateProjectionMatrix();
        }
        if (this.state === "playing") {
            this.step(dt);
            if (this.state === "storyroute") return;
        }
        else if (this.state === "bossintro" && this.runout) this.runoutStep(dt);
        else if (this.state === "over" && this.arrest) this.arrestStep(dt);
        else if (this.state === "menu") this.world.update(dt, 0, this.t); // в меню улица стоит: герой танцует на месте
        // забег встал посреди броска (проигрыш, заставка босса): кожура не висит в воздухе, Никита не остаётся развёрнутым назад
        if ((this.peelFly || this.peelTurn) && (this.state === "over" || this.state === "bossintro" || this.state === "fight")) this.stopPeel();
        if (this.state === "playing" || (this.state === "menu" && this.frameBudget() < 50)) this.measureFps();

        const pose = this.state === "over" ? (this.cause === "caught" || this.cause === "cop" ? "fall" : "dead")
            : this.flight ? "fly"
            : this.diving > 0 ? "run" // на баке клипы подката и прыжка не играют: кувырок крутил его прямо на крышке
            : this.state === "menu" ? "idle" // спокойная стойка: быстрый танец при 30 кадрах в меню выглядел рвано
            : this.slideLeft > 0 ? "slide"
            : this.jumping ? "jump"
            : this.trip > 0 && this.state === "playing" ? "stumble"
            : this.wind?.state === "inhale" || this.wind?.state === "gust" ? "idle" // ждёт порыв и упирается, а не бежит на месте
            : this.state === "deal" ? "cheer" // победил босса — стоп-кадр с вопросом сделки
            : this.state === "countdown" || this.state === "paused" || this.state === "storyintro" || (this.state === "bossintro" && !this.runout) ? "idle" : "run";
        if (this.state === "menu") this.phase += dt * 6;
        if (this.trip > 0) this.trip -= dt;
        this.phoneScene?.restorePose();
        if (!this.arrest?.scene) animateRat(this.rat, pose, this.t, this.phase, dt, this.speed);
        if (this.diving > 0) this.rideBin();
        this.throwPose();
        this.updateStars(dt);
        this.updateFlies();
        this.moon.position.set(this.x - 4, 12, -14);
        this.moon.target.position.set(this.x, 0, -3);

        // В меню камера спереди — герой лицом к игроку во всех локациях (и в зимней: со спины его закрывало меню)
        const cam = this.camera;
        const portrait = cam.aspect < 0.8;
        const behind = this.state === "menu" ? 0 : 1;
        const arr = this.state === "over" && this.arrest;
        this.camMix += (behind - this.camMix) * Math.min(1, dt * 2.5);
        const k = this.camMix * this.camMix * (3 - 2 * this.camMix);
        // в прыжке камера чуть поднимается, в полёте — на полвысоты: видно, что герой высоко над дорогой
        // в прыжке камера почти не поднимается — не «улетает» вместе с героем; на крышу фуры поднимается вся
        const floor = this.state === "menu" ? 0 : this.floor || 0, lift = floor + (this.y - floor) * (this.flight ? 0.6 : 0.15);
        this.camY = (this.camY || 0) + (lift - (this.camY || 0)) * Math.min(1, dt * 5);
        const v = (this.camVec ||= { back: new THREE.Vector3(), front: new THREE.Vector3(), target: new THREE.Vector3(), menu: new THREE.Vector3() });
        this.camX = (this.camX || 0) + (this.x - (this.camX || 0)) * Math.min(1, dt * 9); // камера плывёт за героем и не дёргается вместе с ним
        const back = v.back.set(this.camX * 0.6, (portrait ? 3.3 : 2.5) + this.camY, portrait ? 5.0 : 4.4);
        // на узком экране герой слева, Никита с баком справа: кадр не перекрывается ни логотипом, ни кнопками
        const front = v.front.set(portrait ? 0.3 : 0.7, portrait ? 0.8 : 1.5, portrait ? -4.6 : -3.0);
        const target = v.target.set(this.camX * 0.4, 0.9 + this.camY * (this.flight ? 1.25 : 0.85), -8)
            .lerp(v.menu.set(portrait ? -0.28 : 0, portrait ? 0.3 : 1.0, 0), 1 - k);
        // по дуге сбоку, чтобы камера не проходила сквозь крыса
        cam.position.lerpVectors(front, back, k);
        if (this.camFocus > 0.01 && this.wind) { // Ислам дует: камера поворачивается к нему и сдвигается в его сторону
            const n = this.wind.npc.position;
            // смотрим между Исламом и героем, а сама камера отходит в сторону сноса — в кадре оба
            // на вдохе — почти на Ислама и с приближением, в порыв — между ним и героем
            const inh = this.wind.state === "inhale" ? 1 : 0;
            this.camInhale = (this.camInhale || 0) + (inh - (this.camInhale || 0)) * Math.min(1, dt * 3);
            target.lerp((v.focus ||= new THREE.Vector3()).set((n.x + this.x) / 2, 1.2, n.z * 0.8), 0.75 * this.camFocus)
                .lerp(v.focus.set(n.x, 1.25, n.z), 0.8 * this.camInhale);
            cam.position.x += -this.wind.side * 1.3 * this.camFocus;
            cam.position.z += 0.6 * this.camFocus;
        }
        cam.position.x += Math.sin(k * Math.PI) * 4;
        // рывки камеры: присед возвращается пружиной, тряска и угол обзора гаснут
        const kick = this.camKick, calm = this.calm ? 0.3 : 1;
        kick.dip += (0 - kick.dip) * Math.min(1, dt * 7);
        cam.position.y += kick.dip * calm;
        if (kick.shake > 0) {
            kick.shake = Math.max(0, kick.shake - dt);
            const a = Math.min(1, kick.shake / 0.35) * 0.14 * calm;
            cam.position.x += (Math.random() - 0.5) * 2 * a;
            cam.position.y += (Math.random() - 0.5) * 2 * a;
        }
        const fovNow = portrait ? MENU_FOV + (this.baseFov - MENU_FOV) * k : this.baseFov; // в меню объектив уже: герой крупнее, улица не растянута
        if (kick.fov > 0.01 || cam.fov !== fovNow) {
            kick.fov += (0 - kick.fov) * Math.min(1, dt * 6);
            if (kick.fov <= 0.01) kick.fov = 0;
            cam.fov = fovNow + kick.fov * calm;
            cam.updateProjectionMatrix();
        }
        if (this.camFocus > 0.01 && this.wind) { // приближение на Ислама
            cam.fov -= (8 + 12 * (this.camInhale || 0)) * this.camFocus;
            cam.updateProjectionMatrix();
            this.zoomed = true;
        } else if (this.zoomed) { this.zoomed = false; cam.fov = this.baseFov; cam.updateProjectionMatrix(); }
        if (arr && this.arrest.scene) this.arrest.scene.aim(cam, target);
        else if (arr) { // задержание: камера медленно облетает героя и Мизулину сбоку, низко
            // плавно: въезд за 0.8 с, облёт ~2.5 с с замедлением и остановка (дальше кадров мало — камера уже стоит)
            const a = this.arrest, sm = (x) => x * x * (3 - 2 * x);
            const k = sm(Math.min(1, a.t / 0.8)), ang = 0.5 + 0.8 * sm(Math.min(1, a.t / 2.6));
            cam.position.lerp((v.focus2 ||= new THREE.Vector3()).set(this.x - Math.sin(ang) * 3.4 * a.side, 1.4, 0.4 + Math.cos(ang) * 3.4), k);
            target.lerp((v.focus3 ||= new THREE.Vector3()).set(this.x + a.side * 0.35, 0.5, -0.35), k);
        }
        cam.lookAt(target);
        this.phoneScene?.update(dt);
        this.chapterScene?.update(dt);
        this.introStage?.stage.update(dt); // полицейский продолжает жестикулировать, пока герой бежит мимо
        this.rim.position.set(this.x, 1.6 + this.y, behind ? 1.6 : -1.6);
        this.rim.intensity = behind ? 1.0 : 0.35; // спереди мягче, чтобы морду не пересвечивало

        this.render();
    }

    // Кадр. Лёгкая графика (direct) — сразу на экран, без буфера постобработки и двух полноэкранных проходов
    // (тонмаппинг и FXAA): на телефонах это главный расход — видеокарта упирается в число закрашиваемых пикселей.
    // Тонмаппинг тогда делает сам Three.js (ACES), виньетка — слой #vig поверх холста
    render() {
        this.world?.coinBatch?.sync(this.tier.far);
        if (this.direct) this.renderer.render(this.scene, this.camera);
        else {
            // сцена рисуется в readBuffer, а проходов с обменом буферов бывает нечётно — она ложилась бы то в первый
            // буфер, то во второй. Держим её всегда в renderTarget1: сглаживание MSAA нужно только ему
            if (this.composer.readBuffer !== this.composer.renderTarget1) this.composer.swapBuffers();
            this.composer.render();
        }
    }

    // Яркость кадра под локацию. С постобработкой экспозиция идёт прямо в ACES (×1,45), без неё — через тонмаппинг
    // Three.js (≈×0,92): ночью разница не видна, а солнечный Нячанг на хорошей графике пересвечивало и заливало жёлтым
    // свечением. Днём (VIETNAM.post) свечение слабее и экспозиция постобработки ниже; прямая отрисовка не меняется
    applyLook() {
        const vn = this.location === "vietnam" && VIETNAM.post;
        if (this.bloom) this.bloom.strength = this.tier?.bloom ? (vn ? vn.bloom : this.tier.bloomStrength ?? 0.8) : 0;
        if (!this.output) return;
        this.output.uniforms.exposure.value = (this.look2 ? LOOK2.exposure : SKY.exposure) * (vn ? vn.exposure : 1);
        this.output.uniforms.grade.value = (this.tier?.cine || 0) * CINE.grade * (vn ? vn.grade : 1); // днём тёплый тон слабее
    }

    setDirect(on) {
        this.direct = on;
        const R = this.renderer;
        R.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
        R.toneMappingExposure = (this.look2 ? LOOK2.exposure : SKY.exposure) * 0.78; // без постобработки (телефон): светлее, чтобы вечер не темнел
        document.body.classList.toggle("direct", on);
        this.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    }

    // Графика: отражения на асфальте, тени и свечение — самое дорогое (QUALITY_TIERS в config.js)
    setQuality(level) {
        const prevShadows = this.tier.shadows;
        this.quality = level;
        // на телефоне у уровня свои облегчения (phone), а при нехватке кадров — снятые эффекты (perfStep, measureFps):
        // 1 — меньше карта теней, 2 — без теней, 3 — без свечения и цветокоррекции.
        const base = QUALITY_TIERS[level], s = this.perfStep || 0;
        this.tier = { ...base, ...(this.mobile && base.phone), ...(s >= 1 && { reflections: false }), ...(s >= 2 && { shadows: false }), ...(s >= 3 && { bloom: 0, cine: 0 }) };
        if (!this.tier.heat) this.heatScale = 1;
        setModelAnisotropy(Math.min(this.tier.aniso || 1, this.renderer.capabilities.getMaxAnisotropy()));
        sharpen(this.scene);
        for (const [id, model] of Object.entries(this.heroes || {})) {
            sharpen(model.scene);
            upgradeTextures(model.scene, CHARACTERS.find(c => c.id === id)?.hd, this.tier.hd);
        }
        const shadowSize = Math.max(512, (this.tier.shadowSize || 1024) / (s >= 1 ? 2 : 1));
        if (this.moon.shadow.mapSize.x !== shadowSize) { this.moon.shadow.mapSize.set(shadowSize, shadowSize); this.moon.shadow.map?.dispose(); this.moon.shadow.map = null; }
        if (this.tier.reflections && this.location === "street") { // зеркало луж — только в мокром ночном районе (зима под снегом, Дубай сухой)
            // отражение в лужах размыто шейдером — полное разрешение не нужно: 0,45 экрана, не больше 512 (мягче и быстрее)
            const w = Math.min(512, Math.round(window.innerWidth * this.renderer.getPixelRatio() * 0.45));
            this.world.enableReflections(w, Math.round(w * window.innerHeight / window.innerWidth));
        } else {
            this.world.disableReflections();
        }
        this.renderer.shadowMap.enabled = this.tier.shadows;
        this.moon.castShadow = this.tier.shadows;
        const shadowType = this.tier.shadowPcf ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap, typeChanged = this.renderer.shadowMap.type !== shadowType;
        this.renderer.shadowMap.type = shadowType;
        // телефон: тень только в маленькой зоне вокруг героя, дальние объекты в карту теней не рисуем
        const [bx, bz] = this.tier.shadowBox || [6, 10], sc = this.moon.shadow.camera;
        if (sc.right !== bx || sc.top !== bz) { Object.assign(sc, { left: -bx, right: bx, top: bz, bottom: -bz }); sc.updateProjectionMatrix(); }
        if (prevShadows !== this.tier.shadows || typeChanged) { // шейдеры с тенями и без — разные, пересобрать
            this.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
        }
        this.applyLook(); // сила свечения и экспозиция — под уровень графики и локацию
        // сглаживание: msaa — выборки в буфере сцены (WebGL2, сильные устройства), fxaa — дешёвый проход в конце.
        // 02.11: второй буфер постобработки — без MSAA: сцена в него не рисуется (render), а видеопамяти он ел ×4
        const samples = this.tier.aa === "msaa" && this.renderer.capabilities.isWebGL2
            ? Math.min(this.tier.samples || 4, this.renderer.capabilities.maxSamples) : 0;
        for (const [rt, n] of [[this.composer.renderTarget1, samples], [this.composer.renderTarget2, 0]]) if (rt.samples !== n) { rt.samples = n; rt.dispose(); }
        this.fxaa.enabled = this.tier.aa === "fxaa" || (this.tier.aa === "msaa" && !samples);
        // «кино»: на слабой графике выключено (лишние выборки текстуры), зерно — в последнем проходе (FXAA, если он есть)
        const k = this.tier.cine || 0, u = this.output.uniforms;
        const fx = this.tier.fx === false ? 0 : k; // телефон: без зерна и хроматики — на маленьком экране это шум и мыло
        u.grade.value = k * CINE.grade * (this.location === "vietnam" ? VIETNAM.post?.grade ?? 1 : 1); u.ca.value = CINE.ca * fx;
        u.grain.value = this.fxaa.enabled ? 0 : CINE.grain * fx; this.fxaa.uniforms.grain.value = this.fxaa.enabled ? CINE.grain * fx : 0;
        const env = this.tier.noEnv ? null : this.envCurrent;
        if (this.scene.environment !== env) { this.scene.environment = env; this.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); }
        this.world.setTier(this.tier); // дождь и лишние живые NPC — по новому уровню
        const direct = !!this.tier.direct && !this.look2;
        if (direct !== !!this.direct) this.setDirect(direct);
        // дальше — туман: не рисуем то, чего всё равно не видно
        this.camera.far = this.baseFar = this.tier.far;
        this.scene.fog.far = this.baseFog = this.tier.far - 12;
        this.camera.updateProjectionMatrix();
        this.applyLocationLook();
        this.onResize();
    }

    // настройка: music | sfx | vibro (вкл/выкл) или quality (auto | high | medium | low)
    setSetting(key, value) {
        this.settings[key] = value;
        if (key === "location") this.settings.districtChapter = this.story?.chapter || 0;
        try { localStorage.setItem("pmb_settings", JSON.stringify(this.settings)); } catch {}
        this.applySettings();
        if (key === "perf") this.perf.toggle(!!value);
        if (key === "frameRate" || key === "quality") {
            this.performanceFpsCap = 0;
            this.slowFpsWindows = 0;
            this.frameMeter.reset();
        }
        if (key === "location") {
            const url = new URL(location.href);
            url.searchParams.delete("location");
            history.replaceState(null, "", url);
            this.setLocation(this.heroLocation(this.heroId));
            this.hub?.updatePlay();
        }
        if (key === "quality") {
            this.resScale = 1;
            this.heatScale = 1;
            this.hot = 0;
            this.perfStep = 0;
            const level = value === "auto" ? this.autoQuality : value;
            this.setQuality(level); // повторный выбор тоже восстанавливает снятые адаптацией эффекты
        }
    }

    get questions() { return !this.journalRun && !this.storyDone; }
    get storyDone() {
        const d = this.profile?.data;
        return !!(d?.exam || (d?.introSeen && !d.storyBoss && !d.storyRouteDraft && !d.story));
    }

    applySettings() {
        const s = this.settings;
        this.audio.setMusic(s.music !== false);
        this.audio.setSfx(s.sfx !== false);
        tg.vibro = s.vibro !== false;
    }

    // Шейдеры и текстуры новых моделей собираем сразу после загрузки (обычно ещё в меню), а не в момент,
    // когда объект впервые показался в забеге, — иначе там рывок на десятки и сотни миллисекунд.
    warmUp() {
        this.lastWarm = performance.now();
        const g = new THREE.Group();
        const items = this.world.warmQueue.splice(0);
        for (const o of items) g.add(o);
        g.position.set(0, 0, -12);
        this.scene.add(g);
        this.renderer.compile(this.scene, this.camera);
        this.initTextures(g);
        this.scene.remove(g);
        // Освобождаем временные клоны SkinnedMesh/skeleton.boneTexture после прогрева (общие геометрии/текстуры не трогаем)
        for (const o of items) {
            o.traverse((n) => { if (n.isSkinnedMesh && n.skeleton) n.skeleton.dispose(); });
        }
        this.world.winter?.bakeHouses(this.renderer);
    }

    // текстуры моделей — в видеопамять сейчас, а не в кадре, где модель впервые появится
    initTextures(root) {
        root.traverse((o) => {
            for (const m of [].concat(o.material || [])) {
                for (const key of ["map", "normalMap", "roughnessMap", "emissiveMap", "metalnessMap"]) if (m[key]?.image) this.renderer.initTexture(m[key]);
            }
        });
    }

    // Тяжёлое перед роликом — под затемнением: смена района, скачать и разобрать модели, шейдеры и текстуры.
    // Раньше это шло в первые секунды ролика, и на телефоне он дёргался. Медленная сеть — ждём не больше 6 с
    async underFade(prepare) {
        const fade = $("fade");
        fade.classList.add("on");
        await wait(550); // затемнение доехало
        await Promise.race([prepare(), wait(6000)]);
        if (this.world.warmQueue.length) this.warmUp(); // модели района, догрузившиеся за это время
        this.renderer.compile(this.scene, this.camera);
        fade.classList.remove("on");
    }

    // Меряем кадры (в забеге, бою и меню): стабильно не успеваем — сначала меньше пикселей, потом графика на ступень ниже.
    // Графика выбрана вручную (настройка или QUALITY в конфиге) — уровень не трогаем, но разрешение снижаем всё равно:
    // иначе на «Высокой» телефон так и остаётся на 15 кадрах
    measureFps() {
        if (this.measuredState !== this.state) {
            this.measuredState = this.state;
            this.slowFpsWindows = 0;
            this.frameMeter.reset();
        }
        if (this.state === "playing" && this.runTime < 1.5) { this.frameMeter.reset(); return; }
        const fps = this.frameMeter.sample(performance.now());
        if (fps === null) return;
        const target = Math.min(60, 1000 / this.frameBudget());
        const threshold = this.frameBudget() < 1000 / 60 ? 85 : target * .85;
        if (fps >= threshold) { this.slowFpsWindows = 0; return; }
        // Одиночная загрузка модели или короткая заминка не меняет графику.
        if ((this.slowFpsWindows = (this.slowFpsWindows || 0) + 1) < (fps < 30 ? 2 : 3)) return; // сильная просадка — реагируем быстрее
        this.slowFpsWindows = 0;
        // Повышенная частота требует запаса. При нехватке сначала возвращаем 60,
        // сохраняя разрешение; настройка «До 120» может быть выбрана повторно.
        // 30.10: раньше при fps < 55 тут же снижались разрешение и эффекты — «120» на телефоне превращало картинку в мыло.
        // Теперь только возврат к 60 и новый замер: качество трогаем, лишь если не тянет и 60
        if (this.frameBudget() < 1000 / 60 && fps < 85) {
            this.performanceFpsCap = 60;
            this.frameMeter.reset();
            return;
        }
        // 01.11: телефон больше не падает сразу на 30 кадров при fps < 50 — игра ощущалась как в 20 FPS. Сначала меньше
        // пикселей и эффектов (ниже), 30 — только крайняя мера, когда и на нижней графике меньше 30
        // графику выбрал сам игрок — её не трогаем: ни разрешение, ни эффекты, ни уровень. Меняться может только частота кадров
        if (this.qualityLocked()) {
            if (this.mobile && fps < 30) this.lowFpsCap(); // других рычагов нет: хотя бы ровные 30
            if (!this.qualityHinted) { this.qualityHinted = true; this.hub.toast("Телефон не тянет эту графику — в настройках поставь «Авто»"); }
            return;
        }
        // После снятия дорогих эффектов разрешаем ещё одну ступень разрешения и low:
        // средняя графика не должна навсегда оставаться на 24–30 FPS при цели 60.
        const resMin = this.mobile ? 0.7 : RES_MIN;
        const floor = this.resScale <= resMin + 0.01;
        // Сначала разрешение до 0,85, затем дорогие эффекты, затем оставшийся запас разрешения.
        const effects = this.quality !== "low" && (this.perfStep || 0) < 3;
        if (this.resScale <= 0.86 && effects && this.state !== "fight") {
            this.perfStep = (this.perfStep || 0) + 1;
            this.setQuality(this.quality);
        } else if (!floor) {
            this.resScale = Math.max(this.resScale > 0.86 && effects ? 0.85 : resMin, Math.round((this.resScale - (fps < 30 ? 0.2 : 0.1)) * 100) / 100);
            this.onResize();
        } else if (this.quality !== "low") {
            if (this.state === "fight") { if (this.mobile && fps < 30) this.lowFpsCap(); return; } // не пересобираем шейдеры посреди раунда
            this.resScale = 0.85;
            this.perfStep = 0;
            this.setQuality(this.quality === "high" ? "medium" : "low");
        } else if (this.mobile && fps < 30) this.lowFpsCap(); // нижний уровень и минимум пикселей, а кадров всё равно меньше 30
    }

    // крайняя мера на телефоне: ровные 30 лучше рваных 20–28
    lowFpsCap() {
        if ((this.performanceFpsCap || 60) <= 30) return;
        this.performanceFpsCap = 30;
        this.frameMeter.reset();
    }

    qualityLocked() {
        return QUALITY !== "auto" || (!!this.settings.quality && this.settings.quality !== "auto");
    }

    // Выбранная частота не зависит от качества; реальный предел задают экран и браузер.
    // 60 FPS по умолчанию оставляют запас CPU; 30 и до 120 — явный выбор игрока.
    frameRate() {
        return [30, 60, 120].includes(this.settings.frameRate) ? this.settings.frameRate : 60;
    }

    // До 120 FPS в активной игре; меню и неподвижные экраны берегут батарею.
    activeFrameRate() {
        const requested = this.frameRate();
        return Math.min(requested, this.performanceFpsCap || requested);
    }

    frameBudget() {
        const active = this.activeFrameRate();
        if (this.state === "fight" || this.state === "playing" || this.state === "countdown" || this.state === "bossintro" || (this.state === "storyintro" && (this.phoneScene || this.chapterScene))) return 1000 / active;
        if (this.state === "over" && this.t - this.overAt < 0.7) return 1000 / active;
        if (this.state === "over" && this.arrest && this.arrest.t < (this.arrest.scene ? CATCH_END + 1 : 2.8)) return 1000 / active;
        if (this.state === "menu" && this.hub?.current === "run") return 1000 / Math.min(active, this.tier.fps[1]);
        return 1000 / 12;
    }

    // сцену целиком закрывает фон разделов, интро или полноэкранная анкета
    sceneCovered() {
        if (this.state === "storyroute" || this.hub?.guide?.active || this.hub?.introOpen) return true;
        const pmbAnketa = document.getElementById("pmb-anketa");
        if (pmbAnketa && !pmbAnketa.hidden) return true;
        if (this.state === "bossintro" && !$("boss-splash").hidden) return true;
        return this.state === "menu" && ((this.hub?.current && this.hub.current !== "run") || !$("case-open").hidden);
    }

    // поверх меню открыто окно (анкета, выбор режима, ежедневная награда — проверяем динамически, чтобы видеть и #pmb-anketa)
    menuModal() {
        return this.state === "menu" && Boolean(document.querySelector(".modal:not([hidden])"));
    }

    // Выбор персонажа: модель грузится один раз, клипы прыжка и подката подгоняются под их длительность
    // Стартовая загрузка: экран #boot (виден сразу из HTML) держим, пока не загружен герой и не затихли
    // загрузки моделей/текстур (DefaultLoadingManager), потом собираем шейдеры под ним — меню открывается без подлагиваний.
    // Страховка — не дольше 15 с (плохая сеть): дальше догрузится в фоне.
    bootWatch() {
        const M = THREE.DefaultLoadingManager, t0 = performance.now();
        let done = 0, total = 0, quietSince = performance.now(), shown = 0.04;
        const prev = M.onProgress;
        M.onProgress = (url, l, t) => { done = l; total = t; if (l < t) quietSince = 0; else quietSince = performance.now(); prev?.(url, l, t); };
        M.onStart = () => { quietSince = 0; };
        const pctEl = $("boot-pct"), segs = [...$("boot-seg").children], sub = $("boot-sub"), tipEl = $("boot-tip");
        let seen = 0, tipI = Math.floor(Math.random() * BOOT_TIPS.length), tipAt = 0;
        // проценты бегут к цели плавно (а не скачками по файлам); подсказка меняется раз в 3,5 с
        const draw = (v) => {
            seen = v >= 1 ? 100 : Math.max(seen, Math.min(seen + 6, seen + (v * 100 - seen) * 0.45));
            const n = Math.floor(seen);
            pctEl.firstChild.nodeValue = n;
            segs.forEach((g, i) => g.classList.toggle("on", n >= (i + 1) * 10));
        };
        const tip = (now) => {
            if (now - tipAt < 3500) return;
            const first = !tipAt;
            tipAt = now;
            tipEl.style.opacity = 0;
            setTimeout(() => { tipEl.innerHTML = BOOT_TIPS[tipI++ % BOOT_TIPS.length]; tipEl.style.opacity = 1; }, first ? 0 : 300);
        };
        const tick = () => {
            const now = performance.now(), boot = $("boot");
            if (!boot || boot.classList.contains("out")) return;
            const hero = !this.heroLoading && !!this.heroes?.[this.heroId];
            const quiet = quietSince && now - quietSince > 600;
            const pct = Math.min(0.96, 0.08 + (hero ? 0.42 : 0) + 0.5 * (total ? done / total : 0));
            shown = Math.max(shown, pct);
            draw(shown);
            tip(now);
            sub.textContent = !hero ? "Загружаем героя…" : !quiet ? "Загружаем улицу…" : "Готовим графику…";
            if ((hero && quiet && now - t0 > 900) || now - t0 > 15000) {
                draw(1);
                // шейдеры всей сцены — сейчас, под экраном загрузки, а не первым кадром меню
                setTimeout(async () => {
                    try { this.renderer.compile(this.scene, this.camera); } catch {}
                    const isLocalDev = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
                    const forceChase = isLocalDev && /[?&]chase=1/.test(location.search);
                    const forceScanner = isLocalDev && /[?&]scanner=1/.test(location.search);
                    const previewBoss = isLocalDev ? new URLSearchParams(location.search).get("freeboss") : null;
                    if (previewBoss) {
                        boot.classList.add("out");
                        setTimeout(() => boot.remove(), 350);
                        setTimeout(() => this.previewFreeBoss(previewBoss), 120);
                        return;
                    }
                    if (isLocalDev && /[?&]anketa=1/.test(location.search)) {
                        boot.classList.add("out");
                        setTimeout(() => boot.remove(), 350);
                        setTimeout(() => openPmbAnketa(this, { extra: "Предпросмотр анкеты предзаписи" }), 120);
                        return;
                    }
                    if (isLocalDev && /[?&]over=1/.test(location.search)) {
                        boot.classList.add("out");
                        setTimeout(() => boot.remove(), 350);
                        setTimeout(() => {
                            this.usdt = 261; this.distance = 420;
                            this.gameOver("truck");
                        }, 120);
                        return;
                    }
                    if (forceScanner) {
                        boot.classList.add("out");
                        setTimeout(() => boot.remove(), 400);
                        setTimeout(() => this.startScannerPreview(), 80);
                        return;
                    }
                    if (forceChase) {
                        const d = this.profile.data;
                        d.introSeen = true; d.phoneSceneSeen = true;
                        d.story = 0; d.exam = false; d.mizBeaten = false; d.storyBoss = null; delete d.storyRouteDraft;
                        this.profile.save();
                        boot.classList.add("out");
                        setTimeout(() => boot.remove(), 500);
                        setTimeout(() => this.start(), 80);
                        return;
                    }
                    // Комикс уже интерактивен. Подключаем к нему подготовленный движок
                    // после синхронизации, которая может сменить выбранного героя.
                    await this.profile.ready;
                    boot.remove();
                    this.hub.playIntro();
                }, 50);
                return;
            }
            setTimeout(tick, 150);
        };
        setTimeout(tick, 150);
    }

    get heroCfg() { return CHARACTERS.find((c) => c.id === this.heroId); }

    // расстояние до следующей стены или арки (м): больному герою (Денчик, sick.walls) — ближе, он идёт в разы медленнее,
    // и стены по времени встречаются так же часто, как у остальных
    wallGap(m) { return m * (this.heroCfg?.sick?.walls ?? 1); }

    // Локация забега по герою: у Димы и Саши — Дубай (внутренний ID vietnam), у остальных — ночной район. Небо и дымка — тоже свои
    setLocation(name, force = false) {
        if (this.location === name && !force) return;
        this.location = name;
        this.syncRunMusic();
        if (!this.world) return;
        this.world.setLocation(name);
        this.scene.fog.color.set(name === "vietnam" ? VIETNAM.fog : SKY.color);
        // свет и отражения локации: здесь — общая ночь района; свет зимы и Дубая (закат) ставит applyLocationLook
        // (раньше здесь был дневной свет Нячанга: VIETNAM.light — объект; у Дубая это число — силa света)
        const vn = name === "vietnam" && typeof VIETNAM.light === "object" && VIETNAM.light;
        if (this.hemi) {
            this.hemi.color.set(vn ? vn.hemi[0] : SKY.hemi[0]); this.hemi.groundColor.set(vn ? vn.hemi[1] : SKY.hemi[1]);
            this.hemi.intensity = vn ? vn.hemiI : this.look2 ? LOOK2.hemi : SKY.light;
            this.moon.color.set(vn ? vn.sun : SKY.moon); this.moon.intensity = vn ? vn.sunI : 1.5;
        }
        this.envs ||= { street: this.envCurrent };
        if (vn && !this.envs.vietnam) this.envs.vietnam = buildEnvironment(this.renderer, VIETNAM.env);
        this.envCurrent = this.envs[vn ? "vietnam" : "street"] || this.envCurrent || this.envs.street;
        this.scene.environment = this.tier.noEnv ? null : this.envCurrent;
        this.world.dayGlow(vn ? VIETNAM.glow : 1); // днём фонари и окна не горят по-ночному
        this.scene.fog.near = vn ? VIETNAM.fogNear : this.look2 ? LOOK2.fog[0] : 30; // днём воздух прозрачнее — дымка дальше
        this.applyLook();
        this.skyKey = null;
        this.paintSky();
        this.setQuality(this.quality);
    }

    // музыка забега: своя у героя (Саша, Ислам), иначе — биома, иначе — общая
    syncRunMusic() {
        const hero = SOUNDS.heroMusic[this.heroId];
        const biome = { urls: SOUNDS.biomeMusic[this.location] || SOUNDS.music.run, gain: SOUNDS.biomeMusicGain[this.location] || 1 };
        if (hero) return this.audio.setRunTracks(hero, SOUNDS.heroMusicGain[this.heroId] || 1, biome); // файла героя нет — музыка района
        this.audio.setRunTracks(biome.urls, biome.gain);
    }

    heroLocation(id) {
        // зимний район — начальный; ночной район — на карте (location "street"); у Димы и Саши — свой Нячанг
        if (VIETNAM.heroes.includes(id)) return "vietnam";
        return this.settings.location === "street" ? "street" : "winter";
    }

    runLocation(story = this.story) {
        if (!story?.chapter) return this.heroLocation(this.heroId);
        const { districtChapter, location } = this.settings;
        if (districtChapter === story.chapter && (location === "street" || location === "winter")) return location;
        return CHAPTERS[story.chapter - 1].location;
    }

    // Вид зимнего района (WINTER): свет, дымка, дальность и цвет кадра. Район и Нячанг свет ставят в setLocation и
    // applyLook — здесь им возвращаем только то, что зима меняет сверх них (сочность, контраст, виньетка, тонмаппинг)
    applyLocationLook() {
        const winter = this.location === "winter", dubai = this.location === "vietnam", u = this.output.uniforms;
        u.sat.value = dubai ? 1.08 : winter ? .92 : this.look2 ? LOOK2.sat : CINE.sat;
        u.contrast.value = dubai ? 1.05 : winter ? 1.04 : this.look2 ? LOOK2.contrast : CINE.contrast;
        u.vig.value = dubai ? .3 : winter ? .64 : this.look2 ? LOOK2.vignette : SKY.vignette;
        // Дубай: экспозиция 1,35 (в тесте 1,6 — пересвет и «мега-свечение»)
        this.renderer.toneMappingExposure = (dubai ? 1.35 : winter ? 1.35 : this.look2 ? LOOK2.exposure : SKY.exposure) * (dubai ? .55 : .78);
        document.body.classList.toggle("winter", winter);
        this.world.winter?.sync();
        if (this.world.vietnam?.on) this.world.vietnam.sync();
        if (!winter && !dubai) return;
        const sky = winter ? WINTER : VIETNAM; // свет, дымка и дальность зимы и Дубая (у Дубая — VIETNAM в config.js)
        this.hemi.color.set(sky.hemi[0]); this.hemi.groundColor.set(sky.hemi[1]);
        this.hemi.intensity = sky.light;
        this.moon.color.set(sky.moon); this.moon.intensity = 1.5;
        this.scene.fog.color.set(sky.fog);
        this.scene.fog.near = sky.near;
        this.scene.fog.far = this.baseFog = sky.far;
        this.camera.far = this.baseFar = sky.viewFar;
        this.camera.updateProjectionMatrix();
        if (winter) { u.grade.value *= .5; if (this.tier.bloom) this.bloom.strength = .45; } // зима: приглушённый вечер, фонари светят сами
        u.exposure.value = winter ? .92 : (this.look2 ? LOOK2.exposure : SKY.exposure) * VIETNAM.post.exposure;
    }

    selectHero(id) {
        if (!this.storyDone && CHARACTERS.find((c) => c.id === id)?.free) id = CHARACTERS[0].id; // герои свободного бега — после сюжета
        this.heroId = id;
        if (this.world) {
            const was = this.world.noNikita;
            this.world.noNikita = id === "nikita";
            if (was && !this.world.noNikita) for (const o of this.world.nikitas || []) o.visible = true;
            this.world.trashOn = !!this.perk.trash;
        }
        this.setLocation(this.heroLocation(id));
        this.world?.loadHeroChaser(CHARACTERS.find((c) => c.id === id)?.chaser); // Малахов за эксклюзивными героями
        this.syncRunMusic();
        try { localStorage.setItem("pmb_hero", id); } catch {}
        for (const b of document.querySelectorAll(".hero")) b.classList.toggle("active", b.dataset.id === id);
        const cfg = CHARACTERS.find((c) => c.id === id);
        const air = (2 * BALANCE.jumpPower) / BALANCE.gravity;
        // длины прыжка и подката — из баланса; свои тайминги героя (durations.run у Денчика) сохраняем
        const opts = { ...cfg, durations: { ...cfg.durations, jump: air + 0.35, slide: BALANCE.slideTime * (HERO_PERKS[id]?.slide || 1) + 0.2 } };
        // кнопку «Забег» (плитка 01) ведёт главная: пока модель грузится, в забег не пускаем
        const apply = (gltf) => {
            if (this.heroId !== id) return;
            attachModel(this.rat, gltf, opts);
            if (this.heroGlow) markGlow(this.rat); // ореол «Ночь+» — по слою героя
            this.showRat(true);
            this.heroLoading = false;
            this.hub?.updatePlay();
            releaseQueue(); // герой на месте — теперь можно грузить препятствия и витрины
        };
        if (this.heroes[id]) return apply(this.heroes[id]);
        this.heroLoading = true;
        this.hub?.updatePlay();
        // clipsUrl — клипы, перенесённые с другого героя (у Гориллы — бег, прыжок, подкат Павла): докладываем к модели
        const withClips = (gltf) => !cfg.clipsUrl ? Promise.resolve(gltf) : fetch(cfg.clipsUrl).then((r) => r.json())
            .then((list) => { for (const c of list) gltf.animations.push(parseClip(c)); return gltf; }).catch(() => gltf);
        loadModel(
            cfg.url,
            (gltf) => withClips(gltf).then((g) => { this.heroes[id] = g; upgradeTextures(g.scene, cfg.hd, this.tier.hd); apply(g); }),
            (e) => {
                console.warn("[hero] не загрузилась модель", cfg.url, e);
                if (this.heroId !== id) return;
                this.showRat(true); // запасной вариант — крыс из примитивов
                this.heroLoading = false;
                this.hub?.updatePlay();
                releaseQueue();
            }
        );
    }

    showRat(on) {
        this.rat.visible = on;
        this.rat.userData.blob.visible = on;
    }

    step(dt) {
        this.runTime += dt;
        const winded = this.perk.winded; // Ислам: выдыхается и спотыкается, пара шагов медленнее
        if (winded && this.runTime >= (this.windedAt ||= winded) && !this.jumping && !this.flight && !this.bossFight) {
            this.windedAt += winded;
            this.trip = TRIP;
            this.slowLeft = Math.max(this.slowLeft, BALANCE.stumbleSlow);
            if (!this.storyOn) this.speech(this.heroCfg?.name, pick(this.perk.windedLines), 2200);
        }
        const sick = this.heroCfg?.sick; // больной герой (Денчик) — ковыляет весь забег с одной скоростью, без разгона
        this.speed = sick ? sick.speed : Math.min(BALANCE.speedMax, BALANCE.speedStart + this.runTime * BALANCE.speedRamp);
        // раз за забег; не срабатывает во время сюжетной погони или 3D-сканера (иначе за Денчика забег непроходим)
        if (sick && !this.sickDone && this.runTime >= sick.catchAt && this.state === "playing" && !this.bossFight && !this.storyOn && !this.flight && !this.chaseMission?.active && !this.scannerMission?.active) this.sickCatchStart(sick);
        if (this.slowLeft > 0) { // споткнулся — улица почти встаёт и плавно разгоняется: иначе герой будто скользит
            this.slowLeft = Math.max(0, this.slowLeft - dt);
            const k = 1 - this.slowLeft / BALANCE.stumbleSlow;
            this.speed *= 0.18 + 0.82 * k * k;
        }
        if (this.fx.turbo > 0) this.speed *= 1.3; // «Напор» / «Попутный ветер»
        if (this.fx.honey > 0) this.speed *= 1.15; // «Рывок»
        if (this.fx.ezhovik > 0) this.speed *= POWERUPS.ezhovik.speed;
        if (this.dashTo && this.distance < this.dashTo) { this.speed *= CARD_DASH.speed; this.fx.safe = Math.max(this.fx.safe, 0.5); } // «Рывок» за карты
        if (this.bossFight) this.speed = this.bossFight.cfg.speed; // в бою — ровная скорость босса
        // перед стеной-возражением — почти остановка, пока игрок не выберет ответ (нажал карточку или свайп вверх);
        // 8 с не выбирает — бежим дальше
        const near = this.walls.find((w) => !w.answered && !w.chosen && !w.arch);
        const nz = near ? near.plates[0].position.z : -1e9;
        const slow = nz > -22 && nz < -1.5;
        if (slow) {
            near.waited = (near.waited || 0) + dt;
            if (near.waited > 8 && !(near.answers.length === 2 && this.lane === 1)) this.chooseAnswer(near, this.lane); // посередине при двух табличках выбирать нечего
        }
        // Ислам вдыхает — почти стоим (камера на нём), дует — вполовину скорости
        const windSlow = this.wind?.state === "inhale" ? 0.08 : this.wind?.state === "gust" ? 0.1 : 1; // почти стоим: Ислам остаётся в кадре крупно
        const ventSlow = this.vent?.state === "blow" ? VENT.slow : 1; // в ветре вентилятора — тяжелее бежать
        // у стены больной герой не замедляется: он и так идёт со скоростью «у таблички» (×0,08 — почти стоял бы на месте)
        const chaseSlow = this.chaseMission?.active ? this.chaseMission.speedScale : 1;
        const scanSlow = this.scannerMission?.active ? this.scannerMission.speedScale : 1;
        const slowTo = slow && !sick ? 0.08 : Math.min(windSlow, ventSlow, chaseSlow, scanSlow);
        this.slowK = (this.slowK ?? 1) + (slowTo - (this.slowK ?? 1)) * Math.min(1, dt * (slowTo < 1 ? 5 : 3));
        this.speed *= this.slowK;
        if (this.slowmo !== slow) { this.slowmo = slow; document.body.classList.toggle("slowmo", slow); }
        const move = this.speed * dt;
        this.distance += move;
        const prevStep = Math.floor(this.phase / Math.PI);
        this.phase += dt * this.speed * 0.95;
        // брызги из-под лап на каждом шаге
        if (!this.jumping && this.slideLeft <= 0 && Math.floor(this.phase / Math.PI) !== prevStep && !this.floor) { // на крыше фуры луж нет
            this.world.splash(this.x + (prevStep % 2 ? 0.13 : -0.13), 0, 3, 0.5);
        }
        // буква слова: раз за забег, на случайном метре — мир поставит её на свободную полосу ближайшего ряда
        if (!this.letterSent && this.distance >= this.letterAt && !this.bossFight) {
            this.letterSent = true;
            const { word, i } = this.letterSpot();
            this.world.letterNext = word[i];
        }

        // спавн рядов: чем дальше — тем плотнее и злее
        const difficulty = Math.min(1, this.runTime / 90);
        this.nextRowZ += move;
        if (this.introStage) {
            this.introStage.stage.moveBy(move);
            if (this.introStage.stage.root.position.z > 14) this.dropIntroStage();
        }
        const quiet = this.bossCalm || this.bossFight; // перед боссом и в бою: ни рядов, ни стен, ни Ислама (и его вентилятора)
        if (quiet) {
            this.nextRowZ = Math.min(this.nextRowZ, SPAWN_Z - 1);
            this.nextWallAt = Math.max(this.nextWallAt, this.distance + 140);
            this.nextWindAt = Math.max(this.nextWindAt, this.distance + 220);
            this.nextVentAt = Math.max(this.nextVentAt, this.distance + 260);
        }
        this.world.wallClear = this.wallClear();
        if (this.talkCalm > 0) this.talkCalm -= dt;
        while (this.nextRowZ > SPAWN_Z) {
            // в зоне стены (до неё и после) ряд не ставим — даже если стену отодвинул полёт или скорость выросла;
            // и ряд, который доедет до героя, пока на экране реплика (talkCalm)
            const talking = this.talkCalm > 0 && -this.nextRowZ < this.talkCalm * this.speed;
            this.world.noTrucks = !!(this.bossFight || this.bossCalm);
            if (!this.nearWall(this.nextRowZ) && !talking) this.world.spawnRow(this.nextRowZ, difficulty, this.speed);
            // в Нячанге (свободный бег Димы и Саши, без стен) ряды чаще — VIETNAM.rowGap; зимой свои интервалы — WINTER.rowGap
            const [gapStart, gapMin] = this.location === "winter" ? WINTER.rowGap : [BALANCE.rowGapStart, BALANCE.rowGapMin];
            const gap = Math.max((gapStart - (gapStart - gapMin) * difficulty) * (this.location === "vietnam" ? VIETNAM.rowGap : 1), BALANCE.rowTimeMin * this.speed);
            this.nextRowZ -= gap * (0.85 + Math.random() * 0.4);
        }
        const inChaseMission = !!this.chaseMission?.active;
        const inScannerMission = !!this.scannerMission?.active;
        const inGuidedRun = inChaseMission || inScannerMission;
        // в полёте стены не ставим (их бы пролетели, не ответив) — поставим сразу после приземления
        if (this.flight || inGuidedRun) this.nextWallAt = Math.max(this.nextWallAt, this.distance - SPAWN_Z); // срок не «протухает» — после посадки стена встанет вдали, а не за спиной
        else if (!quiet && this.distance - SPAWN_Z >= this.nextWallAt) this.questions ? this.spawnWall() : this.spawnArch();
        if (!quiet && !inGuidedRun && this.distance - SPAWN_Z >= this.nextWindAt) this.spawnWind();
        if (!quiet && !inGuidedRun && this.distance - SPAWN_Z >= this.nextVentAt) this.spawnVent();
        this.watchStory();
        if (this.state !== "playing") return;
        if (inChaseMission) {
            this.chaseMission.update(dt, move);
            if (this.state !== "playing") return;
        }
        if (inScannerMission) {
            this.scannerMission.update(dt, move);
            if (this.state !== "playing") return;
        }
        if (!inGuidedRun) this.watchFreeBoss();
        this.world.update(dt, move, this.t);
        this.windMotion();
        this.cards.update(dt, move);
        this.hecklers.update(dt, move);
        this.watchWall();
        this.speechTick();
        this.watchWind(dt);
        this.watchVent(dt);
        // инспектор свистит, когда пробегаешь мимо поста ДПС
        for (const o of this.world.obstacles) {
            if (!o.userData.police || o.userData.whistled || o.position.z < -5) continue;
            o.userData.whistled = true;
            this.audio.play("whistle");
        }

        // движение крыса
        if (this.windSlide) { // сносит ветром Ислама: скольжение поперёк полос, полоса — ближайшая
            const L = this.world.lanes;
            this.x = Math.max(L[0], Math.min(L[2], this.x + this.windSlide * dt));
            this.lane = L.reduce((best, lx, i) => (Math.abs(lx - this.x) < Math.abs(L[best] - this.x) ? i : best), 0);
            this.sprayIn = (this.sprayIn || 0) - dt;
            if (this.y === 0 && this.sprayIn <= 0) { this.world.spray(this.x, 0); this.sprayIn = 0.05; }
        }
        // «Ислам вентилирует»: ровно сносит от Ислама — набежало полполосы, и герой уже на соседней;
        // у бордюра прижимает и держит. Свайп (move) обнуляет снос — снова точно на полосе
        if (this.ventPush) {
            const L = this.world.lanes, half = (L[1] - L[0]) / 2;
            this.ventOff += this.ventPush * dt;
            const dir = Math.sign(this.ventOff);
            if (Math.abs(this.ventOff) >= half) {
                const next = this.lane + dir;
                if (next >= 0 && next <= 2) { this.prevLane = this.lane; this.lane = next; this.ventOff -= dir * half * 2; tg.haptic("light"); }
                else this.ventOff = dir * half * 0.65;
            }
        } else if (this.ventOff) this.ventOff *= Math.max(0, 1 - dt * 6); // ветер стих — встаёт на полосу
        const targetX = this.world.lanes[this.lane] + (this.ventOff || 0);
        // перестроение — пружина без рывка на старте и хвоста в конце: скорость нарастает плавно, как в Subway Surfers
        if (!this.windSlide) {
            const w = LANE_SPRING * (this.perk.lane || 1), d = this.x - targetX, e = Math.exp(-w * dt), q = ((this.xv || 0) + w * d) * dt;
            this.x = targetX + (d + q) * e;
            this.xv = ((this.xv || 0) - w * q) * e;
        } else this.xv = 0;
        if (this.flight) this.flyStep(dt);
        const floor = this.floor = this.flight ? 0 : this.floorAt(); // асфальт или пандус и крыша фуры
        if (this.jumping) {
            this.vy -= BALANCE.gravity * dt;
            this.y += this.vy * dt;
            if (this.y <= floor && this.vy > 0) this.y = floor; // взлетел над пандусом, а он круче — не проваливается в него
            else if (this.y <= floor) {
                this.y = floor;
                this.jumping = false;
                this.world.splash(this.x, 0, 16, 1, floor + 0.05);
                if (!floor) this.world.ring(this.x, 0, 1.1, 0.35);
                this.squash = { t: 0, up: 0 };
            }
        } else if (!this.flight) {
            if (this.y > floor + 0.05) { this.jumping = true; this.vy = 0; } // кончилась крыша или сбежал вбок — падает
            else this.y = floor; // по пандусу вверх, по крыше ровно
        }
        this.fromRoof = floor > 0 || (this.fromRoof && this.jumping); // спрыгнул с фуры и ещё не приземлился на асфальт
        const onRoof = floor >= TRUCKS.roof - 0.01;
        if (onRoof && !this.roofCounted) this.quest("roof");
        this.roofCounted = onRoof || (this.roofCounted && floor > 0);
        if (this.slideLeft > 0) {
            this.slideLeft -= dt;
            this.sprayIn = (this.sprayIn || 0) - dt;
            if (!this.jumping && !floor && this.sprayIn <= 0) { this.world.spray(this.x, 0); this.sprayIn = 0.04; }
        }
        this.world.playerX = this.x;
        this.rat.position.set(this.x, this.y, 0);
        this.rat.rotation.z = -(this.xv || 0) * LANE_LEAN - ((this.windSlide || 0) * 0.09 + (this.ventPush || 0) * 0.14); // наклон при перестроении и против ветра
        this.peelStep(dt);
        this.rat.rotation.y = (this.xv || 0) * LANE_YAW + (this.peelTurn || 0); // доворот корпуса в сторону перестроения
        { // сжатие и вытягивание: взлёт — 0,22 с, приземление — 0,2 с
            const q = this.squash; let sy = 1, sx = 1;
            if (q) { q.t += dt; const dur = q.up ? 0.22 : 0.2, k = Math.min(1, q.t / dur), a = Math.sin(Math.PI * k);
                if (q.up) { sy = 1 + a * LOOK2.stretch; sx = 1 - a * LOOK2.stretch * 0.5; } else { sy = 1 - a * LOOK2.squash; sx = 1 + a * LOOK2.squash * 0.6; }
                if (k >= 1) this.squash = null; }
            const big = 1 + 0.15 * (this.rageK || 0); // Ярость: герой крупнее
            this.rat.scale.set(sx * big, sy * big, sx * big);
        }
        const blob = this.rat.userData.blob, air = this.y - floor;
        blob.position.x = this.x;
        blob.position.y = (blob.userData.y0 ??= blob.position.y) + floor; // на крыше фуры пятно — на крыше
        blob.scale.setScalar(1 - Math.min(0.5, air * 0.2));
        blob.material.opacity = 0.3 * (1 - Math.min(0.7, air * 0.35)); // в прыжке и полёте пятно бледнеет — видно высоту
        blob.visible = this.rat.visible && !this.tier.shadows; // бой прячет героя — пятно не должно остаться на ринге; есть настоящая тень — пятно лишнее

        if (this.sickCatch) this.sickCatchStep(dt);
        else if (this.stumble > 0) this.chase(dt);
        else if (this.storyChasing()) this.storyChaseStep(dt);
        else if (this.introChase > 0) this.introChaseStep(dt);
        if (this.boostLeft > 0) this.boostLeft -= dt;
        for (const k of ["magnet", "honey", "safe", "turbo", "ezhovik", "shield", "windproof", "rage", "gale"]) if (this.fx[k] > 0) this.fx[k] -= dt;
        // бусты для стен не тают, пока игрок читает вопрос: у таблички улица почти стоит, и он бы их просто прождал
        if (!this.slowmo) for (const k of ["focus", "forgive"]) if (this.fx[k] > 0) this.fx[k] -= dt;
        if (this.ramBoost > 0 && !this.flight && !this.slowmo && (this.fx.ram -= dt) <= 0) { this.ram = Math.max(0, this.ram - this.ramBoost); this.ramBoost = 0; }
        if (this.diving) { // нырок: бак едет вместе с героем, прыгает с ним и сам спокойно проходит низкие преграды
            this.diving -= dt;
            const next = this.jumping ? null : this.diveAhead();
            if (next === "top") this.hop(); // бак, капот, тележка — перескакивает
            else if (next === "barrier" && !(this.slideLeft > 0)) this.slideLeft = BALANCE.slideTime; // блокировка — приседает под неё
            const bin = this.diveBin;
            if (bin) {
                const air = this.jumping || this.y > 0.01, s = this.rat.scale; // сжатие и вытягивание прыжка — как у героя
                this.binDuck = (this.binDuck ?? 1) + ((this.slideLeft > 0 ? DIVE_DUCK : 1) - (this.binDuck ?? 1)) * Math.min(1, dt * 20);
                bin.position.set(this.x, this.y + (air ? 0 : Math.abs(Math.sin(this.t * 9)) * 0.12), 0);
                bin.rotation.set(air ? -this.vy * 0.02 : 0, 0, Math.sin(this.t * 14) * 0.08);
                bin.scale.set(s.x, s.y * this.binDuck, s.x);
            }
            if (this.diving <= 0) this.endDive(true);
        }
        if (this.windCalm > 0) this.windCalm -= dt;
        this.placeHeadText();
        this.investStep(dt);
        this.rageStep(dt);
        this.brigadeStep(dt);
        this.galeStep(dt);
        this.blownStep(dt);
        this.vapeStep(dt);
        if (this.perk.trash) this.lootBins();
        this.collide(dt, move);
        const hudNow = performance.now();
        if (hudNow - (this.hudAt || 0) >= 100) { this.hudAt = hudNow; this.updateHud(); }
    }

    // врезался сбоку, перестраиваясь в полосу препятствия (а не влетел в него спереди)
    sideHit(o) {
        const target = this.world.lanes[this.lane];
        return Math.abs(target - this.x) > 0.35 && Math.abs(o.position.x - target) < 0.3;
    }

    // высота опоры под героем: асфальт — 0, над фурой — пандус или крыша. На пандус забегают снизу (подъём за кадр —
    // до RAMP_STEP), на крышу — только сверху: с пандуса, прыжком, с соседней крыши. Снизу в борт — удар (collide)
    floorAt() {
        let h = 0;
        for (const o of this.world.obstacles) {
            const d = o.userData;
            if (d.type !== "truck" || Math.abs(o.position.x - this.x) > TRUCK_REACH) continue;
            const top = this.world.truckTop(o);
            if (top === null || top <= h) continue;
            const ramp = d.ramp && o.position.z + d.halfZ < d.ramp;
            if (top <= this.y + (ramp ? RAMP_STEP : STEP_UP)) h = top;
        }
        return h;
    }

    // Первый удар: врезался сбоку при перестроении — отлетаешь на свою полосу, спереди — препятствие сбито.
    // Дальше BALANCE.stumbleTime секунд за спиной ДПС, и второй удар заканчивает забег.
    hitOnce(o) {
        const side = this.sideHit(o);
        this.introChase = 0; // погоня со старта сменяется настоящей
        if (side) this.lane = this.prevLane;
        else if (o.isObject3D) { this.blow(o, { power: 0.8 }); o.userData.type = "decor"; this.world.flash(o.position.clone().setY(1.1)); } // сбитое отлетает, а не исчезает
        this.stumble = BALANCE.stumbleTime * (this.quirk.chase || 1); // время погони одно; «из принципа» — Мизулина бежит быстрее (chase)
        this.starsT = 2.2; // звёздочки над головой — «оглушило»
        this.trip = TRIP; // клип «споткнулся» (у кого есть), потом снова бег
        this.slowLeft = BALANCE.stumbleSlow;
        this.fx.safe = Math.max(this.fx.safe, 1);
        this.audio.play("hit");
        this.audio.play("whistle");
        tg.haptic("warning");
        this.kick(0.35, 7);
        this.world.splash(this.x, 0, 22, 1.3);
        this.ensureChaser();
        this.chaser.visible = true;
        if (this.grudge) {
            this.grudgeSay("stumble", 2200);
            const run = this.runId;
            setTimeout(() => { if (this.runId === run && this.state === "playing" && this.stumble > 0) this.grudgeSay("run", 2200); }, 2300);
            if (!this.grudgeTold) { this.grudgeTold = true; setTimeout(() => this.runId === run && this.state === "playing" && this.gorilla(this.grudgeLine("gorilla"), false, 3000), 4600); }
        } else if (!this.chaserSaid) { // первая погоня за забег — Мизулина представляется (после подсказки стены)
            this.chaserSaid = true;
            const run = this.runId;
            setTimeout(() => { if (this.runId === run && this.state === "playing" && this.stumble > 0) { const cc = this.chaserCfg(); this.hub.toast(`${cc.name}: «${cc.start}»`); } }, 1400);
        }
        if (!this.catchCoin) { this.catchCoin = 1; loadModel("models/obj/coin_usdt.glb?v=2", (g) => { const coin = g.scene, size = new THREE.Box3().setFromObject(coin).getSize(new THREE.Vector3()).length(); coin.scale.multiplyScalar(0.2 / size); coin.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.material.map) { o.material.map = goldTexture(); o.material.needsUpdate = true; } } }); this.catchCoin = coin; this.world.warmQueue.push(coin.clone()); }, () => {}); } // монеты из карманов при поимке
        this.chaser.position.set(this.x, 0, 7); // выбегает из-за камеры
        this.chaser.userData.side = this.lane === 2 ? -1 : 1; // сбоку-сзади, чтобы не закрывать героя
    }

    // бежит Мизулина (CHASER); пока не загрузилась — живой инспектор, а без него спрайт. Появилась модель лучше — меняем
    // кто гонится: свой преследователь героя (CHASERS — Малахов за Димой и Сашей Товарусом); сюжетная погоня — Мизулина
    chaserKey() {
        return CHARACTERS.find((c) => c.id === this.heroId)?.chaser || null;
    }
    // реплика погони «из принципа»: у своего преследователя (Малахов) — его, иначе Мизулины
    grudgeSay(kind, ms) {
        const own = CHASERS[this.chaserKey()]?.grudge, line = (own || CHASE_GRUDGE.lines)[kind];
        this.speech(own ? this.chaserCfg(this.chaserKey()).name : CHASER.name, Array.isArray(line) ? pick(line) : line, ms);
    }
    grudgeLine(kind) { return (CHASERS[this.chaserKey()]?.grudge || CHASE_GRUDGE.lines)[kind]; }
    chaserCfg(key = this.chaserKey() ?? this.chaser?.userData.chaserKey ?? null) { // имя и реплики — по герою, даже пока модель грузится
        return key && CHASERS[key] ? CHASERS[key] : { ...CHASER, start: CHASER_LINES.start };
    }

    ensureChaser() {
        const key = this.chaserKey(), own = key && this.world.chaserModels?.[key];
        if (key && !own) this.world.loadHeroChaser(key); // ещё не грузился — пока бежит Мизулина, потом сменится
        // не тот преследователь (сменили героя / сюжет) или загрузилась модель лучше — пересоздаём
        const wrong = this.chaser && (this.chaser.userData.chaserKey ?? null) !== (own ? key : null);
        const better = key ? false : this.world.chaserModel ? !this.chaser?.userData.chaser : this.world.officer && !this.chaser?.userData.mixer;
        if (!this.chaser || better || wrong) {
            if (this.chaser) this.world.dropObstacle(this.chaser); // убрать со сцены и освободить скелет
            // свой преследователь (Малахов) ещё грузится — пока бежит инспектор ДПС, но не Мизулина
            this.chaser = (own && this.world.makeChaser(key)) || (!key && this.world.makeChaser()) || this.world.makeOfficer(POLICE_OFFICER.run) || (key && this.world.makeChaser());
            if (!this.chaser) {
                this.chaser = this.world.makeSprite("cop");
                this.chaser.scale.setScalar(0.9);
            }
            this.scene.add(this.chaser);
            this.chaser.userData.side ??= 1;
        }
        return this.chaser;
    }

    // Глава 1 (v2.6): Мизулина бежит следом всю главу, держится в паре метров за спиной (удар — подбегает ближе, как обычно)
    storyChaseStep(dt) {
        const c = this.ensureChaser();
        if (!c.visible) { c.visible = true; c.position.set(this.x, 0, 8); c.userData.side = 1; }
        c.position.z += (4.2 - c.position.z) * Math.min(1, dt * 1.5);
        c.position.x += (this.x + c.userData.side - c.position.x) * Math.min(1, dt * 4);
        if (c.userData.mixer) { c.rotation.y = Math.PI; c.userData.mixer.update(dt * Math.max(0.8, this.speed / 14)); }
    }

    // Звёздочки над головой после удара: пять жёлтых звёзд кружат вокруг головы и гаснут
    updateStars(dt) {
        const on = (this.starsT || 0) > 0 && (this.state === "playing" || this.state === "over" || this.state === "paused");
        if (!on) { if (this.stars) this.stars.visible = false; return; }
        if (!this.stars) {
            const c = document.createElement("canvas");
            c.width = c.height = 64;
            const g = c.getContext("2d");
            g.translate(32, 32);
            g.beginPath();
            for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 28, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
            g.closePath();
            g.fillStyle = "#ffd94a"; g.shadowColor = "#fff2a0"; g.shadowBlur = 8; g.fill();
            g.lineWidth = 3; g.strokeStyle = "#a86a00"; g.stroke();
            const tex = new THREE.CanvasTexture(c);
            tex.encoding = THREE.sRGBEncoding;
            const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
            this.stars = new THREE.Group();
            for (let i = 0; i < 5; i++) { const sp = new THREE.Sprite(mat); sp.scale.setScalar(0.24); this.stars.add(sp); }
            this.stars.userData.mat = mat;
            this.scene.add(this.stars);
        }
        this.starsT -= dt;
        const st = this.stars, p = this.rat.position, k = Math.min(1, this.starsT / 0.4);
        st.visible = true;
        st.position.set(p.x, p.y + 1.85, p.z);
        st.userData.mat.opacity = k;
        st.children.forEach((sp, i) => {
            const a = this.t * 5 + (i / 5) * Math.PI * 2;
            sp.position.set(Math.cos(a) * 0.38, Math.sin(this.t * 7 + i) * 0.05, Math.sin(a) * 0.38);
            sp.material.rotation = this.t * 4 + i;
        });
    }

    // удар: тряска камеры на shake секунд и рывок угла обзора на fov градусов
    kick(shake, fov) {
        this.camKick.shake = Math.max(this.camKick.shake, shake);
        this.camKick.fov = Math.max(this.camKick.fov, fov);
    }

    // Монета USDT: вспышка на её месте, а копия-иконка летит в счётчик, и он подпрыгивает.
    // Иконки — из пула: с холином монеты собираются пачкой, лишние просто не летят.
    coinFx(c) {
        this.world.flash(c.position);
        const chip = $("hud-usdt").parentElement;
        const el = !this.calm && this.flyPool.find((e) => !e.busy);
        if (!el) return this.pulseChip(chip);
        // где монета на экране: так же, как её рисует шейдер (мир-шар гнёт всё дальше CURVE.near), и по настоящему
        // холсту — window.inner* в Telegram отстаёт от него, и иконка вылетала в стороне от монеты
        const v = c.getWorldPosition(this.coinVec ||= new THREE.Vector3()).applyMatrix4(this.camera.matrixWorldInverse);
        const d = Math.max(0, -v.z - CURVE.near) ** 2;
        v.y -= curveUniform.value * d; v.x += curveSide.value * d;
        v.applyMatrix4(this.camera.projectionMatrix);
        const cv = this.canvasRect || this.renderer.domElement.getBoundingClientRect();
        const x0 = cv.left + (v.x + 1) / 2 * cv.width, y0 = cv.top + (1 - v.y) / 2 * cv.height;
        if (!this.hudCoin) { // где иконка USDT в счётчике — один раз (сбрасывается в onResize)
            const r = chip.querySelector("svg").getBoundingClientRect();
            this.hudCoin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
        const { x, y } = this.hudCoin;
        el.busy = true;
        el.style.display = "block";
        // дугой, а не по прямой: сначала подскок вверх и в сторону от счётчика, потом разгон в счётчик
        const mx = x0 + (x - x0) * 0.3 + (x0 < x ? -24 : 24), my = Math.min(y0, y) + (y0 - y) * 0.25 - 40;
        const a = el.animate([
            { transform: `translate(${x0}px, ${y0}px) translate(-50%, -50%) scale(1.15)`, easing: "cubic-bezier(.2, .6, .4, 1)" },
            { transform: `translate(${mx}px, ${my}px) translate(-50%, -50%) scale(1.25)`, offset: 0.35, easing: "cubic-bezier(.6, 0, .9, .6)" },
            { transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(0.7)` },
        ], { duration: 480 });
        a.onfinish = a.oncancel = () => { el.busy = false; el.style.display = "none"; this.pulseChip(chip); };
    }

    // Карта собрана: девушка говорит, счётчик подпрыгивает; первая в жизни — подсказка Гориллы
    // купленное за Карты — на этот забег (economy_v7); ids — локальные (x2, magnet, late, dash) или серверные (CARD_SHOP.srv)
    cardPerks(ids) {
        const has = (c) => ids.includes(c.id) || ids.includes(c.srv), got = [];
        for (const c of CARD_SHOP) {
            if (!has(c)) continue;
            if (c.id === "x2") this.boostLeft = 1e6;
            if (c.id === "magnet") this.fx.magnet = 1e6;
            if (c.id === "late") this.chaseLate = 10;
            if (c.id === "dash") this.dashTo = this.distance + CARD_DASH.meters;
            got.push(c.name);
        }
        if (got.length) this.hub.toast(`Бусты за слитки · ${got.join(", ")}`);
    }

    cardFx(line, n = 1) {
        // сервер проверяет карту (забег этого игрока, не больше 2, не быстрее лимитов) и отвечает балансом —
        // его и показываем, чтобы баланс в игре не расходился с сервером (отказ — карта не засчитана)
        if (this.cardRunId) prize.card(this.cardRunId).then((r) => {
            if (typeof r?.cards === "number") this.profile.setCards(r.cards);
            else if (r?.status === 403) this.profile.addCards(-1);
        });
        const chip = $("hud-cards").closest(".tk");
        chip.classList.remove("got"); void chip.offsetWidth; chip.classList.add("got");
        this.hub.toast(`«${line}» · +1 слиток (${n} из ${CARDS.perRun} за забег)`);
        tg.haptic("success");
        const d = this.profile.data;
        if (!d.cardTold) { d.cardTold = true; this.profile.save(); setTimeout(() => this.state === "playing" && this.gorilla(CARDS.first, true, 3600), 1800); }
    }

    cardMissed() { if (this.state === "playing") this.hub.toast(CARDS.missed); }

    pulseChip(chip) {
        const now = performance.now();
        if (this.calm || now - (this.lastPulse || 0) < 120) return;
        this.lastPulse = now;
        chip.animate([{ transform: "scale(1)" }, { transform: "scale(1.14)" }, { transform: "scale(1)" }], { duration: 220, easing: "ease-out" });
    }

    // больной герой: на середине пути Мизулина догоняет (за 2,6 с из-за спины к плечу) и задерживает — сцена ареста
    sickCatchStart(sick) {
        this.sickDone = true;
        this.sickCatch = { t: 0 };
        this.stumble = 0;
        this.ensureChaser();
        this.chaser.visible = true;
        this.chaser.position.set(this.x, 0, 7);
        this.chaser.userData.side = this.lane === 2 ? -1 : 1;
        this.audio.play("whistle");
        this.speech(CHASER.name, sick.catchLine, 2600);
    }

    sickCatchStep(dt) {
        const c = this.chaser, q = this.sickCatch;
        q.t += dt;
        const k = Math.min(1, q.t / 2.6);
        c.position.z += ((7 - 6.2 * k * k) - c.position.z) * Math.min(1, dt * 6);
        c.position.x += (this.x + c.userData.side * 0.7 - c.position.x) * Math.min(1, dt * 5);
        if (c.userData.mixer) { c.rotation.y = Math.PI; c.userData.mixer.update(dt * 1.2); }
        if (k >= 1 && this.state === "playing") { this.sickCatch = null; this.gameOver("caught"); }
    }

    // ДПС бежит за спиной, пока не отстанет
    chase(dt) {
        this.stumble -= dt;
        const c = this.chaser;
        // «из принципа» Мизулина бежит на CHASE_GRUDGE.speed быстрее: держится ближе и отстаёт медленнее
        // (время погони stumbleTime то же — меняется только скорость её бега)
        const k = this.grudge ? CHASE_GRUDGE.speed : 1;
        this.runChaser(c, this.stumble > 1 ? 1.7 : 1.7 + (1 - this.stumble) * 8 / k, dt, k); // в конце отстаёт (медленнее, если «из принципа»)
        if (this.stumble <= 0) { this.stumble = 0; c.visible = this.storyChasing(); }
    }

    // старт без отсчёта: погоня выбегает прямо за спиной и в последнюю секунду отстаёт. Удар в это время —
    // и начинается настоящая погоня (hitOnce)
    introChaseStep(dt) {
        this.introChase -= dt;
        const c = this.ensureChaser();
        if (!c.visible) { c.visible = true; c.position.set(this.x, 0, 3); c.userData.side = this.lane === 2 ? -1 : 1; }
        this.runChaser(c, this.introChase > 1 ? 2 : 2 + (1 - this.introChase) * 9, dt);
        if (this.introChase <= 0) { this.introChase = 0; c.visible = false; }
    }

    // преследователь бежит за героем к отметке z за спиной; k — во сколько раз быстрее обычного
    runChaser(c, z, dt, k = 1) {
        c.position.z += (z - c.position.z) * Math.min(1, dt * 4 * k);
        c.position.x += (this.x + c.userData.side * 0.95 - c.position.x) * Math.min(1, dt * 5);
        if (c.userData.mixer) { // бежит туда же, куда герой
            c.rotation.y = Math.PI;
            c.userData.mixer.update(dt * Math.max(0.8, this.speed / 14) * k);
        } else {
            c.position.y = Math.abs(Math.sin(this.t * 11)) * 0.12;
            c.rotation.y = Math.atan2(this.camera.position.x - c.position.x, this.camera.position.z - c.position.z);
        }
    }

    // ---- баночки: тестобустер (полёт) и холин (магнит) ----
    powerUp(kind) {
        const p = POWERUPS[kind];
        this.audio.play("boost");
        tg.haptic("success");
        this.hub.toast(`${p.name}: ${p.text}`);
        if (kind === "choline") this.fx.magnet = Math.max(this.fx.magnet, p.time);
        if (kind === "testo") this.fly(p.time);
        if (kind === "ezhovik") { this.fx.ezhovik = p.time; this.fx.safe = Math.max(this.fx.safe, p.time + 0.5); this.kick(0.2, 5); } // с запасом: не влететь в препятствие на выходе из супербега
    }

    // Тестобустер: присед и толчок (TAKEOFF с), полёт в верхней точке клипа, спуск (LAND_AIR) и приземление
    // в присед (LAND_GROUND) — кадры клипа из flyClip героя. Над дорогой — дорожка USDT, полоса иногда меняется.
    fly(time) {
        const first = !this.flight;
        if (first) this.flight = { e: 0, dur: time };
        else this.flight.dur = Math.max(this.flight.dur, this.flight.e + time); // ещё баночка в полёте — дольше
        this.fx.fly = time;
        this.world.noPickups = true;
        this.pushWalls(); // стены-вопросы впереди — за точку приземления: не пролететь их и не садиться раньше времени
        if (!first) return;
        const h = POWERUPS.testo.height + 0.5;
        const len = Math.max(this.speed || 0, BALANCE.speedStart) * time;
        let lane = this.lane;
        for (let z = -12, i = 0; z > -len + 4; z -= 2.2, i++) {
            if (i && i % 8 === 0) lane = Math.max(0, Math.min(2, lane + (Math.random() < 0.5 ? -1 : 1)));
            this.world.addCoin(lane, z, h);
        }
    }

    // отодвинуть неотвеченные стены, до которых долетим в воздухе, — за место посадки (+30 м на разбег к вопросу)
    pushWalls() {
        const f = this.flight; if (!f) return;
        const air = Math.max(this.speed || 0, BALANCE.speedStart) * (f.dur - f.e + 1.4) + 30;
        for (const w of this.walls) {
            if (w.answered) continue;
            const z = w.plates[0].position.z;
            if (z < -air || z > 2) continue;
            const dz = -air - 4 - z;
            for (const o of [...w.plates, ...(w.parts || [])]) o.position.z += dz;
            this.world.clearAround(z + dz);
        }
    }

    // свайп вниз в полёте — быстрый спуск, как в сабвее. Высокие монеты дорожки опускаем: иначе висели бы над бегущим героем
    dropFlight() {
        const f = this.flight;
        if (f.drop || f.e >= f.dur) return;
        f.drop = true;
        f.dur = Math.max(f.e, FLY_TAKEOFF);
        for (const m of this.world.coins) if (m.position.z < 0 && m.userData.baseY > POWERUPS.testo.height) m.userData.baseY = 0.7;
        this.audio.play("swipe");
        tg.haptic("light");
    }

    flyStep(dt) {
        const c = CHARACTERS.find((h) => h.id === this.heroId)?.flyClip || { start: 1.05, launch: 1.33, peak: 1.83, touch: 2.33, end: 2.85 };
        const f = this.flight, H = POWERUPS.testo.height;
        const TAKEOFF = FLY_TAKEOFF, LAND_AIR = f.drop ? 0.3 : 0.6, LAND_GROUND = c.ground ?? 0.4;
        const lerp = (a, b, k) => a + (b - a) * Math.min(1, Math.max(0, k));
        const ease = (k) => k * k * (3 - 2 * k);
        f.e += dt;
        this.jumping = false;
        this.slideLeft = 0;
        if (c.loop) { // клип крутится сам (плавание): только высота — взлёт, полёт, спуск
            if (f.e < TAKEOFF) this.y = H * ease(f.e / TAKEOFF);
            else if (f.e < f.dur) this.y = H + Math.sin((f.e - TAKEOFF) * 3) * 0.12;
            else if (f.e < f.dur + LAND_AIR) { const k = (f.e - f.dur) / LAND_AIR; this.y = (f.y0 ??= this.y) * (1 - k * k); }
            else {
                this.y = 0;
                this.world.splash(this.x, 0, 24, 1.3);
                this.fx.safe = Math.max(this.fx.safe, 1.2);
                this.flight = null;
                this.clearChosen();
                this.fx.fly = 0;
                this.world.noPickups = false;
                return;
            }
            this.fx.fly = Math.max(0, f.dur + LAND_AIR - f.e);
            this.rat.userData.clipT = null;
            return;
        }
        let clipT;
        if (f.e < TAKEOFF) { // присед, толчок, набор высоты
            clipT = lerp(c.start, c.peak, f.e / TAKEOFF);
            this.y = H * ease(Math.min(1, Math.max(0, (clipT - c.launch) / (c.peak - c.launch))));
        } else if (f.e < f.dur) { // летит, чуть покачиваясь
            clipT = c.peak;
            this.y = H + Math.sin((f.e - TAKEOFF) * 3) * 0.12;
        } else if (f.e < f.dur + LAND_AIR) { // спуск: всё быстрее к земле
            const k = (f.e - f.dur) / LAND_AIR;
            clipT = lerp(c.peak, c.touch, k);
            this.y = (f.y0 ??= this.y) * (1 - k * k);
        } else if (f.e < f.dur + LAND_AIR + LAND_GROUND) { // приземлился в присед и встаёт
            if (this.y > 0) {
                this.world.splash(this.x, 0, 24, 1.3);
                this.world.ring(this.x, 0, 2.8, 0.6);
                this.camKick.dip = -0.35;
                tg.haptic("medium");
                this.fx.safe = Math.max(this.fx.safe, 1.2); // фора, чтобы не сесть на препятствие
                this.clearChosen();
            }
            this.y = 0;
            clipT = lerp(c.touch, c.end, (f.e - f.dur - LAND_AIR) / LAND_GROUND);
        } else { // дальше бежит
            this.flight = null;
            this.clearChosen();
            this.fx.fly = 0;
            this.rat.userData.clipT = null;
            this.world.noPickups = false;
            return;
        }
        this.fx.fly = Math.max(0, f.dur + LAND_AIR - f.e); // в воздухе — препятствия не страшны
        this.rat.userData.clipT = clipT;
    }

    // ---- стены-возражения -------------------------------------------------------------------
    // Вопрос текущей главы (её общая стена) — с долей WALLS.chapterWall, иначе случайный из банка, не повторяя прошлый
    spawnWall() {
        // «Ислам дует» ещё на дороге — стена позже: в порыве героя сносит с выбранной полосы. Раньше проверял только
        // порыв (и видел лишь уже стоящие стены), и стена, назначенная через 10–20 м после него, вставала прямо за Исламом
        if (this.wind) { this.nextWallAt += 40; return; }
        const pend = this.questions && !this.afterSpawned && STORIES.find((x) => x.id === this.profile.data.afterPending && x.after);
        if (pend) { // 1.4 ещё не отвечена — первой стеной этого забега
            this.afterSpawned = true; // ставим один раз за забег
            const z = -(this.nextWallAt - this.distance);
            this.nextWallAt += this.wallGap(WALLS.every[0] + Math.random() * (WALLS.every[1] - WALLS.every[0]));
            this.gorilla(pend.afterLead || pend.afterKo, false, 3600);
            return this.spawnAfterWall(pend, z);
        }
        if (this.story && !this.storyOn) return this.spawnStoryWall();
        const z = -(this.nextWallAt - this.distance);
        const [a, b] = WALLS.every;
        // старый экзамен на ~900 м убран: экзамен Инакова — часть финального боя (spawnExamWall)
        this.nextWallAt += this.wallGap(a + Math.random() * (b - a));
        const chWall = CHAPTERS[Math.min(this.profile.chapter().index, CHAPTERS.length - 1)].wall;
        const pool = QUESTIONS.filter((q) => q !== this.lastQ);
        const q = chWall && Math.random() < WALLS.chapterWall ? QUESTIONS.find((x) => x.id === chWall) : pick(pool);
        this.lastQ = q;
        const order = [0, 1, 2].sort(() => Math.random() - 0.5); // таблички перемешиваются: order[полоса] = номер ответа
        const wall = this.world.addWall(q, order.map((i) => q.a[i]), order.indexOf(0), z);
        wall.boss = 0;
        this.walls.push(wall);
        this.world.noCars = true;
        this.nextRowZ = Math.min(this.nextRowZ, z - 36); // следующий ряд — не раньше чем через 36 м после стены
    }


    preloadBoss(cfg) {
        this.bossModels ||= {};
        if (!cfg.model || cfg.id === "inspector" || this.bossModels[cfg.id] !== undefined) return;
        this.bossModels[cfg.id] = null;
        loadModel(this.world.lite ? this.world.lite(cfg.model) : cfg.model,
            (gltf) => { this.bossModels[cfg.id] = this.world.fitRig(gltf, cfg.height || 1.8); },
            () => { this.bossModels[cfg.id] = false; });
    }

    makeBossModel(cfg) {
        let m = null;
        if (cfg.id === "inspector") m = this.world.makeChaser();
        else if (this.bossModels?.[cfg.id]) m = this.world.rig(this.bossModels[cfg.id], cfg.clip || "run", { boss: true });
        if (!m) { // модели нет или не загрузилась — плашка с портретом
            const tex = new THREE.TextureLoader().load(cfg.portrait || BOSS.portrait);
            tex.encoding = THREE.sRGBEncoding; // three.js r149: colorSpace появился только в r152 — иначе портрет блёклый
            m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, fog: false }));
            m.scale.set(2.2, 2.2, 1);
            m.position.y = 1.5;
            m.userData.placeholder = true;
            const g = new THREE.Group();
            g.add(m);
            const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.3, 40), new THREE.MeshBasicMaterial({ color: 0xe3343a, fog: false }));
            ring.position.y = 1.5;
            g.add(ring);
            m = g;
            m.userData.placeholder = true;
        } else m.rotation.y = Math.PI; // лицом к герою (модели смотрят по ходу бега)
        m.position.set(this.world.lanes[1], 0, -16);
        this.scene.add(m);
        return m;
    }

    startBossFight(i) {
        const cfg = CHAPTER_BOSSES[i];
        this.bossCalm = null;
        this.bossFight = { i, cfg, got: 0, phase: 0, t: 0, next: 1.6, lane: 1, sway: 0, warns: [], model: this.makeBossModel(cfg) };
        if (cfg.final) this.boss = { ok: 0, fail: 0, n: 0 };
        $("bh-ph").style.backgroundImage = `url(${cfg.portrait || BOSS.portrait})`;
        $("bh-name").textContent = cfg.final ? `Финал · ${cfg.name}` : `Босс главы ${i + 1} · ${cfg.name}`;
        this.bossLine(cfg.intro);
        this.bossProgress();
        $("boss-hud").hidden = false;
        this.audio.play("boost");
        tg.haptic("warning");
    }

    bossLine(text) { $("bh-line").textContent = `«${text}»`; }
    bossProgress() {
        const f = this.bossFight;
        $("bh-bar").style.width = `${Math.min(100, (f.got / f.cfg.need) * 100)}%`;
        $("bh-count").textContent = `Козыри ${f.got}/${f.cfg.need}` + (this.boss && this.questions ? ` · экзамен ${this.boss.ok}/${BOSS.pass}` : "");
    }

    bossThrow() {
        const f = this.bossFight, cfg = f.cfg, v = cfg.vary || [];
        f.next = cfg.every[Math.min(f.phase, cfg.every.length - 1)];
        const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
        const n = v.includes("double") && f.phase >= 1 && Math.random() < 0.55 ? 2 : 1; // никогда все три
        const hit = lanes.slice(0, n), safe = lanes[n];
        f.lane = hit[0];
        for (const lane of hit) {
            const el = document.createElement("div");
            el.className = "lane-warn";
            el.style.left = `${(lane / 3) * 100}%`;
            $("hud").appendChild(el);
            const warn = v.includes("fake") ? 0.5 + Math.random() * 0.8 : BOSS_FIGHT.warn;
            f.warns.push({ lane, t: warn, el });
        }
        // козырь на безопасной полосе — чуть дальше броска
        this.world.addCoin(safe, BOSS_FIGHT.throwZ - 4, 0.9, true);
        const c = this.world.coins[this.world.coins.length - 1];
        c.userData.trump = true;
        c.scale.multiplyScalar(1.5);
    }

    bossTrump(c) {
        const f = this.bossFight;
        c.visible = false;
        if (!f) return;
        f.got++;
        this.audio.play("coin");
        tg.haptic("light");
        const third = Math.ceil(f.cfg.need / 3);
        const phase = Math.min(2, Math.floor(f.got / third));
        if (phase !== f.phase) {
            f.phase = phase;
            this.bossLine(f.cfg.rounds?.[phase] || f.cfg.mid);
        }
        this.bossProgress();
        const examOk = !f.cfg.final || !this.questions || (this.boss && this.boss.n >= 3 && !this.walls.length);
        if (f.got >= f.cfg.need && examOk) this.winBoss();
    }

    // экзамен Инакова в финальном бою: стена с вопросом по типу клиента — по возможности на тот тип,
    // на котором игрок чаще ошибается (сценарий v2: Инаков проверяет «проседающее»), без повторов за бой
    spawnExamWall() {
        if (!this.bossFight || !this.boss || this.boss.n >= 3 || this.walls.length) return;
        this.boss.n++;
        const asked = (this.boss.asked ||= new Set()), weak = this.profile.weakType();
        let pool = QUESTIONS.filter((x) => x.type !== "common" && x !== this.lastQ && !asked.has(x));
        if (weak && pool.some((x) => x.type === weak)) pool = pool.filter((x) => x.type === weak);
        const q = pick(pool);
        asked.add(q);
        this.lastQ = q;
        const order = [0, 1, 2].sort(() => Math.random() - 0.5);
        const wall = this.world.addWall(q, order.map((i) => q.a[i]), order.indexOf(0), -60);
        wall.boss = this.boss.n;
        this.walls.push(wall);
        this.bossLine(this.bossFight.cfg.rounds[this.boss.n - 1]);
    }

    examWallDone() {
        const f = this.bossFight, b = this.boss;
        if (!f || !b) return;
        this.bossProgress();
        if (b.n < 3) return;
        if (b.ok >= BOSS.pass) { if (f.got >= f.cfg.need) this.winBoss(); else this.hub.toast("Экзамен сдан — добери козыри!"); }
        else { // не сдал: Инаков ждёт в следующем забеге
            this.hub.toast(`${f.cfg.name}: «${f.cfg.lose}»`);
            this.endBossFight();
            this.resumeAfterBoss();
        }
    }

    endBossFight(silent = false) {
        const f = this.bossFight;
        if (f) {
            if (f.model) {
                this.scene.remove(f.model);
                disposeObject3D(f.model, { keepShared: true });
            }
            for (const w of f.warns) w.el.remove();
        }
        this.bossFight = null;
        this.boss = null;
        const hud = document.getElementById("boss-hud");
        if (hud) hud.hidden = true;
        if (!silent) document.querySelectorAll(".lane-warn").forEach((e) => e.remove());
    }

    resumeAfterBoss() {
        this.nextWallAt = this.distance + 150;
        this.nextWindAt = this.distance + 220;
        this.nextRowZ = Math.min(this.nextRowZ, -30);
    }

    winBoss() {
        const f = this.bossFight;
        const cfg = f.cfg, i = f.i;
        this.endBossFight();
        const reward = BOSS_FIGHT.reward[i] || 0;
        this.usdt += reward;
        const done = this.profile.beatBoss();
        this.runChapter = done;
        this.audio.play("record");
        tg.haptic("success");
        this.resumeAfterBoss();
        // стоп-кадр: победа, кодовая фраза (только с вопросами), вопрос сделки
        this.state = "deal";
        const ch = CHAPTERS[i];
        // награда — в подписи: в заголовке с ней было 4 строки
        $("deal-label").textContent = `${cfg.final ? "Финал пройден" : `Глава ${i + 1} «${ch.name}» пройдена`} · +${fmt(reward)} золота`;
        $("deal-title").textContent = `${cfg.name} ${cfg.she ? "побеждена" : "побеждён"}`;
        $("deal-text").textContent = `«${cfg.win}»`;
        $("deal-phrase").innerHTML = this.questions ? `<span class="label">Кодовая фраза для менеджера</span><b>${ch.phrase}</b>` : "";
        const ans = $("deal-ans");
        ans.innerHTML = "";
        const btn = $("btn-deal");
        btn.textContent = "Бежать дальше";
        btn.onclick = () => this.closeDeal();
        if (cfg.final && this.questions) {
            const b = document.createElement("button");
            b.className = "btn"; b.textContent = "Забрать разбор →";
            b.onclick = () => this.hub.razbor();
            ans.appendChild(b);
        }
        if (this.questions) { // вопрос сделки: верно — бонус, неверно — без штрафа
            const q = pick(QUESTIONS);
            const lab = document.createElement("p");
            lab.className = "sheet-sub"; lab.textContent = `Вопрос сделки: ${q.q}`;
            ans.appendChild(lab);
            const bonus = Math.round(reward / 2);
            [0, 1, 2].sort(() => Math.random() - 0.5).forEach((k) => {
                const b = document.createElement("button");
                b.className = "btn"; b.textContent = q.a[k];
                b.onclick = () => {
                    if (ans.dataset.done) return;
                    ans.dataset.done = "1";
                    b.classList.add(k === 0 ? "ok" : "bad");
                    if (k === 0) { this.usdt += bonus; this.hub.toast(`Сделка! +${fmt(bonus)} золота`); }
                    else this.hub.toast("Мимо — без штрафа");
                };
                ans.appendChild(b);
            });
            delete ans.dataset.done;
        }
        $("deal").hidden = false;
    }

    closeDeal() {
        $("deal").hidden = true;
        if (this.state === "deal") this.state = "playing";
    }

    // режим без вопросов: арки профита вместо стен — золотая полоса даёт больше, мимо — без удара
    spawnArch() {
        if (this.wind) { this.nextWallAt += 40; return; } // как у стен: арка не встаёт за Исламом, пока он дует
        const z = -(this.nextWallAt - this.distance);
        const [a, b] = ARCHES.every;
        this.nextWallAt += this.wallGap(a + Math.random() * (b - a));
        const gold = Math.floor(Math.random() * 3);
        const q = { q: "Профит", type: "arch", a: [] };
        const answers = [0, 1, 2].map((l) => (l === gold ? `+${ARCHES.reward[2]} золота` : `+${ARCHES.reward[0]} золота`));
        const wall = this.world.addWall(q, answers, gold, z);
        wall.arch = true;
        wall.boss = 0;
        this.walls.push(wall);
        this.world.noCars = true;
        this.nextRowZ = Math.min(this.nextRowZ, z - 16);
    }

    // Сюжет: вопросы в забеге, выбор пути и решение на остановке.
    recordStoryStart(id) {
        if (!prize.online || this.freeBoss) return;
        const entry = bossEntry(this.profile, id);
        if (!entry.started) {
            entry.started = true;
            this.profile.save();
        }
        this.syncBossRewards();
    }

    resumePrizeSync() {
        if (!prize.online) return;
        const d = this.profile.data;
        if (this.storyDone && (["pending", "retry", "waitingRewards"].includes(d.placeClaim) ||
            (d.placeClaim === "unverified" && needsBossSync(d)))) {
            return this.checkPrizePlace();
        }
        return this.syncBossRewards();
    }

    syncBossRewards() {
        if (this.bossDelivery) return this.bossDelivery;
        if (!prize.online || !needsBossSync(this.profile.data)) return;
        clearTimeout(this.bossRetryTimer);
        this.bossDelivery = (async () => {
            await this.profile.ready;
            let result;
            do {
                result = await deliverBossRewards(this.profile, prize, STORIES, () => {
                    this.hub.render();
                    this.updateChapterReward?.();
                });
            } while (result?.ok && needsBossSync(this.profile.data));
            return result;
        })().then(result => {
            if (result?.ok) {
                this.bossRetryDelay = 0;
            } else if (navigator.onLine && result?.status !== 401) {
                // Сервер определяет допустимое время события. При недоступной сети ждём события online.
                this.bossRetryDelay = Math.min(60000, (this.bossRetryDelay || 2500) * 2);
                const wait = Math.max(1000, result?.retryAfterMs || this.bossRetryDelay);
                this.bossRetryTimer = setTimeout(() => this.resumePrizeSync(), wait);
            }
            return result;
        }).finally(() => {
            this.bossDelivery = null;
        });
        return this.bossDelivery;
    }

    // флаги наград с сервера: что уже выдано на этот Telegram ID; повтор неудавшихся по сети запросов
    async syncRewards() {
        if (!this.profile) return;
        await this.profile.ready; // раньше шёл по таймеру через 1,5 с и мог записать награды в профиль до загрузки из облака
        const r = await prize.rewards();
        const d = this.profile.data; // облачная загрузка могла заменить объект профиля
        if (!r?.rewards) return;
        for (const k of Object.keys(r.rewards)) {
            const [kind, id] = k.split(":");
            if (kind === "boss") {
                // Свою незакрытую выдачу восстанавливаем из квитанции вместе с суммой.
                if (!d.bossSync?.[id]?.won) (d.bossPaid ||= {})[id] = 1;
            } else (d.quiz ||= {})[id] = 1;
        }
        for (const k of d.rewardRetry?.splice(0) || []) {
            if (k.startsWith("boss:")) continue; // исторический неидентифицируемый платёж не проводим второй раз
            const g = await prize.reward(k);
            if (g.granted) this.profile.gift(g.amount);
        }
        this.profile.save();
    }

    // сюжет босса идёт, когда игрок дошёл до его главы; до тех пор — обычные забеги
    get story() {
        if (this.freeBoss) return this.freeBoss; // бой свободного забега идёт по рельсам сюжетного, но прогресс сюжета не трогает
        if (!this.questions) return null; // свободный забег — без глав, боссов и драк: только результат на рейтинг
        // Незаконченные прохождения старой версии продолжаются с эфира.
        return STORIES[0];
    }

    // Карточки в настройках открывают отдельный просмотр без участия игрового профиля.
    testFight(i) {
        const st = STORIES[i];
        if (!st || this.state !== "menu") return;
        this.state = "storyroute";
        const exit = () => {
            if (this.state !== "storyroute") return;
            this.closeStoryRoute();
            this.state = "menu";
            this.show("menu");
            if (this.hub.current !== "settings") this.hub.tab("settings");
            else tg.backButton(() => this.hub.back());
            $("view-settings").querySelector(`[data-fight="${i}"]`)?.focus({ preventScroll: true });
        };
        this.disposeStoryRoute = showStoryRoute(this, st.id, exit, { preview: true, onExit: exit });
    }

    // Повтор сбрасывает сюжет. В Telegram начисления и неподтверждённые победы принадлежат аккаунту.
    resetStory() {
        const d = this.profile.data;
        Object.assign(d, { story: 0, beaten: 0, earned: 0, quiz: {}, mizBeaten: false, badges: {}, exam: false });
        if (!prize.online) { delete d.bossPaid; delete d.bossSync; }
        this.placeRequest = null;
        clearTimeout(this.placeRetryTimer);
        this.placeRetryCount = 0;
        for (const k of ["storyBoss", "storyRouteDraft", "storyRoutes", "afterPending", "anketa", "anketaOpen", "place", "left", "placeClaim"]) delete d[k];
        delete d.storyIntros;
        delete d.phoneSceneSeen;
        delete d.introSeen;
        delete d.chapterScenes;
        this.profile.save();
        this.renderMenu();
    }

    // Следующий босс, пока его глава не открыта: кто, в какой главе и сколько ещё заработать (USDT за все забеги, не очки)
    nextBoss() {
        if (!this.questions) return null;
        const s = STORIES[this.profile.data.story || 0];
        if (!s || this.story) return null;
        const need = Math.max(0, CHAPTERS[(s.chapter || 1) - 2]?.goal - this.profile.data.earned) || 0;
        const name = FIGHTERS[s.opponent].name;
        return { s, name, need, text: `Дальше — глава ${s.chapter}, «${CHAPTERS[s.chapter - 1].name}». Заработай ещё ${fmt(need)} золота за забеги — очки не в счёт.` };
    }

    // Мизулина побеждена — дальше бегает «из принципа»
    get grudge() { return !!this.profile.data.mizBeaten; }

    // глава 1 до боя: Мизулина бежит следом
    storyChasing() { const s = this.story; return !!(s?.chase && this.questions && !this.storyOn && !this.chaseMission?.active && this.state === "playing" && !this.profile.data.mizBeaten && this.runTime >= (this.chaseLate || 0)); }

    storyList(s = this.story) { return [...s.questions, ...(s.practice ? [s.practice] : [])]; }

    charges(s = this.story) { const done = this.profile.data.quiz || {}; return s ? s.questions.filter((q) => done[q.id]).length : 0; }

    spawnStoryWall() {
        const s = this.story, list = this.storyList(s);
        if (this.storyQ >= list.length) { this.nextWallAt += this.wallGap(200); return; } // все таблички главы позади — дальше бой
        const q = list[this.storyQ++], at = this.nextWallAt;
        this.nextWallAt += this.wallGap(WALLS.every[0] + Math.random() * (WALLS.every[1] - WALLS.every[0]));
        if (q.input) { this.pendingInput = { q, at }; return; } // число вводим с клавиатуры — без табличек на полосах
        const z = -(at - this.distance);
        const order = q.a.map((_, i) => i).sort(() => Math.random() - 0.5); // варианты перемешиваются
        const wall = this.world.addWall({ ...q, type: q === s.practice ? "practice" : s.type }, order.map((i) => q.a[i]), order.indexOf(0), z);
        wall.story = q;
        wall.storyOf = s;
        wall.boss = 0;
        this.walls.push(wall);
        this.world.noCars = true;
        this.nextRowZ = Math.min(this.nextRowZ, z - 36);
    }

    // ответ на табличку главы: ok — верно; null — проскочил мимо
    storyAnswer(q, ok, s = this.story) {
        const d = this.profile.data;
        // У кордона расчёт читают, пока дорога уже свободна. Реплики погони его не перебивают.
        const reviewAtCordon = s.chapter === 2 && q === s.questions.at(-1) && ok !== null;
        if (reviewAtCordon) this.cordonReview = { text: q.explain, correct: ok };
        if (ok !== null && q.explain) this.lastRoadReply = { text: q.explain, at: this.runTime };
        if (q === s.after && ok && d.afterPending === s.id) { delete d.afterPending; this.profile.save(); } // 1.4 висит до верного ответа
        if (ok) {
            this.storyOk++;
            const first = q !== s.practice && !(d.quiz ||= {})[q.id]; // 1.4 после боя — тоже с наградой
            if (first) {
                d.quiz[q.id] = 1;
                if (prize.online) { // награду выдаёт сервер один раз на Telegram ID
                    // сервер не настроен или недоступен (не 200) — начисляем сами, как раньше: игрок не теряет награду
                    prize.reward(`sign:${q.id}`).then((r) => { if (r.granted) this.profile.earn(r.amount); else if (r.status !== 200) this.profile.earn(s.answerUsdt); });
                } else this.usdt += s.answerUsdt;
                this.profile.save();
            }
            const n = this.charges(s), post = q === s.after;
            this.hub.toast(q === s.practice ? "Верно! Впереди выбор маршрута" : first && post ? `Бонус главы ${s.chapter} · +${fmt(s.answerUsdt)} золота` : first ? `Верно! +${fmt(s.answerUsdt)} золота · ${n} из ${s.questions.length} верных ответов`
                : "Верно! Уже засчитано — это тренировка");
            if (!reviewAtCordon && (q.explain || q.ok)) this.gorilla(q.explain || q.ok, true);
            if (q.line) setTimeout(() => this.speech(q.line[0], q.line[1], 2800, false, FIGHTERS.pavel.portrait), 1200);
            this.audio.play("boost");
            tg.haptic("success");
        } else {
            if (ok === false) this.hub.toast(`Верный ответ — ${q.a?.[0] ?? q.input}`);
            if (!reviewAtCordon) this.gorilla(ok === null ? (q === s.after ? "Пропустил вопрос у станции. Попробуй ещё раз в следующем забеге." : "Табличка пропущена. За этот ответ — 0 золота.") : (q.explain || q.err));
            tg.haptic("error");
        }
    }

    // реплика Гориллы поверх забега/боя
    gorilla(text, good = false, ms = 4200) { this.speech("Горилла", text, ms, good); }

    // реплика персонажа (Горилла, Мизулина, Спиди) — плашка сверху
    // карточка вопроса / ветра / вентилятора на экране — реплики ждут, чтобы не лезть поверх
    cardUp() { return ["wall-q", "wind-q", "vent-q"].some((id) => $(id) && !$(id).hidden); }

    // реплики в очереди: показываются, когда карточка ушла (устаревшие через 9 с — пропадают)
    speechTick() {
        const el = $("gorilla");
        if (this.cardUp()) {
            if (!el.hidden && !el.classList.contains("out")) { // карточка появилась поверх реплики — реплику убираем и показываем после
                if (this.speechNow) this.speechQ = [...(this.speechQ || []), { ...this.speechNow, at: performance.now() }];
                clearTimeout(this.gorillaT);
                el.classList.add("out");
                this.gorillaT = setTimeout(() => { el.hidden = true; el.classList.remove("out"); }, 400);
            }
            return;
        }
        if (!this.speechQ?.length || (!el.hidden && !el.classList.contains("out"))) return;
        const now = performance.now();
        this.speechQ = this.speechQ.filter((q) => now - q.at < 9000);
        const q = this.speechQ.shift();
        if (q) this.speech(...q.args);
    }

    speech(who, text, ms = 3200, good = false, face = null) {
        const el = $("gorilla");
        if (this.state === "playing" && this.cardUp()) { // поверх карточки не говорим — ждём, пока её уберут
            (this.speechQ ||= []).push({ args: [who, text, ms, good, face], at: performance.now() });
            return;
        }
        this.speechNow = { args: [who, text, ms, good, face] };
        ms = ms * 1.35 + 600; // висит подольше: успеть прочитать на бегу (плюс время на появление)
        // По плейтесту: «когда концентрируешься, не до текста». Пока реплика на экране (первые TALK_CALM с), новые ряды
        // не ставятся — читать можно, не уворачиваясь. Уже стоящие на дороге не убираем: раньше реплика удаляла всё на
        // 60 м вперёд, и после удара (Мизулина/Малахов сразу говорят) преграды впереди пропадали на глазах.
        // В бою с боссом не трогаем: там препятствия бросает босс
        if ((this.state === "playing" || this.state === "countdown") && !this.bossFight) {
            const calm = Math.min(TALK_CALM, ms / 1000);
            this.talkCalm = Math.max(this.talkCalm || 0, calm);
        }
        el.classList.remove("out");
        $("g-text").textContent = text;
        $("g-who").textContent = who;
        const kind = who === "Горилла" ? "gorilla" : who === CHASER.name || who === CHASERS.malakhov.name ? "miz" : "hero"; // преследователи — в одном стиле
        el.dataset.who = kind;
        // лицо: Мизулина — её портрет, герой — портрет выбранного героя
        const own = Object.values(CHASERS).find((c) => c.name === who); // свой преследователь (Малахов) — его портрет
        const url = face || own?.portrait || (kind === "miz" ? FIGHTERS.mizulina.portrait : kind === "hero" ? CHARACTERS.find((c) => c.id === this.heroId)?.portrait || FIGHTERS.mouse.portrait
            : CHARACTERS.find((c) => c.id === "gorilla")?.portrait || ""); // Горилла — её портрет (раньше эмодзи)
        $("g-face").style.setProperty("--face", url ? `url("${new URL(url, location.href).href}")` : "none"); // путь в переменной CSS считается от файла стилей — даём полный
        // где лицо на портрете (по высоте): у Спиди — ниже середины карточки, у отрендеренных боссов — сверху
        $("g-face").style.setProperty("--fy", own?.faceY && url === own.portrait ? own.faceY : /speedy/.test(url) ? "62%" : /pavel/.test(url) ? "15%" : /gorilla/.test(url) ? "43%" : "18%");
        for (const n of [$("g-face"), el.querySelector(".t-bubble")]) { n.style.animation = "none"; void n.offsetWidth; n.style.animation = ""; }
        el.classList.toggle("ok", good);
        el.hidden = false;
        clearTimeout(this.gorillaT);
        this.gorillaT = setTimeout(() => { this.speechNow = null; el.classList.add("out"); this.gorillaT = setTimeout(() => { el.hidden = true; el.classList.remove("out"); }, 550); }, ms); // уходит плавно
    }

    // табличка с вводом числа: забег замирает, ответ — с клавиатуры (пробелы и «₽» не считаются)
    openInput(q) {
        this.pendingInput = null;
        this.state = "quiz";
        const s = this.story;
        $("qi-label").textContent = `${s.name} · ${CLIENT_TYPES[s.type].name}`;
        $("qi-q").textContent = q.q;
        $("qi-unit").textContent = q.unit || "";
        const inp = $("qi-val");
        inp.value = "";
        $("quiz-input").hidden = false;
        setTimeout(() => inp.focus(), 250);
        const done = () => {
            const v = parseAnswer(inp.value);
            if (!inp.value.trim()) return;
            $("quiz-input").hidden = true;
            inp.blur();
            this.storyAnswer(q, v === q.input);
            if (v !== q.input) this.hub.toast(`Правильно: ${fmt(q.input)} ${q.unit || ""}`.trim());
            this.state = "playing";
            this.clock.getDelta();
        };
        $("btn-qi").onclick = done;
        inp.onkeydown = (e) => { if (e.key === "Enter") done(); };
    }

    storyHit() {} // старый счётчик квоты; засчитывание — в storyAnswer

    watchStory() {
        const s = this.story;
        if (!s || this.storyOn || this.chaseMission?.active || this.scannerMission?.active || this.state !== "playing" || this.flight) return;
        if (this.pendingInput && this.distance >= this.pendingInput.at - 12) return this.openInput(this.pendingInput.q);
        const ready = this.questions ? this.storyQ >= this.storyList(s).length && !this.walls.length && !this.pendingInput : this.distance >= (s.noqDistance || 450);
        if (ready) this.enterStoryRoute(s);
    }
    // декорации вступления главы едут вместе с улицей, пока не останутся за спиной
    adoptIntroStage(stage, release) { this.dropIntroStage(); this.introStage = { stage, release }; }
    dropIntroStage() { this.introStage?.release(); this.introStage = null; }

    dropStage() {
        for (const o of this.stageHidden || []) o.visible = true;
        this.stageHidden = null;
    }

    // тротуар у декорации свободен: банкомат или павильон перед входом закрывали сцену. Прячем на время сцены
    clearStageSidewalk(stage) {
        const side = stage.chapter === 1 ? 1 : stage.chapter === 3 ? -1 : 0, z = stage.root.position.z;
        if (!side) return;
        const list = [...(this.world.scenery || []), ...(this.world.swaps?.bank || []), ...(this.world.nikitas || [])], p = new THREE.Vector3();
        this.stageHidden = list.filter((o) => {
            if (!o?.visible || !o.getWorldPosition) return false;
            o.getWorldPosition(p);
            return p.x * side > 3 && p.x * side < 9 && p.z - z > -10 && p.z - z < 14; // и то, что стоит между камерой и декорацией: столб перечёркивал вывеску
        });
        for (const o of this.stageHidden) o.visible = false;
    }

    enterStoryRoute(s) {
        if (!s?.chapter || this.state === "storyroute" || this.storyDone || s.id !== this.story?.id) return;
        const arriving = this.state === "playing";
        if (!arriving && s.chapter === 2) this.cordonReview = { text: s.questions.at(-1).explain };
        this.storyOn = true;
        this.chaseMission?.stop(true);
        this.state = "storyroute";
        this.profile.data.storyBoss = s.id;
        if (arriving) {
            const earned = this.usdt - this.credited.usdt;
            this.credited.usdt = this.usdt;
            if (earned) this.profile.earn(earned);
            this.submitRun();
        }
        this.profile.save();
        this.dropIntroStage();
        clearTimeout(this.gorillaT);
        for (const id of ["gorilla", "toast", "mode", "daily", "wall-q"]) $(id).hidden = true;
        document.body.classList.remove("slowmo", "hurt");
        this.audio.music("menu");
        tg.guardClose(true);
        this.disposeStoryRoute = showStoryRoute(this, s.id, result => {
            if (!this.menuFade && this.state === "storyroute" && this.profile.data.storyBoss === s.id) {
                this.completeStoryRoute(s, result);
            } else if (!this.menuFade) {
                if (result?.openScanner) {
                    this.closeStoryRoute();
                    this.startScannerPreview();
                } else {
                    this.toMenuNow();
                    if (result?.openLead) openPmbAnketa(this, { extra: "После прямого эфира на станции «Биржа»" });
                }
            }
        });
    }

    closeStoryRoute() {
        this.disposeStoryRoute?.();
        this.disposeStoryRoute = null;
    }

    // перед заставкой босса герой не встаёт как вкопанный: улица и шаг плавно гаснут, сверху — затемнение
    runoutStep(dt) {
        const r = this.runout;
        r.t += dt;
        const k = Math.min(1, r.t / RUNOUT_TIME);
        this.speed = r.speed * (1 - k * k * (3 - 2 * k));
        this.world.update(dt, this.speed * dt, this.t);
        this.phase += dt * this.speed * 0.95;
        if (this.slideLeft > 0) this.slideLeft -= dt;
        if (this.jumping) { // прыгнул в последний момент — приземляем, иначе завис бы в воздухе
            this.y = Math.max(0, this.y - dt * 5);
            this.rat.position.y = this.y;
            if (!this.y) this.jumping = false;
        }
    }

    // Свободный забег: раз за забег всплывает предложение боя со случайным усиленным боссом
    watchFreeBoss() {
        if (this.questions || this.freeBossAsked || this.runTime < this.freeBossAt || this.state !== "playing") return;
        if (this.flight || this.jumping || this.slideLeft > 0 || this.stumble > 0 || this.wind || this.heroCfg?.sick && !this.sickDone) return;
        this.freeBossAsked = true;
        const pool = FREE_BOSS.pool.filter((id) => id !== this.heroId), id = `free_${pick(pool)}`, opp = FIGHTERS[id];
        preloadModel(opp.model);
        this.state = "paused";
        tg.haptic("heavy");
        this.openFreeBossChallenge(id, opp);
    }

    openFreeBossChallenge(id, opp) {
        const name = this.bossDisplayName(opp);
        this.freeBossModal(opp, `${name} вызывает на бой`, "Бой за NSS",
            `Босс сильнее обычного. Победа — ${META.freeBoss.win} NSS (до ${META.freeBoss.perDay} наград в день). После боя забег закончится, собранное золото останется.`,
            "В бой", () => { this.freeBoss = { name: "Свободный забег", fear: "Бой за NSS", opponent: id, free: true }; this.startStoryFight(); },
            "Бежать дальше", () => { this.state = "playing"; this.fx.safe = Math.max(this.fx.safe, 1.5); this.clock.getDelta(); },
            { mode: "challenge", armMs: 360 });
    }

    bossDisplayName(opp) {
        if (opp?.she && opp.name === "Инфоцыганка") return "Наташа Инфокоуч";
        return opp?.name || "Соперник";
    }

    bossAvatarArt(opp) {
        if (opp?.she && opp.name === "Инфоцыганка") {
            return { src: "img/station/natasha_smug.jpg", pos: "center 24%" };
        }
        return { src: opp?.portrait || "", pos: "center 18%" };
    }

    previewFreeBoss(kind) {
        const map = { cop: "free_cop", mizulina: "free_mizulina", natasha: "free_mizulina", gorilla: "free_gorilla" };
        if (kind === "win" || kind === "lose") {
            const opp = FIGHTERS.free_cop;
            const win = kind === "win";
            const name = this.bossDisplayName(opp);
            return this.freeBossModal(opp, win ? `${name} повержен` : `${name} победил`,
                win ? "Победа" : "Поражение",
                win ? `+${META.freeBoss.win} NSS за победу. Собранное золото осталось у тебя.` : `«${opp.lines.lose}» Собранное золото осталось у тебя.`,
                "Новый забег", () => this.start(), "В меню", () => {},
                { mode: win ? "win" : "lose" });
        }
        const id = map[kind] || "free_cop";
        const opp = FIGHTERS[id] || FIGHTERS.free_cop;
        this.openFreeBossChallenge(id, opp);
    }

    freeBossModal(opp, title, label, text, yes, onYes, no, onNo, opts = {}) {
        const modal = $("free-boss");
        const sheet = $("fb-sheet");
        const mode = opts.mode || (label === "Победа" ? "win" : label === "Поражение" ? "lose" : "challenge");
        modal.dataset.mode = mode;

        const art = this.bossAvatarArt(opp);
        const ph = $("fb-ph");
        ph.style.backgroundImage = `url(${art.src})`;
        ph.style.backgroundPosition = art.pos;
        $("fb-label").textContent = label;
        $("fb-title").textContent = title;

        const message = document.createTextNode(text || "");
        $("fb-text").replaceChildren(message);

        const yesBtn = $("btn-fb-yes");
        const noBtn = $("btn-fb-no");
        yesBtn.textContent = yes;
        noBtn.textContent = no;

        this._fbCleanup?.();
        let closed = false;
        let armed = !opts.armMs;
        sheet.classList.toggle("is-arming", !armed);
        sheet.style.transform = "";
        sheet.style.transition = "";
        const armTimer = opts.armMs ? setTimeout(() => { armed = true; sheet.classList.remove("is-arming"); }, opts.armMs) : 0;

        const dismiss = (fn, bypassGuard = false) => {
            if (closed || (!armed && !bypassGuard)) return;
            closed = true;
            this._fbCleanup?.();
            modal.hidden = true;
            fn?.();
        };

        const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); dismiss(onNo, true); } };
        const onBackdrop = (e) => { if (e.target === modal) dismiss(onNo); };

        // Свайп вниз на мобилке быстро возвращает в забег
        let dragY0 = null, dragDy = 0;
        const onDown = (e) => {
            if (e.target.closest("button")) return;
            dragY0 = e.clientY; dragDy = 0;
            sheet.style.transition = "none";
        };
        const onMove = (e) => {
            if (dragY0 === null) return;
            dragDy = Math.max(0, e.clientY - dragY0);
            if (dragDy > 4) sheet.style.transform = `translateY(${dragDy}px)`;
        };
        const onUp = () => {
            if (dragY0 === null) return;
            dragY0 = null;
            if (dragDy > 56) {
                sheet.style.transition = "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)";
                sheet.style.transform = "translateY(110%)";
                setTimeout(() => dismiss(onNo, true), 160);
            } else {
                sheet.style.transition = "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)";
                sheet.style.transform = "";
            }
            dragDy = 0;
        };

        yesBtn.onclick = () => dismiss(onYes);
        noBtn.onclick = () => dismiss(onNo);
        modal.addEventListener("click", onBackdrop);
        window.addEventListener("keydown", onKey);
        sheet.addEventListener("pointerdown", onDown);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);

        this._fbCleanup = () => {
            clearTimeout(armTimer);
            sheet.classList.remove("is-arming");
            sheet.style.transform = "";
            sheet.style.transition = "";
            modal.removeEventListener("click", onBackdrop);
            window.removeEventListener("keydown", onKey);
            sheet.removeEventListener("pointerdown", onDown);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            this._fbCleanup = null;
        };

        modal.hidden = false;
        return message;
    }

    // Итог боя свободного забега: забег окончен, глава и награды сюжета не меняются
    endFreeBoss(win, s) {
        const opp = FIGHTERS[s.opponent], runId = this.cardRunId || (this.localRunId ||= Date.now().toString(36));
        const name = this.bossDisplayName(opp);
        tg.haptic(win ? "success" : "error");
        if (win) this.audio.play("boost");
        this.state = "menu";
        this.audio.music("menu");
        this.resetRun();
        this.renderMenu();
        this.show("menu");
        const show = (text) => this.freeBossModal(opp, win ? `${name} ${opp.she ? "повержена" : "повержен"}` : `${name} ${opp.she ? "победила" : "победил"}`,
            win ? "Победа" : "Поражение", text, "Новый забег", () => this.start(), "В меню", () => {},
            { mode: win ? "win" : "lose" });
        if (!win) return show(`«${opp.lines.lose}» Собранное золото осталось у тебя.`);
        const message = show("Победа засчитана. Проверяем награду за бой…");
        metaApi.bossWin(runId).then((r) => {
            if (r?.meta) { this.hub.meta = r.meta; if (this.state === "menu") this.hub.render(); }
            if (r?.status !== 200) message.textContent = "Бой выигран. Размер награды подтвердить не удалось.";
            else message.textContent = r.nss ? `+${r.nss} NSS за победу.` : "Бой выигран. Дополнительных NSS за этот бой нет.";
        }).catch(() => { message.textContent = "Бой выигран. Размер награды подтвердить не удалось."; });
    }

    async startStoryFight(afterCatch) {
        const s = this.freeBoss;
        if (!s) return;
        const opp = FIGHTERS[s.opponent], run = this.runId;
        // ушли в меню (или начали новый забег), пока шла заставка, — бой не начинаем
        const gone = () => this.runId !== run || this.state !== "bossintro";
        for (const id of [heroFighter(this.heroId), s.opponent]) preloadModel(FIGHTERS[id]?.model); // если ещё не скачаны — пока идёт заставка
        this.storyOn = true;
        this.state = "bossintro";
        tg.haptic("heavy");
        this.audio.play("record");
        $("bs-ph").style.backgroundImage = `url(${opp.portrait})`;
        for (const [k, v] of [["--bh", opp.splash?.h], ["--fx", opp.splash?.fx], ["--fy", opp.splash?.fy]]) $("bs-ph").style[v == null ? "removeProperty" : "setProperty"](k, v); // кадр портрета у каждого босса свой
        const hero = FIGHTERS[heroFighter(this.heroId)]; // в бой — тот, за кого бежишь
        $("bs-hero").style.backgroundImage = `url(${hero.portrait})`;
        $("bs-name").textContent = opp.name;
        $("bs-hero-name").textContent = hero.name;
        $("bs-label").textContent = s.name.includes(s.fear) ? s.name : `${s.name} · ${s.fear}`; // в главе 3 страх уже в названии
        $("bs-quote").textContent = `«${s.before?.boss || opp.lines.intro}»`;
        if (!afterCatch) { // после захвата Мизулиной экран уже тёмный
            this.runout = { t: 0, speed: this.speed };
            await wait(RUNOUT_TIME * 500);
            if (!gone()) $("fade").classList.add("on");
            await wait(RUNOUT_TIME * 500);
            this.runout = null;
            if (gone()) { $("fade").classList.remove("on"); return; }
            setTimeout(() => $("fade").classList.remove("on"), 120);
        }
        const splash = $("boss-splash");
        splash.classList.remove("out");
        $("toast").hidden = true; // уведомления забега («Серия 5!») — не поверх заставки
        splash.hidden = false;
        $("hud").hidden = true;
        setTimeout(() => this.audio.play("crash"), 560); // удар «VS»
        await wait(2400);
        if (gone()) { splash.hidden = true; return; }
        this.showFightLoad(hero, opp, s);
        splash.classList.add("out");
        await wait(450);
        splash.hidden = true;
        if (gone()) { $("f-load").hidden = true; return; }
        // улица пустая: без препятствий, монет, погони и карточек — только бойцы
        this.world.clear();
        this.walls = [];
        this.wind = null;
        this.world.blowWind?.(null);
        if (this.chaser) this.chaser.visible = false;
        this.stumble = 0;
        this.rat.visible = false;
        for (const id of ["wall-q", "wind-q", "wind-hint", "mode"]) if ($(id)) $(id).hidden = true; // и окно «Режим забега» — не поверх боя
        try {
            const { Fight } = await import("./fight.js");
            if (gone() || this.freeBoss !== s) return;
            this.state = "fight";
            this.frameMeter.reset();
            this.clock.getDelta();
            this.fight = new Fight(this, { hero: heroFighter(this.heroId), opponent: s.opponent,
                onEnd: win => this.endStoryFight(win) });
        } catch (e) { // бой не собрался (битая модель, нет WebGL-ресурсов) — не оставляем игрока на пустой улице без HUD
            console.error("[fight] не запустился", e);
            this.fight?.dispose?.();
            this.abortFight();
        }
    }

    // экран загрузки боя — сразу под уходящей заставкой «БОСС»: под ним чистится улица, ставится камера и грузятся бойцы.
    // Снимает его сам бой (Fight.ready), когда уже нарисован; подсказка — как драться (у экзамена — про вопросы)
    showFightLoad(hero, opp, s) {
        $("fl-hero").style.backgroundImage = `url(${hero.portrait})`;
        $("fl-opp").style.backgroundImage = `url(${opp.portrait})`;
        $("fl-title").textContent = s.exam ? "Готовим экзамен…" : "Готовим бой…";
        $("f-load-sub").textContent = "Бойцы выходят на ринг";
        $("fl-tip").textContent = s.exam ? "Верный ответ — удар по Инакову, ошибка — его удар. Семь верных — экзамен сдан."
            : pick(["Тап по голове или корпусу — удар рукой, по ногам — удар ногой.", "Загорелась красная надпись «ЗАМАХ» — жми БЛОК или УКЛОН.",
                "Супер копится от ударов — жми, когда кнопка засветится золотом.", "Удар чуть раньше времени не пропадёт — бой его запомнит."]);
        const el = $("f-load");
        el.classList.remove("out");
        el.hidden = false;
    }

    // бой не загрузился или не собрался — в меню без поражения: заработанное в забеге — в кошелёк, сюжет и заряды на месте,
    // следующий забег главы снова приведёт к боссу
    abortFight() {
        this.submitRun();
        this.fight = null;
        $("f-load").hidden = true;
        this.storyOn = false;
        this.rat.visible = true;
        const du = this.usdt - this.credited.usdt;
        this.credited = { usdt: this.usdt };
        if (du) this.profile.earn(du);
        tg.guardClose(false);
        this.state = "menu";
        this.audio.music("menu");
        this.resetRun();
        this.renderMenu();
        this.show("menu");
        this.hub.toast("Бой не загрузился — попробуй ещё раз из забега");
    }

    // Глава 1 пройдена: герой доходит до станции «Обмен», у входа ждёт Горилла (ролик один раз, декорации — StoryStage)
    async playArrival() {
        const d = this.profile.data;
        if ((d.chapterScenes || {}).arrival) return;
        const key = this.heroId === "gorilla" ? "arrivalSolo" : "arrival"; // за Гориллу — встречать некому
        this.state = "storyintro";
        this.rat.position.set(0, 0, 0);
        this.rat.rotation.set(0, 0, 0);
        this.show("hud"); $("hud").hidden = true;
        const stage = new StoryStage(this.scene, key, 0, this.storyModelLoader);
        await this.underFade(async () => { for (let i = 0; i < 120 && !stage.ready; i++) await wait(50); this.initTextures(stage.root); });
        if (this.state !== "storyintro") { stage.dispose(); return; }
        await new Promise(resolve => { this.chapterScene = new ChapterScene(this, this.story || STORIES[0], resolve, stage, key); });
        this.chapterScene = null;
        (d.chapterScenes ||= {}).arrival = true;
        this.profile.save();
    }

    // Знакомство после главы игрок открывает отдельной кнопкой.
    askAnketa(then) {
        const d = this.profile.data;
        if (this.questions && (!d.anketa || d.anketaOpen)) return this.showAnketa(GORILLA.anketa, then, "Знакомство", "Пропустить и начать главу");
        then?.();
    }

    async endStoryFight(win) {
        const s = this.freeBoss;
        if (!s) return;
        this.submitRun();
        this.fight = null;
        this.rat.visible = true;
        const du = this.usdt - this.credited.usdt; // заработанное в забеге — в кошелёк в любом случае
        this.credited = { usdt: this.usdt };
        if (du) this.profile.earn(du);
        tg.guardClose(false);
        return this.endFreeBoss(win, s);
    }

    async completeStoryRoute(s, result) {
        const d = this.profile.data;
        const branch = STORY_ROUTES[s.id]?.routes.find(option => option.id === result?.route);
        const choice = branch?.choices.find(option => option.id === result?.outcome);
        if (!choice?.success || this.state !== "storyroute" || d.exam || (s.id !== 1 && d.story !== s.chapter - 1)) {
            if (this.state === "storyroute") {
                if (result?.openScanner) {
                    this.closeStoryRoute();
                    this.startScannerPreview();
                } else {
                    this.toMenuNow();
                    if (result?.openLead) openPmbAnketa(this, { extra: "После прямого эфира на станции «Биржа»" });
                }
            }
            return;
        }
        if (!result.inAir) this.closeStoryRoute();
        (d.storyRoutes ||= {})[s.id] = { route: branch.id, outcome: choice.id };
        delete d.storyRouteDraft;
        d.storyBoss = null;
        const singleStageTandem = s.id === 1 && branch.id === "station";
        d.story = Math.max(d.story || 0, s.chapter);
        if (s.final || singleStageTandem) d.exam = true;
        const paid = (d.bossPaid ||= {})[s.id]; // награда за босса — только за первую победу
        if (prize.online) {
            const entry = bossEntry(this.profile, s.id);
            Object.assign(entry, { started: true, won: true });
            if (singleStageTandem) entry.air = true;
            if ((s.final || singleStageTandem) && !d.place && d.placeClaim !== "soldOut") d.placeClaim = "waitingRewards";
        } else if (!paid) {
            this.profile.creditBoss(s.id, s.reward.usdt);
        }
        if (s.badge) (d.badges ||= {})[s.badge] = 1;
        if (s.after && !singleStageTandem && !d.quiz?.[s.after.id]) d.afterPending = s.id;
        if (s.chase || singleStageTandem) d.mizBeaten = true;
        if (CHAPTERS[this.profile.chapter().index]?.boss === s.opponent) this.profile.beatBoss();
        this.profile.save();
        const bossReward = this.syncBossRewards();
        tg.haptic("success");
        this.audio.play("boost");
        if (singleStageTandem) {
            this.checkPrizePlace(bossReward);
            if (result.inAir) {
                this.renderPrizePlace();
                return;
            }
        }
        this.audio.music("menu");
        this.resetRun();
        if (singleStageTandem) {
            if (result?.openScanner) {
                this.startScannerPreview();
                return;
            }
            this.state = "menu";
            this.renderMenu();
            this.show("menu");
            if (result?.openLead) {
                openPmbAnketa(this, { extra: "После прямого эфира на станции «Биржа»" });
            } else {
                this.hub?.toast?.("Вводный сюжет пройден — открыты свободные забеги и бусты");
            }
            return;
        }
        if (s.id === 1) await this.playArrival();
        this.state = "menu";
        this.renderMenu();
        this.show("menu");
        if (s.final) return this.showFinal(bossReward);
        $("sw-ph").style.backgroundImage = `url(${FIGHTERS[s.opponent].portrait})`;
        $("sw-label").textContent = `${s.name} пройдена`;
        $("sw-title").textContent = branch.label;
        this.updateChapterReward = () => {
            const credited = this.profile.data.bossPaid?.[s.id];
            $("sw-text").textContent = choice.outcome + (paid ? "" : credited ? ` Награда за главу: +${fmt(s.reward.usdt)} золота.`
                : ` Награда ${fmt(s.reward.usdt)} золота ожидает подтверждения сервера.`);
        };
        this.updateChapterReward();
        const next = STORIES[this.profile.data.story];
        $("sw-next").textContent = next ? `${next.name}: ${next.title}` : "";
        $("sw-next-text").textContent = next ? `${next.fear}. Пройди маршрут и выбери, как поступить.` : "";
        $("btn-razbor").textContent = `Начать главу ${next.chapter}`;
        $("btn-razbor").onclick = () => { $("story-win").hidden = true; this.start(); };
        const meet = $("btn-sw-meet");
        meet.hidden = !!d.anketa && !d.anketaOpen;
        meet.onclick = () => { $("story-win").hidden = true; this.askAnketa(() => this.start()); };
        $("btn-sw-menu").onclick = () => { $("story-win").hidden = true; };
        $("story-win").hidden = false;
    }


    // табличка «после боя» (1.4): ставится сразу после победы, а если забег оборвался до ответа — первой в следующем
    spawnAfterWall(s, z) {
        const q = s.after;
        const order = q.a.map((_, i) => i).sort(() => Math.random() - 0.5);
        const wall = this.world.addWall({ ...q, type: s.type }, order.map((i) => q.a[i]), order.indexOf(0), z);
        wall.story = q; wall.storyOf = s; wall.boss = 0;
        this.walls.push(wall);
        this.world.noCars = true;
        this.nextRowZ = Math.min(this.nextRowZ, z - 36);
    }

    checkPrizePlace(victoryRecorded) {
        const d = this.profile.data;
        if (this.placeRequest || !this.storyDone || !prize.online || d.place || d.placeClaim === "soldOut") return this.placeRequest;
        clearTimeout(this.placeRetryTimer);
        // Пока сервер записывает победу, другие входы в финал и Сюжет ждут тот же запрос.
        const request = Promise.resolve(victoryRecorded ?? this.syncBossRewards()).then(() => {
            if (this.placeRequest !== request || !this.storyDone) return;
            if (needsBossSync(this.profile.data)) return { waitingRewards: true };
            return prize.claim();
        }).catch(() => null).then(result => {
            if (this.placeRequest !== request) return; // сброс сезона во время запроса
            this.placeRequest = null;
            if (!this.storyDone) return;
            const profile = this.profile.data;
            if (profile.place > 0) { this.renderPrizePlace(); return; } // пришло из облака во время запроса
            if (Number.isInteger(result?.place) && result.place > 0) {
                profile.place = result.place;
                profile.left = Number.isInteger(result.total) && Number.isInteger(result.taken)
                    ? Math.max(0, result.total - result.taken) : result.left;
                delete profile.placeClaim;
            } else if (result?.waitingRewards) profile.placeClaim = "waitingRewards";
            else if (result?.soldOut === true) profile.placeClaim = "soldOut";
            else if (result?.status === 403 && result.error === "chain") profile.placeClaim = "unverified";
            else {
                profile.placeClaim = "retry";
                const temporary = !result?.status || result.status >= 500 || result.status === 429;
                const attempt = this.placeRetryCount || 0;
                if (temporary && navigator.onLine && attempt < 3) {
                    this.placeRetryCount = attempt + 1;
                    this.placeRetryTimer = setTimeout(() => this.resumePrizeSync(), [10000, 30000, 60000][attempt]);
                }
            }
            if (profile.place || profile.placeClaim === "soldOut") this.placeRetryCount = 0;
            this.profile.save();
            this.renderPrizePlace();
        });
        this.placeRequest = request;
        d.placeClaim = "pending";
        this.profile.save();
        this.renderPrizePlace();
        return request;
    }

    renderPrizePlace() {
        const { place, left, placeClaim } = this.profile.data;
        const confirmed = place > 0 && place <= GORILLA.top;
        const soldOut = placeClaim === "soldOut" || place > GORILLA.top;
        let text;
        if (confirmed) text = `Твоё место в первой сотне — №${place}.`;
        else if (soldOut) text = "Все призовые места заняты.";
        else if (!prize.online) text = "Проверка места в первой сотне доступна в Telegram.";
        else if (!navigator.onLine) text = "Эфир пройден. Проверим место, когда вернётся связь.";
        else if (needsBossSync(this.profile.data)) text = "Подтверждаем победу и проверяем место…";
        else if (this.placeRequest) text = "Проверяем твоё место в первой сотне…";
        else if (placeClaim === "unverified") text = "Сервер ещё не подтвердил финал эфира.";
        else if (placeClaim === "retry") text = "Сейчас не удалось проверить место.";
        else text = "Узнай, вошёл ли ты в первую сотню.";

        const frame = $("chapter-activity");
        if (frame && this.storyDone) {
            frame.contentWindow?.postMessage({ type: "station-prize", text, confirmed, leadPaid: !!this.hub.meta?.leadPaid }, location.origin);
        }
        if (this.storyDone) $("tile-chap-sub").textContent = confirmed ? `Место №${place} в первой сотне` : "Эфир завершён";
        if (!$("final").hidden) {
            $("fn-ph").querySelector("b").hidden = !confirmed;
            const retryHint = placeClaim === "retry" || placeClaim === "unverified";
            const remaining = Number.isInteger(left) ? ` Свободных мест на момент проверки: ${left} из ${GORILLA.top}.` : "";
            $("fn-text").textContent = confirmed ? GORILLA.final.replace("{place}", place) + remaining
                : text + (retryHint ? " Проверить место ещё раз можно в разделе «Сюжет»." : "");
        }
        const status = $("chapter-place-status"), button = $("chapter-place-btn");
        if (status) status.textContent = text;
        if (button) {
            button.hidden = confirmed || soldOut || !prize.online;
            button.disabled = !!this.placeRequest;
        }
    }

    async showFinal(victoryRecorded) {
        $("fn-ph").style.backgroundImage = `url(${FIGHTERS.pavel.portrait})`;
        $("fn-title").textContent = "Эфир с Павлом завершён";
        $("btn-fn").textContent = "Записаться на созвон";
        $("btn-fn").onclick = () => {
            const place = this.profile.data.place;
            this.hub.razbor(`Завершил эфир с Павлом${place ? `, место №${place}` : ""}.`);
        };
        // сюжет пройден навсегда: дальше в меню только забег на рекорд
        $("btn-fn-menu").onclick = () => { $("final").hidden = true; this.renderMenu(); };
        $("final").hidden = false;
        this.renderPrizePlace();
        return this.checkPrizePlace(victoryRecorded);
    }

    // Анкета предзаписи 1-в-1 как на pmb-anketa.ru (для основной анкеты GORILLA.anketa);
    // для прочих коротких опросов остаётся компактная карточка #anketa
    showAnketa(list, then, title = "Анкета", skipLabel = "Вернуться к заданиям") {
        const d = this.profile.data, box = $("ak-a");
        const main = list === GORILLA.anketa;
        if (main) {
            openPmbAnketa(this, {
                extra: title && title !== "Анкета" ? title : "",
                onDone: () => then?.(),
            });
            return;
        }
        const skip = $("btn-ak-skip");
        let nextQuestion;
        const close = completed => {
            if ($("anketa").hidden) return;
            clearTimeout(nextQuestion);
            delete box.dataset.busy;
            $("anketa").hidden = true;
            if (completed && main) {
                d.anketaOpen = false;
                this.profile.save();
                this.hub.task("anketa");
            }
            then?.();
        };
        skip.textContent = skipLabel;
        skip.hidden = !main;
        skip.onclick = () => close(false);
        // закрыл игру посреди анкеты — продолжаем с первого вопроса без ответа
        let i = main && d.anketaOpen ? Math.max(0, list.findIndex((q) => !d.anketa?.[q.id])) : 0;
        const step = () => {
            if (i >= list.length) return close(true);
            skip.disabled = false;
            const q = list[i];
            $("ak-step").textContent = list.length > 1 ? `${title} · ${i + 1} из ${list.length}` : title;
            // прогресс — сегменты по шагам (у одного вопроса не нужен)
            $("ak-prog").innerHTML = list.length > 1 ? list.map((_, k) => `<i class="${k < i ? "done" : k === i ? "on" : ""}"></i>`).join("") : "";
            $("ak-q").textContent = q.q;
            $("ak-note").textContent = main ? "Ответы сохранятся в игре. Если запишешься на разбор, они войдут в заявку менеджеру." : "";
            box.innerHTML = "";
            // короткие ответы — сеткой 2×2, длинные — столбиком; у каждого буква A–D
            box.classList.toggle("grid", q.a.length === 4 && q.a.every((a) => a.length <= 16));
            q.a.forEach((a, k) => {
                const b = document.createElement("button");
                b.className = "ob-a";
                b.append(Object.assign(document.createElement("i"), { textContent: "ABCD"[k] || "" }), Object.assign(document.createElement("span"), { textContent: a }));
                b.onclick = () => {
                    if (box.dataset.busy) return;
                    box.dataset.busy = "1"; // выбор подсвечивается на миг, потом следующий вопрос
                    skip.disabled = true;
                    b.classList.add("pick");
                    (d.anketa ||= {})[q.id] = a;
                    if (main && i < list.length - 1) { d.anketaOpen = true; this.profile.save(); }
                    nextQuestion = setTimeout(() => { delete box.dataset.busy; i++; step(); }, 180);
                };
                box.append(b);
            });
            const card = $("anketa").querySelector(".ob-card");
            card.classList.remove("ob-next"); void card.offsetWidth; if (i) card.classList.add("ob-next"); // следующий вопрос «въезжает»
        };
        $("anketa").hidden = false;
        step();
    }

    // ---- задержание (поймала погоня) ----------------------------------------------------------
    startArrest() {
        const c = this.chaser;
        if (CatchScene.can(this.rat, c)) { // схватила за ногу и трясёт; есть скелет у обоих — иначе сцена задержания
            const ck = c.userData.chaserKey, gltf = (ck ? this.world.chaserModels?.[ck] : this.world.chaserModel)?.gltf;
            const find = (n) => gltf?.animations.find((x) => x.name === n);
            this.arrest = { t: 0, c, scene: new CatchScene(this, c, { run: find(this.chaserCfg(ck).run), stand: find(this.chaserCfg(ck).arrest) || find("idle") }, this.catchCoin?.isObject3D ? this.catchCoin : null) };
            document.body.classList.add("arresting");
            tg.haptic("heavy");
            return;
        }
        this.arrest = { t: 0, c, side: c.userData.side || 1, from: c.position.clone(), arrived: false };
        $("arrest").hidden = false;
        document.body.classList.add("arresting");
        tg.haptic("heavy");
    }

    arrestStep(dt) {
        const a = this.arrest, c = a.c, mixer = c.userData.mixer;
        a.t += dt;
        if (a.scene) return a.scene.update(dt);
        // подбегает и встаёт сбоку у пояса героя, лицом к нему
        const k = Math.min(1, a.t / 0.7), e = k * (2 - k);
        c.position.x = a.from.x + (this.x + a.side * 0.75 - a.from.x) * e;
        c.position.z = a.from.z + (-0.35 - a.from.z) * e;
        c.position.y = 0;
        c.rotation.y = Math.atan2(this.x - c.position.x, -0.5 - c.position.z);
        if (k >= 1 && !a.arrived) {
            // встала — «выписывает протокол» (клип CHASER.arrest, без него — замирает в шаге)
            a.arrived = true;
            this.audio.play("whistle");
            const ck = c.userData.chaserKey, model = ck ? this.world.chaserModels?.[ck] : this.world.chaserModel;
            const clip = model?.gltf.animations.find((x) => x.name === this.chaserCfg(ck).arrest);
            if (clip) {
                const act = mixer.clipAction(clip);
                act.reset().setLoop(THREE.LoopOnce, 1);
                act.clampWhenFinished = true;
                for (const other of mixer._actions) if (other !== act) other.fadeOut(0.2);
                act.fadeIn(0.2).play();
                a.act = act;
            } else mixer.timeScale = 0;
        }
        mixer.update(dt * (a.arrived ? 1 : 1.3));
    }

    endArrest() {
        this.audio.stop("busted"); // новый забег, меню, апелляция — сирена прошлого не доигрывает поверх
        if (!this.arrest) return;
        this.arrest.scene?.dispose();
        const { c, act } = this.arrest, m = c.userData.mixer;
        if (m) {
            m.timeScale = 1;
            if (act) { act.stop(); for (const other of m._actions) if (other !== act) other.reset().setEffectiveWeight(1).play(); }
        }
        c.visible = false;
        this.arrest = null;
        $("arrest").hidden = true;
        document.body.classList.remove("arresting");
    }

    // ---- умение героя ---------------------------------------------------------------------
    renderSkill() {
        const s = HERO_SKILLS[this.heroId], b = $("btn-skill");
        b.hidden = !s;
        if (!s) return;
        // умение героя — такая же кнопка, как бусты: портрет героя, название, «1» — раз за забег
        $("sk-img").src = CHARACTERS.find((c) => c.id === this.heroId)?.portrait || "";
        $("sk-name").textContent = s.name;
        $("sk-left").textContent = this.skillUsed ? "0" : "1";
        b.title = s.text;
        b.disabled = this.skillUsed;
    }

    useSkill() {
        const s = HERO_SKILLS[this.heroId];
        if (!s || this.skillUsed || this.state !== "playing") return;
        this.skillUsed = true;
        if (s.kind === "turbo") { this.fx.turbo = s.time; this.fx.safe = Math.max(this.fx.safe, s.time); }
        if (s.kind === "magnet") this.fx.magnet = Math.max(this.fx.magnet, s.time);
        if (s.kind === "x2") this.boostLeft = Math.max(this.boostLeft, s.time);
        if (s.kind === "ram") this.ram = s.charges;
        if (s.kind === "dive") { this.diving = s.time; this.fx.safe = Math.max(this.fx.safe, s.time + 0.3); this.showDiveBin(); }
        this.hub.toast(`${s.name}: ${s.text}`);
        this.audio.play("boost");
        tg.haptic("heavy");
        this.kick(0.2, 6);
        $("btn-skill").classList.add("fire");
        setTimeout(() => $("btn-skill").classList.remove("fire"), 600);
        this.renderSkill();
    }

    // ---- Никита Енот ---------------------------------------------------------------------
    // бак грузим и собираем заранее: загрузка прямо в момент нажатия подвешивала кадр на пару секунд, а герой уже был скрыт
    loadDiveBin() {
        if (this.diveBin || this.diveBinLoading) return;
        this.diveBinLoading = true;
        loadModel(this.world.lite("models/obj/ride_bin.glb?v=1"), (gltf) => {
            const m = gltf.scene, k = 1.05 / (new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).y || 1);
            m.scale.setScalar(k);
            this.diveBin = new THREE.Group().add(m);
            this.diveBin.visible = false;
            this.scene.add(this.diveBin);
            this.world.warmQueue.push(this.diveBin.clone());
            if (this.diving) this.showDiveBin();
        }, () => { this.diveBinLoading = false; });
    }

    showDiveBin() {
        if (!this.diveBin) return this.loadDiveBin(); // ещё не готов: герой виден, пока бак не появится
        this.diveBin.position.set(this.x, this.y, 0);
        this.diveBin.visible = true;
        this.binDuck = 1;
    }

    // Никита едет на баке: поза на костях поверх клипа бега, сидит на крышке, ноги болтаются спереди, руками держится за края
    rideBin() {
        const bin = this.diveBin, rat = this.rat;
        if (!bin?.visible) return;
        const bones = this.rideBones ||= (() => { const b = {}; rat.traverse((o) => { if (o.isBone) b[o.name.replace(/^mixamorig:?/, "")] = o; }); return b; })();
        const V = (x, y, z) => this.rideV.set(x, y, z), kick = Math.sin(this.t * 11) * 0.22;
        this.rideV ||= new THREE.Vector3();
        // ноги: бёдра вперёд, голени вниз, болтаются в противофазе (вперёд — к −Z, туда же смотрит герой)
        for (const [side, sg, ph] of [["Left", -1, 0], ["Right", 1, Math.PI]]) {
            const swing = Math.sin(this.t * 11 + ph) * 0.3;
            if (bones[side + "UpLeg"] && bones[side + "Leg"]) aimBone(bones[side + "UpLeg"], bones[side + "Leg"], V(sg * 0.28, -0.08, -1));
            if (bones[side + "Leg"] && bones[side + "Foot"]) aimBone(bones[side + "Leg"], bones[side + "Foot"], V(sg * 0.1, -1, -0.25 + swing));
            // руки держатся за края бака, на ходу чуть подрагивают
            if (bones[side + "Arm"] && bones[side + "ForeArm"]) aimBone(bones[side + "Arm"], bones[side + "ForeArm"], V(sg * 0.55, -0.8, -0.1));
            if (bones[side + "ForeArm"] && bones[side + "Hand"]) aimBone(bones[side + "ForeArm"], bones[side + "Hand"], V(sg * 0.25, -0.95, -0.3 + kick * 0.1));
        }
        rat.updateMatrixWorld(true);
        // таз ставим на кромку бака: высота бака с учётом прыжка, тряски и приседа
        const hips = bones.Hips;
        if (hips) {
            // подкат: прячется в бак и выныривает обратно, бак при этом приседает
            this.rideHide = (this.rideHide || 0) + ((this.slideLeft > 0 ? 1 : 0) - (this.rideHide || 0)) * Math.min(1, (this.dtS || 0.016) * 16);
            const top = bin.position.y + DIVE_TOP * bin.scale.y - this.rideHide * 1.1;
            rat.position.y += top - hips.getWorldPosition(this.rideV).y;
            rat.visible = this.rideHide < 0.2; // сразу: ноги свисают перед баком и иначе торчали бы из него
        }
        rat.position.z = -0.1;
        rat.rotation.z += bin.rotation.z;
    }

    // нырок: что впереди на своей полосе в ближайшие 0,2 с — низкая преграда (top: бак, капот, тележка) или блокировка
    diveAhead() {
        const reach = Math.max(this.speed, 1) * 0.2;
        for (const o of this.world.obstacles) {
            const d = o.userData, half = d.halfZ || 0, gap = -o.position.z - half;
            if (d.type === "decor" || d.type === "answer" || Math.abs(o.position.x - this.x) > 0.8 || gap < -half || gap > reach) continue;
            if (d.top) return "top";
            if (d.type === "barrier") return "barrier";
        }
        return null;
    }

    // тихий прыжок бака через низкую преграду: без звука, вибрации и рывка камеры — игрок ничего не нажимал
    hop() {
        this.jumping = true;
        this.slideLeft = 0;
        this.vy = BALANCE.jumpPower;
        this.squash = { t: 0, up: 1 };
    }

    endDive(reward) {
        if (!this.diving && !reward) { if (this.diveBin) this.diveBin.visible = false; return; }
        this.diving = 0;
        if (this.diveBin) this.diveBin.visible = false;
        this.rideHide = 0;
        if (this.rat) { this.rat.visible = true; this.rat.position.z = 0; }
        if (!reward) return;
        const s = HERO_SKILLS.nikita;
        this.usdt += s.usdt;
        this.world.splash(this.x, 0, 20, 1.2);
        this.kick(0.25, 5);
        this.audio.play("chest");
        tg.haptic("success");
        this.hub.toast(`Вылетел из бака: +${s.usdt} золота`);
    }

    renderBag() {
        const el = $("bag");
        if (!el) return;
        el.hidden = !this.perk.trash;
        const n = this.bag || 0, can = this.perk.trash && n >= NIKITA_BAG.min, btn = $("btn-bag");
        el.querySelector("i").style.transform = `scaleX(${n / NIKITA_BAG.max})`;
        el.querySelector("b").textContent = `${n}/${NIKITA_BAG.max}`;
        $("bag-info").textContent = `${can ? `риск ${Math.round(bagRisk(n) * 100)}%` : ""}${this.tomatoes ? ` 🍅${this.tomatoes}` : ""}`;
        btn.hidden = !can;
        if (can) $("bag-loot").textContent = `+${bagLoot(n)}`;
    }

    // бросок кожуры назад: Никита на бегу оборачивается и кидает её через плечо, кожура летит дугой, преследователь поскальзывается
    throwPeel() {
        if (!this.perk.trash || this.state !== "playing" || this.peelFly || this.diving || !(this.peels > 0)) return;
        if (this.stumble <= 0) return void this.hub.toast("Погони нет — кожуру лучше приберечь");
        this.peels--;
        this.peelFly = { t: 0, held: true }; // до замаха в руке (peelHand ставит throwPose)
        this.peelHand = null;
        this.throwT = NIKITA_PEEL.throwTime;
        const m = this.world.trashModels?.banana;
        if (m) { // в руке банан с дороги великоват — чуть меньше
            this.peelMesh = m.clone();
            this.peelMesh.scale.multiplyScalar(0.7);
            this.scene.add(this.peelMesh);
            this.peelMesh.position.set(this.x, this.y + 1.1, 0);
        }
        this.audio.play("swipe");
        tg.haptic("medium");
        this.renderPeel();
    }

    peelStep(dt) {
        const T = NIKITA_PEEL.throwTime;
        if (this.throwT > 0) this.throwT -= dt;
        // ноги бегут вперёд — всё тело доворачивается чуть-чуть, к погоне оборачивается корпус (throwPose)
        this.peelTurn = this.throwT > 0 ? -Math.sin(Math.PI * (1 - this.throwT / T)) * 0.3 : 0;
        const f = this.peelFly;
        if (!f) return;
        const hand = this.peelHand;
        if (f.held) {
            if (this.peelMesh && hand) this.peelMesh.position.copy(hand);
            if (this.throwT > 0 && 1 - this.throwT / T < NIKITA_PEEL.release) return;
            f.held = false; // отпустил: дальше дуга от руки к преследователю
            f.x = hand ? hand.x : this.x; f.y = hand ? hand.y : this.y + 1.1; f.z = hand ? hand.z : 0;
        }
        f.t += dt;
        const k = Math.min(1, f.t / NIKITA_PEEL.flight), c = this.chaser, to = c?.visible ? c.position : null;
        if (this.peelMesh) {
            this.peelMesh.position.set(f.x + ((to?.x ?? f.x) - f.x) * k, f.y * (1 - k) + Math.sin(Math.PI * k) * 1.2, f.z + ((to?.z ?? 2) - f.z) * k);
            this.peelMesh.rotation.set(this.t * 12, this.t * 9, 0);
        }
        if (k < 1) return;
        this.dropPeel();
        if (this.stumble > 0) { // как конец погони: отстаёт за последнюю секунду отсчёта и исчезает
            this.stumble = Math.min(this.stumble, 1);
            if (c) this.world.splash(c.position.x, 2, 14, 1);
            this.audio.play("crash");
            tg.haptic("success");
            this.hub.toast(`${this.chaserCfg().name} поскользнулась на кожуре и отстала!`);
        }
    }

    dropPeel() {
        this.peelFly = null;
        if (this.peelMesh) { this.scene.remove(this.peelMesh); this.peelMesh = null; }
    }

    stopPeel() {
        this.dropPeel();
        this.rat.rotation.y -= this.peelTurn || 0;
        this.throwT = this.peelTurn = 0;
    }

    // поза броска поверх клипа бега (своего клипа броска у Никиты нет): после микшера доворачиваем корпус и голову
    // к погоне, а правую руку ставим по направлениям PEEL_ARM — ноги при этом продолжают бежать
    throwPose() {
        const u = this.rat.userData, T = NIKITA_PEEL.throwTime, p = 1 - this.throwT / T;
        if (!(this.throwT > 0) || this.state !== "playing" || !u.mixer || this.slideLeft > 0) return;
        if (u.throwBones?.mixer !== u.mixer) { // модель героя сменилась — кости заново
            const by = {};
            this.rat.traverse((o) => { if (o.isBone) by[o.name.replace(/^mixamorig:?/, "")] = o; });
            u.throwBones = { mixer: u.mixer, spine: ["Spine", "Spine1", "Spine2"].map((n) => by[n]).filter(Boolean), head: by.Head, arm: by.RightArm, fore: by.RightForeArm, hand: by.RightHand };
        }
        const b = u.throwBones;
        if (!b.arm || !b.fore || !b.hand) return;
        const v = (this.throwTmp ||= { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), up: new THREE.Vector3(), q: new THREE.Quaternion(), r: new THREE.Quaternion(), p: new THREE.Quaternion(), t: new THREE.Quaternion() });
        const ease = (from, to, x) => { const k = Math.min(1, Math.max(0, (x - from) / (to - from))); return k * k * (3 - 2 * k); };
        const w = ease(0, 0.25, p) * (1 - ease(0.7, 1, p)); // вход в позу и обратно в бег — без рывка
        this.rat.updateMatrixWorld(true);
        const rq = this.rat.getWorldQuaternion(v.r);
        const turn = (bone, q) => { // мировой поворот q вокруг основания кости: локальный = P⁻¹·q·P·локальный
            bone.parent.getWorldQuaternion(v.p);
            bone.quaternion.premultiply(v.t.copy(v.p).invert().multiply(q).multiply(v.p));
            bone.updateMatrixWorld(true);
        };
        v.up.set(0, 1, 0).applyQuaternion(rq);
        for (const s of b.spine) turn(s, v.q.setFromAxisAngle(v.up, PEEL_TWIST * w / b.spine.length));
        if (b.head) turn(b.head, v.q.setFromAxisAngle(v.up, PEEL_LOOK * w));
        // направление руки по ключам PEEL_ARM (между ключами — плавно), с весом w от позы бега
        let i = 0;
        while (i < PEEL_ARM.length - 2 && p > PEEL_ARM[i + 1][0]) i++;
        const [p0, u0, f0] = PEEL_ARM[i], [p1, u1, f1] = PEEL_ARM[i + 1], k = ease(p0, p1, p);
        const aim = (bone, child, d0, d1) => {
            const from = child.getWorldPosition(v.a).sub(bone.getWorldPosition(v.b)).normalize();
            const to = v.c.fromArray(d0).lerp(v.d.fromArray(d1), k).normalize().applyQuaternion(rq).multiplyScalar(w).addScaledVector(from, 1 - w).normalize();
            turn(bone, v.q.setFromUnitVectors(from, to));
        };
        aim(b.arm, b.fore, u0, u1);
        aim(b.fore, b.hand, f0, f1);
        // кожура в ладони: чуть дальше запястья по предплечью; ставим сразу, иначе на замахе отстаёт от руки на кадр
        const hand = b.hand.getWorldPosition(this.peelHand ||= new THREE.Vector3());
        hand.addScaledVector(b.fore.getWorldPosition(v.a).sub(hand).normalize(), -0.08);
        if (this.peelFly?.held && this.peelMesh) this.peelMesh.position.copy(hand);
    }

    renderPeel() {
        const b = $("btn-peel");
        if (!b) return;
        b.hidden = !this.perk.trash;
        $("peel-left").textContent = this.peels || 0;
        b.disabled = !(this.peels > 0);
    }

    // какая буква следующая: data.word — сколько букв собрано подряд по всем словам LETTERS.words
    letterSpot() {
        let n = (this.profile.data.word || 0) % LETTERS.words.join("").length;
        for (const word of LETTERS.words) {
            if (n < word.length) return { word, i: n };
            n -= word.length;
        }
    }

    // буква слова: прогресс копится между забегами, собрал слово — награда сразу в кошелёк (не в очки забега:
    // рейтинг считает USDT забега, и награда за слово сломала бы сравнение), дальше — следующее слово
    pickLetter(c) {
        const { word, i } = this.letterSpot(), n = i + 1, done = n >= word.length;
        this.profile.data.word = ((this.profile.data.word || 0) + 1) % LETTERS.words.join("").length;
        if (done) this.profile.gift(LETTERS.reward); // подарок, как ежедневная награда: в прогресс глав не идёт; сохраняет сам
        else this.profile.save();
        this.world.flash(c.position, true);
        this.audio.play(done ? "record" : "boost");
        tg.haptic(done ? "success" : "medium");
        this.showWord(word, n, done);
    }

    // плашка со словом над дорогой: собранные буквы горят, новая — с подскоком; через пару секунд прячется
    showWord(word, n, done) {
        const el = $("word");
        el.innerHTML = [...word].map((ch, i) => `<i class="${i < n ? "on" : ""}${i === n - 1 ? " new" : ""}">${ch}</i>`).join("")
            + `<b>${done ? `Слово собрано · +${fmt(LETTERS.reward)} золота` : `Буква ${n} из ${word.length}`}</b>`;
        el.classList.toggle("done", !!done);
        el.hidden = false;
        clearTimeout(this.wordT);
        this.wordT = setTimeout(() => { el.hidden = true; }, done ? 4200 : 2600);
    }

    // ---- приколы героев (HERO_QUIRKS) ----
    dealBonus() {
        const q = this.quirk;
        if (!q.dealEvery || this.wallStreak % q.dealEvery) return;
        this.usdt += q.deal;
        this.audio.play("chest");
        this.hub.toast(`Сделка закрыта! +${q.deal} золота`);
    }

    get quirk() { return HERO_QUIRKS[this.heroId] || {}; }

    renderQuirk() {
        const q = this.quirk, b = $("btn-quirk");
        b.hidden = !q.btn;
        if (!q.btn) return;
        $("q-emoji").textContent = q.emoji;
        $("q-name").textContent = q.btn;
        b.classList.toggle("long", q.btn.length > 9);
        $("q-left").textContent = q.coins && !this.quirkLeft ? `${this.rageCoins || 0}/${q.coins}` : this.quirkLeft || 0;
        b.disabled = !(this.quirkLeft > 0) || !!this.invest;
    }

    useQuirk() {
        const q = this.quirk;
        if (!q.btn || this.state !== "playing" || !(this.quirkLeft > 0) || this.invest) return;
        if (this.heroId === "islam") {
            this.fx.gale = q.time;
            this.fx.safe = Math.max(this.fx.safe, q.time + 0.3);
            this.kick(0.3, 7);
            this.hub.toast("ВОЗДУХАНСТВО!");
        } else if (this.heroId === "sasha") {
            if (this.usdt < q.cost) return this.hub.toast(`На братву нужно ${q.cost} золота`);
            this.usdt -= q.cost;
            this.sendBrigade();
            this.hub.toast("Братва едет!");
        } else if (this.heroId === "gorilla") {
            this.fx.rage = q.time;
            this.fx.safe = Math.max(this.fx.safe, q.time + 0.3);
            this.hub.toast("ЯРОСТЬ!");
        } else if (this.heroId === "tovarus") {
            const sum = Math.min(q.max, Math.floor(this.usdt * q.share));
            if (sum < q.min) return this.hub.toast(`Вложить можно от ${Math.ceil(q.min / q.share)} золота`);
            this.usdt -= sum;
            this.invest = { sum, t: q.wait };
            this.hub.toast(`Вложил ${sum} золота. Ждём ${q.wait} с`);
        }
        this.quirkLeft--;
        this.audio.play("boost");
        tg.haptic("heavy");
        this.renderQuirk();
    }

    // сдутое и снесённое улетает в сторону и вверх, кувыркаясь. back — вернуть после (инспекторы у дороги стоят на кольце улицы)
    blow(o, { back = false, done = null, power = 1 } = {}) {
        if (o.userData.blown) return;
        o.userData.blown = true;
        const side = o.position.x >= this.x ? 1 : -1;
        (this.blownList ||= []).push({ o, t: 0, back, done, vx: side * (8 + Math.random() * 5) * power, vy: (6 + Math.random() * 4) * power, sx: 4 + Math.random() * 6, sz: side * (4 + Math.random() * 6),
            from: [o.position.x, o.position.y, o.rotation.x, o.rotation.z] });
        if (o.userData.type && !back && !done) o.userData.type = "decor";
    }

    blownStep(dt) {
        const list = this.blownList;
        for (let i = (list?.length || 0) - 1; i >= 0; i--) {
            const b = list[i], o = b.o;
            if (b.t > 1.1) { // улетело: инспектор ждёт, пока улица унесёт его за спину, и встаёт на место
                if (o.position.z < 10) continue;
                o.position.x = b.from[0]; o.position.y = b.from[1]; o.rotation.x = b.from[2]; o.rotation.z = b.from[3];
                o.visible = true; o.userData.blown = false;
                list.splice(i, 1);
                continue;
            }
            b.t += dt;
            b.vy -= 14 * dt;
            o.position.x += b.vx * dt;
            o.position.y += b.vy * dt;
            o.rotation.x += b.sx * dt;
            o.rotation.z += b.sz * dt;
            if (b.t <= 1.1) continue;
            o.visible = false;
            b.done?.();
            if (!b.back) { o.userData.blown = false; list.splice(i, 1); }
        }
    }

    // Воздуханство Ислама: всё и все впереди и у дороги улетают, в лицо дороге бьёт поток воздуха
    galeStep(dt) {
        if (!(this.fx.gale > 0)) return;
        const reach = this.quirk.reach, inReach = (z) => z > -reach && z < 3;
        for (const o of this.world.obstacles) {
            const t = o.userData.type;
            if (t !== "decor" && t !== "answer" && !o.userData.blown && inReach(o.position.z)) this.blow(o);
        }
        for (const o of this.world.officers || []) if (o.visible && inReach(o.position.z)) this.blow(o, { back: true });
        for (const p of this.hecklers?.pool || []) if (p.userData.active && !p.userData.blown && inReach(p.position.z)) this.blow(p, { done: () => { p.userData.blown = false; this.hecklers.hide(p); } });
        if ((this.stumble > 0 || this.introChase > 0) && this.chaser?.visible) { // Мизулина улетает последней: погоня окончена
            const c = this.chaser;
            this.stumble = 0;
            this.introChase = 0;
            this.blow(c, { done: () => { c.userData.blown = false; c.visible = false; c.position.y = 0; c.rotation.set(0, Math.PI, 0); } });
            this.hub.toast(`${this.chaserCfg().name} сдуло!`);
        }
        if (!this.vapePuffs) {
            const mat = new THREE.SpriteMaterial({ map: this.world.glowTex, color: 0xd9dcef, transparent: true, depthWrite: false, opacity: 0 });
            this.vapePuffs = Array.from({ length: 14 }, () => { const p = new THREE.Sprite(mat.clone()); p.visible = false; p.renderOrder = 5; this.scene.add(p); return p; });
        }
        if ((this.galeEmit = (this.galeEmit || 0) - dt) <= 0) { // поток: клубы вылетают от героя вперёд
            this.galeEmit = 0.09;
            const p = this.vapePuffs.find((x) => !x.visible);
            if (p) { p.visible = true; p.position.set(this.x + (Math.random() - 0.5) * 2, this.y + 0.6 + Math.random() * 1.2, -0.5); p.userData.t = 0; p.userData.life = 0.8; }
        }
    }

    vapeStep(dt) {
        for (const p of this.vapePuffs || []) {
            if (!p.visible) continue;
            const u = p.userData;
            u.t += dt;
            p.position.z -= 22 * dt;
            p.position.x += (p.position.x - this.x) * dt;
            const k = u.t / u.life;
            p.scale.setScalar(0.8 + k * 3.2);
            p.material.opacity = 0.7 * (1 - k) * Math.min(1, u.t * 10);
            if (k >= 1) p.visible = false;
        }
    }

    // Ярость Гориллы: крупнее, красное свечение, шаги трясут камеру. Материалы не пересобираются — меняется только цвет
    rageStep(dt) {
        const on = this.fx.rage > 0;
        this.rageK = THREE.MathUtils.clamp((this.rageK || 0) + (on ? dt * 6 : -dt * 4), 0, 1);
        if (!this.rageK && !this.rageMats) return;
        if (!this.rageMats) {
            this.rageMats = [];
            this.rat.traverse((o) => { if (o.isMesh && o.material?.emissive) for (const m of [].concat(o.material)) this.rageMats.push({ m, color: m.emissive.clone(), k: m.emissiveIntensity }); });
            this.rageGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.world.glowTex, color: 0xff2a10, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
            this.rageGlow.position.y = 1;
            this.rat.add(this.rageGlow);
        }
        const pulse = 0.75 + Math.sin(this.t * 14) * 0.25;
        for (const { m, color, k } of this.rageMats) {
            m.emissive.copy(color).lerp(RAGE_RED, this.rageK);
            m.emissiveIntensity = k + (0.55 * pulse - k) * this.rageK;
        }
        this.rageGlow.scale.setScalar(3.2);
        this.rageGlow.material.opacity = 0.55 * pulse * this.rageK;
        if (on && (this.rageStepT = (this.rageStepT || 0) - dt) <= 0) { this.rageStepT = 0.34; this.camKick.shake = Math.max(this.camKick.shake, 0.12); }
        if (!this.rageK) this.rageOff();
    }

    rageOff() {
        for (const { m, color, k } of this.rageMats || []) { m.emissive.copy(color); m.emissiveIntensity = k; }
        this.rageMats = null;
        this.rageK = 0;
        if (this.rageGlow) { this.rat?.remove(this.rageGlow); this.rageGlow.material.dispose(); this.rageGlow = null; }
    }

    // кортеж Саши: машины обгоняют героя по его полосе и сносят всё на пути. Без модели — просто расчищает
    loadBrigade() {
        const q = this.quirk;
        if (!q.cars || this.brigadeModels) return;
        this.brigadeModels = q.cars.map(() => null);
        q.cars.forEach((url, i) => loadModel(url, (gltf) => {
            const m = gltf.scene, box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
            m.position.set(-c.x, -box.min.y, -c.z);
            const g = new THREE.Group().add(m), k = q.carLen / (size.z || 1);
            g.scale.set(q.carWidth / (size.x || 1), k, k);
            this.brigadeModels[i] = g;
            this.world.warmQueue.push(g.clone());
        }, () => {}));
    }

    // кортеж едет впереди по полосе героя и сносит всё, что до него дошло; пока он в деле, герой неуязвим
    sendBrigade() {
        const q = this.quirk, x = this.world.lanes[this.lane], cars = [];
        for (const [i, model] of (this.brigadeModels || []).entries()) {
            if (!model) continue;
            const c = model.clone();
            c.position.set(x, 0, 7 + i * (q.carLen + 1.5));
            c.rotation.y = Math.PI; // нос модели смотрит на камеру, а едут вперёд
            this.scene.add(c);
            cars.push(c);
        }
        this.fx.safe = Math.max(this.fx.safe, q.time + 0.3);
        this.brigadeRun = { cars, t: q.time, clock: 0, lanes: [{ t: 0, x }], vx: cars.map(() => 0) };
    }

    brigadeStep(dt) {
        const r = this.brigadeRun;
        if (!r) return;
        const q = HERO_QUIRKS.sasha, x = this.world.lanes[this.lane];
        r.t -= dt;
        r.clock += dt;
        if (r.lanes.at(-1).x !== x) r.lanes.push({ t: r.clock, x }); // куда и когда перешёл герой
        r.cars.forEach((c, i) => {
            const z = r.t > 0 ? -9 - i * (q.carLen + 2) : -120; // время вышло — кортеж уходит вперёд
            c.position.z += (z - c.position.z) * Math.min(1, dt * (r.t > 0 ? 3.5 : 1.6));
            // перестроение друг за другом: каждая машина узнаёт о новой полосе со своей задержкой и съезжает плавно, поворачивая нос
            let goal = r.lanes[0].x;
            for (const l of r.lanes) if (l.t <= r.clock - q.carDelay[i]) goal = l.x;
            const w = q.carSpring, d = c.position.x - goal, e = Math.exp(-w * dt), k = (r.vx[i] + w * d) * dt;
            c.position.x = goal + (d + k) * e;
            r.vx[i] = (r.vx[i] - w * k) * e;
            c.rotation.y = Math.PI - r.vx[i] * q.carYaw;
            c.rotation.z = r.vx[i] * q.carLean;
        });
        if (r.t > 0) { // без моделей сносим по полосе героя у самого кортежа
            const line = [...r.cars, { position: { x, z: -3 } }]; // пока машины перестраиваются, полосу героя страхует бригада: сквозь препятствия он не пробежит
            for (const o of this.world.obstacles) {
                const d = o.userData;
                if (d.type === "decor" || d.type === "answer" || d.blown) continue;
                for (const c of line) {
                    if (Math.abs(o.position.x - c.position.x) > 1.1 || o.position.z + (d.halfZ || 0.5) < c.position.z - q.carLen / 2 || o.position.z > 3) continue;
                    this.blow(o, { power: 1.2 });
                    this.world.flash(o.position.clone().setY(1.2), true);
                    this.kick(0.12, 3);
                    break;
                }
            }
        } else if (!r.cars.length || r.cars[0].position.z < -90) this.dropBrigade();
    }

    dropBrigade() {
        for (const c of this.brigadeRun?.cars || []) this.scene.remove(c);
        this.brigadeRun = null;
    }

    investStep(dt) {
        if (!this.invest || (this.invest.t -= dt) > 0) return;
        const q = this.quirk, { sum } = this.invest, win = Math.random() < q.win, back = Math.round(sum * (win ? q.up : q.down));
        this.invest = null;
        this.usdt += back;
        this.audio.play(win ? "chest" : "crash");
        this.hub.toast(win ? `Рынок вырос: +${back} золота` : `Рынок упал: вернулось ${back} золота`);
        this.renderQuirk();
    }

    // предмет в мешок. Банка — сразу немного USDT, помидор — в запас на бой, банан — кожура
    addTrash(kind) {
        if ((this.bag || 0) < NIKITA_BAG.max) this.bag = (this.bag || 0) + 1;
        if (kind === "banana") this.peels = Math.min(NIKITA_PEEL.max, (this.peels || 0) + 1);
        if (kind === "tomato") this.tomatoes = Math.min(NIKITA_BAG.tomatoes, (this.tomatoes || 0) + 1);
        if (kind === "can") this.usdt += NIKITA_BAG.can * (this.boostLeft > 0 ? 2 : 1);
    }

    pickTrash(c) {
        this.addTrash(c.userData.trash);
        this.world.flash(c.position, false);
        this.audio.play("coin");
        tg.haptic("light");
        this.renderBag();
        this.renderPeel();
    }

    // бак у дороги: пробежал по крайней полосе рядом с ним — несколько предметов разом. Каждый бак — один раз за проезд
    lootBins() {
        for (const o of this.world.nikitas || []) {
            const u = o.userData, z = o.position.z;
            if (z < -2 || z > 6) { u.looted = false; continue; }
            if (u.looted || !o.visible || z > 1.5 || this.lane !== (u.side < 0 ? 0 : 2)) continue;
            u.looted = true;
            for (let i = 0; i < NIKITA_BAG.bin; i++) this.addTrash(NIKITA_BAG.items[Math.floor(Math.random() * NIKITA_BAG.items.length)]);
            this.world.flash(o.position.clone().setY(1.2), false);
            this.audio.play("chest");
            tg.haptic("medium");
            this.hub.toast(`Бак: +${NIKITA_BAG.bin} в мешок`);
            this.renderBag();
            this.renderPeel();
        }
    }

    // сдать мешок: чем он полнее, тем больше USDT и тем выше шанс, что всё сгнило
    cashBag() {
        const n = this.bag || 0;
        if (!this.perk.trash || this.state !== "playing" || n < NIKITA_BAG.min) return;
        this.bag = 0;
        if (Math.random() < bagRisk(n)) {
            this.hecklers?.splat({ id: "tomato" });
            this.audio.play("crash");
            tg.haptic("warning");
            this.hub.toast("Фу! Мешок сгнил, всё пропало");
        } else {
            const usdt = bagLoot(n);
            this.usdt += usdt;
            this.audio.play("chest");
            tg.haptic("success");
            this.hub.toast(`Сдал мешок: +${usdt} золота`);
        }
        this.renderBag();
    }

    // телефон: муха один раз рисуется в картинку, дальше летают плоские спрайты (несколько треугольников вместо 37 тысяч)
    bakeFlies(mesh) {
        const rt = new THREE.WebGLRenderTarget(256, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
        const sc = new THREE.Scene(), m = new THREE.Mesh(mesh.geometry, mesh.material), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 10);
        sc.add(m, new THREE.AmbientLight(0xffffff, 1.4));
        const sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(1, 2, 2);
        sc.add(sun);
        m.rotation.y = 0.5;
        cam.position.set(0, 0.65, 2.4);
        cam.lookAt(0, 0.22, 0);
        const r = this.renderer, was = r.getRenderTarget(), clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
        r.setRenderTarget(rt);
        r.setClearColor(0x000000, 0);
        r.clear();
        r.render(sc, cam);
        r.setRenderTarget(was);
        r.setClearColor(clear, alpha);
        const mat = new THREE.SpriteMaterial({ map: rt.texture, transparent: true, depthWrite: false, fog: false });
        const g = new THREE.Group();
        for (let i = 0; i < FLY_COUNT; i++) { const sp = new THREE.Sprite(mat); sp.scale.setScalar(FLY_SIZE * 1.5); sp.frustumCulled = false; g.add(sp); }
        return g;
    }

    // мухи вокруг Никиты: одна сетка на всех (один вызов отрисовки)
    updateFlies() {
        const fighter = this.state === "fight" ? this.fight?.f?.[0]?.root : null; // в бою кружат вокруг бойца
        const on = !!this.perk.stink && (this.state === "fight" ? !!fighter : this.rat?.visible);
        if (!this.flies) {
            if (!on) this.audio.buzz(false);
            if (!on || this.fliesLoading) return;
            this.fliesLoading = true;
            loadModel("models/obj/fly.glb?v=4", (gltf) => {
                let mesh = null;
                gltf.scene.traverse((o) => { if (!mesh && o.isMesh) mesh = o; });
                if (!mesh) return;
                this.flies = this.mobile ? this.bakeFlies(mesh) : new THREE.InstancedMesh(mesh.geometry, mesh.material, FLY_COUNT);
                this.flies.frustumCulled = false;
                this.scene.add(this.flies);
            }, () => {});
            return;
        }
        this.flies.visible = !!on;
        this.audio.buzz(on && (this.state === "menu" || this.state === "playing" || this.state === "fight") && !this.menuModal());
        if (!on) return;
        const T = this.t, p = fighter ? fighter.position : this.rat.position, m = (this.flyM ||= new THREE.Object3D());
        for (let i = 0; i < FLY_COUNT; i++) {
            const k = T * (2.6 + i * 0.5) + i * 2.1, r = 0.42 + i * 0.05;
            const spr = this.flies.isGroup && this.flies.children[i];
            if (spr) { spr.position.set(p.x + Math.sin(k) * r, p.y + 1.25 + Math.sin(k * 1.7) * 0.35 + Math.sin(T * 40 + i) * 0.012, p.z + Math.cos(k * 0.9) * r); continue; }
            m.position.set(p.x + Math.sin(k) * r, p.y + 1.25 + Math.sin(k * 1.7) * 0.35 + Math.sin(T * 40 + i) * 0.012, p.z + Math.cos(k * 0.9) * r);
            m.rotation.set(Math.sin(T * 30 + i) * 0.12, Math.atan2(Math.cos(k) , -Math.sin(k * 0.9)), Math.sin(T * 34 + i) * 0.12); // летит по кругу и дрожит, как в полёте
            m.scale.setScalar(FLY_SIZE);
            m.updateMatrix();
            this.flies.setMatrixAt(i, m.matrix);
        }
        if (!this.flies.isGroup) this.flies.instanceMatrix.needsUpdate = true;
    }

    // запасная жизнь (Саша Белый): второй удар не заканчивает забег, погоня сбрасывается
    spareLife(o) {
        if (this.lives <= 0) return false;
        this.lives--;
        this.stumble = 0;
        if (this.chaser) this.chaser.visible = false;
        this.fx.safe = Math.max(this.fx.safe, 2);
        this.trip = TRIP;
        this.slowLeft = BALANCE.stumbleSlow;
        if (o) { o.visible = false; o.userData.type = "decor"; }
        this.hub.toast("Запасная жизнь!");
        tg.haptic("success");
        return true;
    }

    // ---- «Ислам дует» -----------------------------------------------------------------------
    spawnWind() {
        const z = -(this.nextWindAt - this.distance);
        const [a, b] = WIND.every;
        // 80 м, не 45: вдох с «Готовься тапать» начинается заранее и не должен совпасть с ещё не отвеченной стеной
        const nearWall = this.bossCalm || this.bossFight || this.walls.some((w) => Math.abs(w.plates[0].position.z - z) < 80);
        const npc = this.world.makeIslam();
        // рядом стена-возражение, вентилятор Ислама или модель ещё не загрузилась — позже
        const nearVent = !!this.vent; // вентилятор сам отодвигает следующий порыв, пока его ветер не кончится
        if (!npc || nearWall || nearVent) { this.nextWindAt += 60; npc && this.world.dropObstacle(npc); return; }
        // сторона — где на тротуаре свободно (урна, банкомат, столик кафе загородили бы Ислама); обе заняты — позже
        const free = [-1, 1].filter((s) => this.world.sidewalkFree(s * 3.7, z, 0.5, 0.8));
        if (!free.length) { this.nextWindAt += 60; this.world.dropObstacle(npc); return; }
        this.nextWindAt += a + Math.random() * (b - a);
        const side = free[Math.floor(Math.random() * free.length)];
        npc.position.set(side * WIND.curbX, 0.18, z);
        npc.rotation.y = (side < 0 ? Math.PI / 2 : -Math.PI / 2) - side * (WIND.npc.yaw || 0); // лицом к дороге — дует поперёк
        npc.userData.type = "decor";
        this.world.scene.add(npc);
        this.world.obstacles.push(npc);
        this.world.clearZone(z - 50, z + 30); // пока Ислам дует, на дороге пусто — только тапать
        this.nextRowZ = Math.min(this.nextRowZ, z - 50);
        this.wind = { npc, side, state: "near", t: 0, taps: 0, owned: this.heroId === "islam" }; // щадит, только если бежишь за него самого
    }

    // Ислам: вдох (откинулся назад, камера на нём) → порыв (наклон вперёд, поток изо рта через дорогу) → героя
    // скользя сносит через полосы. Тапы гасят снос, подкат или прыжок — увернулся.
    watchWind(dt) {
        const w = this.wind, box = $("wind-q");
        this.windSlide = 0;
        $("wind-hint").hidden = !(w?.state === "gust" && !w.proof);
        if (!w) { this.camFocus = Math.max(0, (this.camFocus || 0) - dt * 2); return; }
        const z = w.npc.position.z;
        if (!w.bones) { this.windRig(w); this.brightIslam(w.npc); }
        if (w.state === "near" && z > WIND.startZ) { // вдох дольше и раньше — видно, что это Ислам набирает воздух
            if (!w.npc.visible || !w.npc.parent) w.state = "done"; // Ислама не видно (спрятан, убран) — порыва без него нет
            else if (w.owned) { w.state = "done"; this.hub.toast("Ислам: «Своих не сдуваю»"); }
            else { // с «Устойчивостью» сцена та же (иначе Ислам просто стоял без карточки), только тапать не нужно
                w.proof = this.fx.windproof > 0;
                w.state = "inhale"; w.t = WIND.inhale; w.lane0 = this.lane;
                this.audio.play("swipe");
                $("wind-title").textContent = "Ислам вдыхает…";
                $("wind-sub").textContent = w.proof ? "«Устойчивость» удержит" : "Тапай, когда задует!";
                $("wind-taps").innerHTML = "<i></i>".repeat(WIND.taps);
                $("wind-q").classList.add("inhale");
                $("wind-q").hidden = false;
            }
        }
        if (w.state === "inhale") {
            w.t -= dt;
            const inh = 1 - w.t / WIND.inhale;
            if (w.t <= 0) {
                w.state = "gust";
                w.t = WIND.gust;
                $("wind-title").textContent = "Ислам дует!";
                $("wind-sub").textContent = w.proof ? "«Устойчивость» держит, тапать не нужно" : "Тапай, чтобы удержаться";
                box.classList.remove("inhale");
                box.style.setProperty("--wd", w.side > 0 ? "-1" : "1");
                box.hidden = false;
                tg.haptic("warning");
                this.kick(0.15, 4);
            }
        }
        if (w.state === "gust") {
            w.t -= dt;
            const k = Math.min(1, (WIND.gust - w.t) / 0.25); // резкий выдох
            const mouth = w.head.getWorldPosition(this.windMouth ||= new THREE.Vector3());
            this.world.blowWind(mouth, -w.side, dt, k);
            if (w.proof) w.taps = WIND.taps; // «Устойчивость»: ветер не сносит
            [...$("wind-taps").children].forEach((el, i) => el.classList.toggle("on", i < w.taps));
            const flying = !!this.flight;
            const grip = Math.min(1, w.taps / WIND.taps);
            if (!flying) this.windSlide = -w.side * WIND.push * (1 - grip) * k; // скольжением поперёк полос
            // удержался — но порыв всё равно идёт не меньше minGust: выдох Ислама и ветер должно быть видно
            if ((grip >= 1 && WIND.gust - w.t >= WIND.minGust) || w.t <= 0 || flying) {
                w.state = "done";
                this.windCalm = 1.5; // пара секунд встать на полосу
                box.hidden = true;
                $("wind-hint").hidden = true;
                this.world.blowWind(null);
                if (grip >= 1 || flying) {
                    this.usdt += WIND.reward;
                    this.hub.toast(`Удержался! +${WIND.reward} золота`);
                    tg.haptic("success");
                } else if (!this.spareLife(null)) { // не натапал — споткнулся, как от первого удара; второй раз подряд — конец забега
                    this.windSlide = 0;
                    if (this.stumble > 0) { this.gameOver("wind"); return; }
                    this.hitOnce({ position: { x: 1e3 }, userData: {} });
                    this.hub.toast("Сдуло! Не попадись теперь");
                }
            }
        }
        if (w.state === "done" && !w.rested) { // выдохнул: снова стоит живой, а не застывает в позе порыва
            w.rested = true;
            w.bones?.head?.scale.setScalar(1);
            const base = w.armBase, b = w.bones;
            if (base) [b.l, b.r, b.lf, b.rf].forEach((x, i) => x?.rotation.copy(base[i]));
        }
        // камера: на вдохе и порыве — к Исламу, потом обратно
        const focus = w.state === "inhale" || w.state === "gust" ? 1 : 0;
        this.camFocus = (this.camFocus || 0) + (focus - (this.camFocus || 0)) * Math.min(1, dt * (focus ? 3 : 2));
        if (z > 8 && w.state !== "gust" && w.state !== "inhale") { this.wind = null; this.world.blowWind(null); }
    }

    // ---- «Ислам вентилирует» -------------------------------------------------------------------
    // Ислам у обочины за большим вентилятором. Стены-возражения, порыв «Ислам дует» и экзамен — не рядом:
    // в ветре героя сносит, и рядом с табличками стены это было бы нечестно
    spawnVent() {
        const z = -(this.nextVentAt - this.distance);
        const [a, b] = VENT.every;
        if (this.boss || this.wind || this.vent) { this.nextVentAt += 30; return; }
        const side = Math.random() < 0.5 ? -1 : 1;
        const dz = [0, -4, 4, -8, 8].find(d => this.world.sidewalkFree(side * 3.9, z + d, 0.9, 1.0)) ?? 0;
        const fanAt = this.nextVentAt - dz;
        // стена впереди ещё не пройдена, когда начнётся подсказка, экзамен Инакова или порыв «Ислам дует» — чуть позже
        const wallAhead = this.walls.some(w => {
            const wallAt = this.distance - w.plates[0].position.z;
            return wallAt + 1 >= fanAt - VENT.zone - VENT.warn && wallAt - QUESTION_VISIBLE_AHEAD <= fanAt + VENT.after;
        });
        const npc = !wallAhead && this.world.makeIslam();
        if (!npc) { this.nextVentAt += 30; return; }
        // следующие стена и порыв — не раньше, чем ветер стихнет и герой отбежит (раньше стены шли каждые ~160 м,
        // и правило «стены не ближе 110 м» откладывало вентилятор бесконечно)
        // на скорости — с запасом: вопрос виден за 75 м, и выбранный ответ ветер не должен сносить с полосы
        this.nextWallAt = Math.max(this.nextWallAt, fanAt + VENT.after + Math.max(QUESTION_VISIBLE_AHEAD + 2, this.wallClear().before + 30));
        this.nextWindAt = Math.max(this.nextWindAt, this.nextVentAt + VENT.gap);
        this.nextVentAt += a + Math.random() * (b - a);
        const fan = this.world.makeFan();
        fan.position.set(side * 3.45, 0.18, z + dz);
        fan.scale.setScalar(1.3);
        // дует поперёк дороги, от Ислама; вполоборота к камере — иначе сзади видно только ребро решётки
        fan.rotation.y = -side * (Math.PI / 2 - 0.62);
        npc.position.set(side * 4.35, 0.18, z + dz + 0.7); // за вентилятором, лицом к дороге
        npc.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        npc.userData.type = "decor";
        for (const o of [fan, npc]) { this.world.scene.add(o); this.world.obstacles.push(o); }
        this.vent = { fan, npc, side, state: "near", spin: 2, owned: this.heroId === "islam" }; // щадит, только если бежишь за него самого
    }

    // near → warn (вентилятор раскручивается, подсказка, куда понесёт) → blow (в зоне ветра: замедление, снос) → done
    watchVent(dt) {
        const v = this.vent, box = $("vent-q");
        this.ventPush = 0;
        if (!v) return;
        const z = v.fan.position.z, dir = -v.side, fu = v.fan.userData; // dir — куда дует по X
        const spinTo = v.state === "blow" ? 28 : v.state === "warn" ? 20 : v.calm ? 6 : 2;
        v.spin += (spinTo - v.spin) * Math.min(1, dt * 1.5);
        // Видимый винт: лопасти — не быстрее 9 рад/с, дальше бледнеют, и проступает размытый диск. На настоящих 28 рад/с
        // при 20–60 кадрах лопасть за кадр проворачивалась почти на треть оборота — винт казался стоящим (стробоскоп)
        const blur = Math.min(1, Math.max(0, (v.spin - 6) / 14));
        fu.rotor.rotation.z += Math.min(v.spin, 9) * dt;
        fu.blur.rotation.z += v.spin * 0.3 * dt;
        fu.bladeMat.opacity = 1 - blur * 0.75;
        fu.blur.material.opacity = blur * 0.8;
        if (v.state === "near" && z > -(VENT.zone + VENT.warn)) {
            if (v.owned || this.fx.windproof > 0) { // выкупленный Ислам своих не продувает, «Устойчивость» не сносит
                v.state = "done"; v.calm = true;
                this.hub.toast(v.owned ? "Ислам: «Своих не продуваю»" : "Ислам: «С „Устойчивостью“ не продуть»");
            } else {
                v.state = "warn";
                $("vent-title").textContent = "Ислам включает вентилятор";
                $("vent-sub").textContent = `Понесёт ${dir > 0 ? "вправо" : "влево"} — держи полосу свайпами`;
                $("vent-bar").style.transform = "scaleX(1)";
                box.classList.add("warn");
                box.hidden = false;
                this.audio.play("swipe");
            }
        }
        if (v.state === "warn" && z > -VENT.zone) {
            v.state = "blow";
            $("vent-title").textContent = "Ислам вентилирует!";
            $("vent-sub").textContent = `Свайпай против ветра ${dir > 0 ? "←" : "→"}`;
            box.classList.remove("warn");
            tg.haptic("warning");
            this.kick(0.12, 3);
        }
        // Поток — из решётки вентилятора поперёк дороги. Пока Ислам его включает (warn) — короткая слабая струя, видно,
        // откуда дует; когда герой подбежал (blow) — через всю дорогу. Раньше поток ставился у героя (до 8 м ближе
        // вентилятора) — воздух появлялся раньше, чем герой добегал до вентилятора
        if (v.state === "warn" || v.state === "blow") {
            const o = fu.head.getWorldPosition(this.ventOrigin ||= new THREE.Vector3());
            this.world.blowWind(o, dir, dt, v.state === "blow" ? 1 : Math.min(0.5, Math.max(0, (v.spin - 2) / 30)));
        }
        if (v.state === "blow") {
            if (!this.flight) this.ventPush = dir * VENT.drift; // сносит, пока герой в струе (zone до вентилятора, after — после)
            const k = Math.min(1, (z + VENT.zone) / (VENT.zone + VENT.after));
            $("vent-bar").style.transform = `scaleX(${(1 - k).toFixed(3)})`;
            if (z > VENT.after) { // прошёл зону — устоял
                v.state = "done";
                box.hidden = true;
                $("wind-hint").hidden = true;
                this.world.blowWind(null);
                this.usdt += VENT.reward;
                this.hub.toast(`Устоял на ветру! +${VENT.reward} золота`);
                tg.haptic("success");
            }
        }
        if (z > 11) this.vent = null; // уехал за камеру — мир его уберёт сам
    }

    // кости Ислама для позы «дует»: клип стоит на первом кадре (стойка), поверх — наклоны позвоночника, головы, рук
    // на вечерней улице тёмная одежда сливается: подсветка своей текстурой; материалы общие на все порывы
    brightIslam(npc) {
        const lit = (this.islamLit ||= new Map());
        npc.traverse((o) => {
            if (!o.isMesh || !o.material?.map) return;
            let m = lit.get(o.material);
            if (!m) { m = o.material.clone(); m.emissive?.set(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0.45; lit.set(o.material, m); lit.set(m, m); }
            o.material = m;
        });
    }

    windRig(w) {
        const mixer = w.npc.userData.mixer;
        if (mixer) {
            w.idle = mixer._actions[0]; // стойка идёт сама: корпус не трогаем, поверх неё двигаются только руки (windMotion)
        }
        const bone = (name) => { let b = null; w.npc.traverse((o) => { if (!b && o.isBone && o.name.endsWith(name)) b = o; }); return b; };
        w.bones = { spine: ["Spine", "Spine1", "Spine2"].map(bone).filter(Boolean), head: bone("Head"), neck: bone("Neck"), l: bone("LeftArm"), r: bone("RightArm"), lf: bone("LeftForeArm"), rf: bone("RightForeArm") };
        w.head = w.bones.head || w.npc;
    }

    // поверх клипа, после обновления мира: на вдохе поднимает руки и откидывается, на порыве машет руками и дует всем телом
    windMotion() {
        const w = this.wind, b = w?.bones;
        if (!b || (w.state !== "inhale" && w.state !== "gust")) return;
        const inh = w.state === "inhale" ? 1 - w.t / WIND.inhale : 0, on = inh * inh * (3 - 2 * inh);
        const g = w.state === "gust" ? Math.min(1, (WIND.gust - w.t) / 0.2) : 0, T = this.t;
        // корпус стоит: на вдохе руки поднимаются, на порыве крутятся кругами от плеча
        if (b.head) b.head.scale.setScalar(1 + on * 0.1 + g * (0.08 + Math.sin(T * 14) * 0.03)); // щёки надуваются
        // от снимка стойки, а не добавкой: микшер не переписывает кость, если клип не изменился, и добавка копилась бы
        const base = (w.armBase ||= [b.l, b.r, b.lf, b.rf].map((x) => x && x.rotation.clone()));
        const spin = T * 10, cx = Math.sin(spin) * g, cz = Math.cos(spin) * g, up = on * 0.9 + g * 0.5 + cz * 0.7;
        const set = (x, i, dx, dz) => { if (x) x.rotation.set(base[i].x + dx, base[i].y, base[i].z + dz); };
        set(b.l, 0, cx * 0.9, up);
        set(b.r, 1, -cx * 0.9, -up);
        set(b.lf, 2, 0, on * 0.4 + g * 0.3);
        set(b.rf, 3, 0, -on * 0.4 - g * 0.3);
    }

    // выбор ответа в замедлении: герой встаёт на полосу ответа, скорость возвращается
    // Сколько метров перед стеной и после неё дорога пустая. На скорости — по времени: перед стеной ~1.8 с (прочитать вопрос
    // и перестроиться), после — ~1.4 с (отбежать от таблички). На старте (13 м/с) — прежние 28 и 34 м, на 30 м/с — 54 и 42 м
    wallClear() {
        const v = Math.max(this.speed || 0, BALANCE.speedStart);
        return { before: Math.max(28, v * 1.8), after: Math.max(34, v * 1.4) };
    }

    // после полёта: стену отодвинули за точку посадки, а под героем успели встать ряды — дорога к выбранному ответу снова свободна
    clearChosen() {
        for (const w of this.walls) if (w.chosen && !w.answered && w.chosenLane != null) this.world.clearLane(w.chosenLane, w.plates[0].position.z, 2);
    }

    nearWall(z) {
        const c = this.world.wallClear || this.wallClear();
        return this.walls.some((w) => { const wz = w.plates[0].position.z; return z > wz - c.after && z < wz + c.before; });
    }

    chooseAnswer(w, lane) {
        if (this.state !== "playing" || !w || w.chosen || w.answered || !w.plates.some(p => p.userData.lane === lane)) return;
        w.chosen = true;
        this.chooseLock = this.runTime + 0.35;
        // ответ выбран заранее (кнопкой, пока стена ещё далеко) — дорога к табличке по этой полосе свободна
        w.chosenLane = lane;
        this.world.clearLane(lane, w.plates[0].position.z, 2);
        if (lane !== this.lane) { this.prevLane = this.lane; this.lane = lane; }
        for (const el of $("wq-ans").children) {
            el.classList.toggle("pick", Number(el.dataset.lane) === lane);
            el.disabled = true;
        }
        $("wq-hint").textContent = "Ответ выбран";
        this.showRoadReply(w);
        this.audio.play("swipe");
        tg.haptic("medium");
    }

    showRoadReply(w) {
        if (!w.story?.explain || w.chosenLane == null) return;
        const correctLane = w.plates.find(plate => plate.userData.correct).userData.lane;
        const correct = w.chosenLane === correctLane;
        $("wq-hint").textContent = correct ? "Верно" : "Разбор ответа";
        $("wq-text").textContent = w.story.explain;
        this.lastRoadReply = { text: w.story.explain, at: this.runTime };
        for (const button of $("wq-ans").children) {
            const lane = Number(button.dataset.lane);
            button.classList.toggle("hint", lane === correctLane);
            if (lane === correctLane) button.firstChild.textContent = "✓ ВЕРНО";
            else if (lane === w.chosenLane) button.firstChild.textContent = "ТВОЙ ВЫБОР";
        }
    }

    // вопрос — в HUD, пока стена впереди; прошёл мимо — стена убирается из памяти игры
    watchWall() {
        const box = $("wall-q");
        const w = this.walls.find((x) => !x.answered); // в HUD — ближайшая неотвеченная
        const z = w ? w.plates[0].position.z : -1e9;
        const show = !!w && !w.arch && z > -QUESTION_VISIBLE_AHEAD && z < 1; // у профита карточки нет: всё видно на самих табличках
        if (show && (box.hidden || this.wqShown !== w)) {
            this.wqShown = w;
            // Тема ситуации и варианты ответа на полосах.
            const t = CLIENT_TYPES[w.type];
            const questions = w.storyOf?.questions;
            const index = questions?.indexOf(w.story) ?? -1;
            const bonus = !!w.story && w.story === w.storyOf?.after;
            $("wq-type").textContent = w.boss ? `Павел Инаков · экзамен ${w.boss}/3`
                : index >= 0 ? `Вопрос ${index + 1} из ${questions.length}`
                : bonus ? `Бонус главы ${w.storyOf.chapter}` : t.name;
            $("wq-hint").textContent = w.chosen ? "Ответ выбран" : "Нажми на ответ";
            $("wq-tag").textContent = w.boss ? "" : bonus ? "★" : t.tag;
            $("wall-q").classList.toggle("boss", !!w.boss);
            $("wall-q").classList.toggle("arch", !!w.arch); // арка: плашка и чипы, без пузыря с вопросом
            $("wq-text").textContent = w.q.q;
            $("wq-time").textContent = new Date().toTimeString().slice(0, 5);
            // ответы по полосам: слева, по центру, справа (два варианта — слева и справа)
            const lanes = w.answers.length === 2 ? [0, 2] : [0, 1, 2];
            $("wq-ans").innerHTML = lanes.map(() => "<button></button>").join("");
            $("wq-ans").classList.toggle("two", lanes.length === 2);
            if (this.fx.focus > 0) w.hint = true; // «Фокус»: верный ответ подсвечен
            [...$("wq-ans").children].forEach((el, i) => {
                el.dataset.lane = lanes[i];
                el.replaceChildren(Object.assign(document.createElement("i"), { textContent: LANE_LABELS[lanes[i]] }), w.answers[i]); // кнопка: куда бежать и ответ
                // длинный ответ — мельче, чтобы карточка не вырастала (обрезать нельзя: его надо прочитать целиком)
                const len = String(w.answers[i]).length;
                el.classList.toggle("long", len > 50 && len <= 80);
                el.classList.toggle("xlong", len > 80);
                el.classList.toggle("hint", !!w.hint && i === w.correct);
                el.classList.toggle("gold", !!w.arch && i === w.correct);
                el.classList.toggle("pick", w.chosenLane === lanes[i]);
                el.disabled = !!w.chosen;
                // В мобильном WebView после отпускания пальца синтетический click приходит не всегда.
                el.onpointerup = (event) => {
                    if (event.isPrimary && event.pointerType === "touch") this.chooseAnswer(w, lanes[i]);
                };
                el.onclick = () => this.chooseAnswer(w, lanes[i]);
            });
            box.style.setProperty("--tc", CLIENT_TYPES[w.type].color);
            box.hidden = false;
            if (w.chosen) this.showRoadReply(w);
            // в финальном бою — под плашкой босса (она в потоке HUD и бывает ниже обычного места карточки)
            const bh = $("boss-hud");
            box.style.top = this.bossFight && !bh.hidden ? `${Math.round(bh.getBoundingClientRect().bottom + 8)}px` : "";
        } else if (!show && !box.hidden) box.hidden = true;
        const first = this.walls[0];
        if (first && first.plates[0].position.z > 3) {
            if (!first.answered) this.answer(null, first); // проскочил (полёт) — ответ не засчитан, но и не ошибка
            this.walls.shift();
            this.world.noCars = this.walls.length > 0;
            if (first.boss) this.examWallDone();
        }
    }

    // ответ: true — забег закончился (второй удар)
    answer(o, wall = null) {
        const w = o ? o.userData.wall : wall;
        if (!w || w.answered) return false;
        // Нажатый ответ уже подтверждён, даже если на пути к табличке игрок сменил полосу.
        if (w.chosenLane != null) o = w.plates.find(p => p.userData.lane === w.chosenLane) || o;
        w.answered = true;
        for (const p of w.plates) if (p !== o) p.userData.type = "decor";
        if (w.story) { // табличка главы: без удара, засчитывается один раз
            const ok = o ? !!o.userData.correct : null;
            if (o) { o.userData.type = "decor"; if (ok) { o.visible = false; this.world.flash(o.position.clone().setY(1.2), true); this.world.splash(this.x, 0, 18, 1.1); } }
            this.storyAnswer(w.story, ok, w.storyOf);
            if (!o || ok || w.story === w.storyOf?.practice || this.fx.safe > 0) return false; // неверная — удар, как на обычной стене; разминка без удара
            if (this.stumble > 0) {
                if (this.spareLife(o)) return false;
                this.gameOver("wall");
                $("over-cause").textContent = `Второе столкновение. Верный ответ на табличке — «${w.story.a[0]}».`;
                return true;
            }
            this.hitOnce(o);
            return false;
        }
        if (!o) return false;
        if (w.arch) { // арка профита: золотая — больше и в серию, остальные — немного, без удара
            const gold = o.userData.correct, r = gold ? ARCHES.reward[2] : ARCHES.reward[0];
            o.visible = false;
            o.userData.type = "decor";
            this.usdt += r * (this.boostLeft > 0 ? 2 : 1);
            this.world.flash(o.position.clone().setY(1.2), gold);
            if (!gold) { this.wallStreak = 0; this.audio.play("coin"); return false; }
            this.wallStreak++;
            this.dealBonus();
            this.audio.play("boost");
            tg.haptic("success");
            if (this.wallStreak % WALLS.streak === 0) {
                this.boostLeft = Math.max(this.boostLeft, WALLS.streakTime);
                this.hub.toast(`Серия ${this.wallStreak}! ×2 золота на ${WALLS.streakTime} с`);
            } else this.hub.toast(`Золотая табличка! +${r} золота`);
            return false;
        }
        const st = (this.wallStats[w.type] ||= { ok: 0, fail: 0 });
        if (w.boss && this.boss) this.boss[o.userData.correct || this.ram > 0 || this.wallForgive > 0 || this.fx.forgive > 0 ? "ok" : "fail"]++;
        if (o.userData.correct) {
            st.ok++;
            this.storyHit();
            this.wallStreak++;
            this.dealBonus();
            o.visible = false;
            o.userData.type = "decor";
            this.world.flash(o.position.clone().setY(1.2), true);
            this.world.splash(this.x, 0, 18, 1.1);
            if (WALLS.reward) this.usdt += WALLS.reward * (this.boostLeft > 0 ? 2 : 1);
            this.audio.play("boost");
            tg.haptic("success");
            if (this.wallStreak % WALLS.streak === 0) {
                this.boostLeft = Math.max(this.boostLeft, WALLS.streakTime);
                this.hub.toast(`Серия ${this.wallStreak}! ×2 золота на ${WALLS.streakTime} с`);
            } else this.hub.toast(WALLS.reward ? `Верно! +${WALLS.reward} золота` : "Верно!");
            return false;
        }
        if (this.ram > 0 || this.wallForgive > 0 || this.fx.forgive > 0) { // таран, прощённая ошибка Ислама или «Спокойствие» — как верный ответ
            const how = this.ram > 0 ? "Таран" : this.fx.forgive > 0 ? "Спокойствие" : "Ислам простил ошибку";
            if (this.ram > 0) { this.ram--; this.ramBoost = Math.min(this.ramBoost, this.ram); }
            else if (this.fx.forgive > 0) this.fx.forgive = 0;
            else this.wallForgive--;
            o.userData.correct = true;
            w.answered = false;
            const r = this.answer(o);
            this.hub.toast(WALLS.reward ? `${how}! +${WALLS.reward} золота` : `${how}!`);
            return r;
        }
        st.fail++;
        this.wallStreak = 0;
        this.hub.toast(`Почти! Верно: «${w.q.a[0]}»`); // без «неправильно» — подсказываем верный ответ
        o.userData.type = "decor";
        if (this.fx.safe > 0) return false;
        if (this.stumble > 0) { if (this.spareLife(o)) return false; this.gameOver("wall"); return true; }
        this.hitOnce(o);
        return false;
    }

    // Столкновения считаются по всему пути предмета за кадр (move — на сколько сдвинулась улица): при 20 кадрах
    // на скорости 30 м/с за кадр это 1,5 м — больше, чем монета или инспектор, и они проскакивали сквозь героя
    collide(dt, move = 0) {
        const sliding = this.slideLeft > 0;
        // у стены-возражения (за 35 м до неё и 8 м после) и пока Ислам дует — препятствия не бьют, только ответы
        const ws = this.wind?.state;
        const calm = ws === "inhale" || ws === "gust" || this.windCalm > 0 ||
            this.walls.some((w) => { const z = w.plates[0].position.z; return z > -35 && z < 8; });
        for (const o of this.world.obstacles) {
            if (this.fx.fly > 0) break; // в полёте препятствия внизу
            const d = o.userData;
            if (d.type === "decor") continue;
            if (Math.abs(o.position.x - this.x) > 0.8) continue;
            const win = d.halfZ + 0.25, z = o.position.z;
            if (z < -win || z - move - (d.oncoming || 0) * dt > win) continue;
            if (d.type === "answer") { // стена-возражение: ответ — та табличка, в которую вбежал
                if (this.answer(o)) return;
                continue;
            }
            if (d.type === "truck") { // фура: по пандусу и крыше бегут, удар — только в торец или в борт ниже крыши
                if (d.passed) continue; // вошёл в неё под защитой: защита кончилась внутри — это не удар
                const top = this.world.truckTop(o), ramp = top !== null && d.ramp && o.position.z + d.halfZ < d.ramp;
                if (top === null || this.y >= top - (ramp ? RAMP_STEP : STEP_UP)) continue;
            }
            if (this.quirk.badge && d.type === "cop") { // Дима: удостоверение
                d.type = "decor";
                this.usdt += this.quirk.badge;
                if (Math.random() < this.quirk.check) { this.slowLeft = BALANCE.stumbleSlow; this.hub.toast("Проверка документов…"); }
                else this.hub.toast(`Свои! +${this.quirk.badge} золота`);
                continue;
            }
            if (this.fx.rage > 0 && d.type !== "truck") { // Горилла: сносит всё на пути
                o.visible = false;
                d.type = "decor";
                this.usdt += this.quirk.smash;
                this.world.flash(o.position.clone().setY(1.2), true);
                this.kick(0.15, 5);
                continue;
            }
            if (this.fromRoof && this.jumping && d.type !== "truck") continue; // падает с крыши: то, что внизу, бьёт только на земле
            if (d.top && this.y > d.top - 0.05) continue; // бак, ограждение — перепрыгнул
            if (d.type === "barrier" && sliding) continue;
            if (calm || this.fx.safe > 0) { // у стены и пока Ислам дует; после щита и апелляции — пара секунд неуязвимости
                if (d.type === "truck") d.passed = true;
                continue;
            }
            if (this.fx.shield > 0) { // «Щит» прощает одно столкновение
                this.fx.shield = 0;
                if (this.grudge && this.stumble > 0) this.grudgeSay("shield");
                this.fx.safe = 1;
                this.trip = TRIP;
                this.slowLeft = BALANCE.stumbleSlow;
                o.visible = false;
                d.type = "decor";
                this.audio.play("boost");
                tg.haptic("warning");
                continue;
            }
            if (this.chaseMission?.active) { this.chaseMission.onStumble(o); break; }
            if (this.scannerMission?.active) { this.scannerMission.onStumble(o); break; }
            // в торец фуры — как в поезд: сразу конец забега (запасная жизнь спасает); в борт — обычный удар сбоку
            if (d.type === "truck" && !this.sideHit(o)) { if (this.spareLife(o)) continue; this.kick(0.6, 12); return this.gameOver("truck"); }
            // как в сабвее: второй удар, пока ДПС на хвосте, — поймали; первый — споткнулся
            if (this.stumble > 0) { if (this.spareLife(o)) continue; return this.gameOver("caught"); }
            this.hitOnce(o);
            break;
        }

        const coins = this.world.coins;
        if (this.fx.magnet > 0) { // «Скупщик»: монеты впереди летят к игроку
            const k = Math.min(1, dt * 7);
            const y = this.y + 0.8;
            for (const c of coins) {
                if (c.position.z < -14 || c.position.z > 1) continue;
                c.position.x += (this.x - c.position.x) * k;
                // высоту монеты мир каждый кадр ставит от baseY (покачивание) — тянем её, иначе монеты над баком висят
                c.userData.baseY += (y - c.userData.baseY) * k;
                c.position.y += (y - c.position.y) * k;
            }
        }
        const ratTop = sliding ? 0.9 : 1.6;
        for (let i = coins.length - 1; i >= 0; i--) {
            const c = coins[i];
            if (Math.abs(c.position.x - this.x) > 0.7 || c.position.z < -0.7 || c.position.z - move > 0.7) continue;
            if (c.position.y < this.y - 0.2 || c.position.y > this.y + ratTop) continue;
            if (c.userData.trash) this.pickTrash(c);
            else if (c.userData.letter) this.pickLetter(c);
            else if (c.userData.trump) { // козырь в бою с боссом
                this.bossTrump(c);
            } else if (c.userData.pickup) {
                this.powerUp(c.userData.pickup);
            } else if (c.userData.boost) { // золотая монета: ×2 на время по уровню прокачки (+5 USDT; TRX больше нет)
                // не меньше, чем уже осталось: купленный «Лимит ×2» на 30 с монета не обрезает
                this.boostLeft = Math.max(this.boostLeft, UPGRADES.x2.times[this.profile.level("x2") - 1] || 0);
                this.usdt += 5;
                this.world.flash(c.position, true);
                this.audio.play("boost");
                tg.haptic("success");
            } else {
                this.coinCount++;
                const bonus = this.perk.coinBonus && this.coinCount % this.perk.coinBonus === 0 ? 1 : 0; // Паша: +10%
                this.usdt += (this.boostLeft > 0 ? 2 : 1) + bonus;
                if (this.quirk.coins && !this.quirkLeft && ++this.rageCoins >= this.quirk.coins) { this.rageCoins = 0; this.quirkLeft = 1; this.hub.toast("Ярость готова!"); }
                if (this.quirk.coins) this.renderQuirk();
                this.audio.play("coin");
                this.coinFx(c);
            }
            this.world.removeCoin(i);
        }
    }
}

new Game();
