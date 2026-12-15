import test from 'node:test';
import assert from 'node:assert/strict';
import { FramePacer, FrameMeter, updateAmbientAnimation } from '../js/frame-timing.js';
import { PerfHud } from '../js/perf.js';

for (const hz of [60, 90, 120, 144]) {
    for (const cap of [30, 60, 120]) {
        test(`планировщик: экран ${hz} Гц, лимит ${cap} FPS`, () => {
            const pacer = new FramePacer();
            let frames = 0;
            for (let i = 0; i < hz * 10; i++) {
                const now = 1000 + i * 1000 / hz + Math.sin(i) * 0.3;
                if (pacer.ready(now, 1000 / cap) && i >= hz) frames++;
            }
            assert.ok(Math.abs(frames / 9 - Math.min(hz, cap)) < 1, `получено ${frames / 9} FPS`);
        });
    }
}

test('после зависания нет пачки догоняющих кадров; смена лимита применяется сразу', () => {
    const pacer = new FramePacer();
    assert.equal(pacer.ready(1000, 1000 / 30), true);
    assert.equal(pacer.ready(1010, 1000 / 30), false);
    assert.equal(pacer.ready(1015, 1000 / 120), true);
    assert.equal(pacer.ready(5000, 1000 / 30), true);
    assert.equal(pacer.ready(5001, 1000 / 30), false);
    pacer.reset();
    assert.equal(pacer.ready(5010, 1000 / 30), true);
});

test('измерение FPS видит 10 FPS при зависаниях по 100 мс, а не 20 из обрезанного dt', () => {
    const meter = new FrameMeter();
    let fps;
    for (let i = 0; i <= 12; i++) fps = meter.sample(1000 + i * 100);
    assert.equal(fps, 10);
    meter.reset();
    assert.equal(meter.sample(20000), null, 'фоновая пауза не попадает в новый замер');
});

test('фоновые микшеры обновляются реже, сохраняя ход времени; скрытые и дальние не работают', () => {
    let calls = 0, elapsed = 0;
    const o = { visible: true, position: { z: -30 }, userData: { mixer: { update(dt) { calls++; elapsed += dt; } } } };
    const tier = { far: 62, animationHz: 20 };
    for (let i = 0; i < 120; i++) updateAmbientAnimation(o, 1 / 120, tier);
    assert.equal(calls, 20);
    assert.ok(Math.abs(elapsed - 1) < 1e-6);
    o.visible = false;
    updateAmbientAnimation(o, 1, tier);
    o.visible = true; o.position.z = -80;
    updateAmbientAnimation(o, 1, tier);
    assert.equal(calls, 20);
    o.position.z = -5;
    for (let i = 0; i < 120; i++) updateAmbientAnimation(o, 1 / 120, tier);
    assert.equal(calls, 80, 'ближняя анимация остаётся 60 FPS');
    assert.ok(Math.abs(elapsed - 2) < 1e-6, 'нет скачка после возвращения в кадр');
});

test('диагностика измеряет прямой рендер и постобработку без потери this', () => {
    const originalWindow = globalThis.window, originalDocument = globalThis.document;
    globalThis.window = {};
    globalThis.document = { createElement: () => ({ remove() {} }), body: { append() {} } };
    try {
        const renderer = { info: { autoReset: true, render: { calls: 0, triangles: 0 }, reset() { this.render.calls = this.render.triangles = 0; } } };
        const g = { renderer, direct: true, render() { assert.equal(this, g); this.renderer.info.render.calls += this.direct ? 1 : 3; } };
        const original = g.render;
        const hud = new PerfHud(g);
        hud.toggle(true);
        g.render(); g.direct = false; g.render();
        assert.deepEqual(hud.frames.map(f => f.calls), [1, 3]);
        hud.toggle(false);
        assert.equal(g.render, original);
        assert.equal(renderer.info.autoReset, true);
    } finally { globalThis.window = originalWindow; globalThis.document = originalDocument; }
});

test('пакет монет сохраняет GLB-трансформации, магнит, удаление и отсечение', async () => {
    const THREE = await import('../js/vendor/three.module.js');
    const { CoinBatch } = await import('../js/coin-batch.js');
    const template = new THREE.Group();
    template.userData.cfg = { size: 0.62 };
    const model = new THREE.Group();
    model.scale.setScalar(0.5); model.rotation.y = 0.7; model.position.y = 0.4;
    const source = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    source.position.x = 0.3; model.add(source); template.add(model);
    const batch = CoinBatch.fromTemplate(template, 2);
    const first = batch.add(), second = batch.add();
    assert.equal(batch.add(), null, 'переполнение использует обычную модель');
    first.position.set(2, 1, -4); first.rotation.y = 0.9;
    second.position.z = -90;
    batch.sync(62);
    assert.equal(batch.mesh.count, 1);
    const vertex = new THREE.Vector3().fromBufferAttribute(batch.mesh.geometry.attributes.position, 0);
    const matrix = new THREE.Matrix4(); batch.mesh.getMatrixAt(0, matrix);
    const actual = vertex.applyMatrix4(matrix);
    const original = new THREE.Vector3().fromBufferAttribute(source.geometry.attributes.position, 0)
        .applyMatrix4(source.matrixWorld).add(new THREE.Vector3(0, -0.31, 0)).applyMatrix4(first.matrix);
    assert.ok(actual.distanceTo(original) < 1e-6);
    first.position.x = 0; // магнит меняет логическую позицию
    second.position.z = -5;
    batch.sync(62); assert.equal(batch.mesh.count, 2);
    batch.mesh.getMatrixAt(0, matrix); assert.equal(matrix.elements[12], 0);
    assert.equal(batch.remove(first), true);
    assert.equal(batch.remove(first), false);
    batch.sync(62); assert.equal(batch.mesh.count, 1);
    batch.remove(second); batch.sync(62); assert.equal(batch.mesh.count, 0);
    assert.equal(source.geometry.attributes.position.getX(0), 0.5, 'общая геометрия не меняется');
    assert.equal(CoinBatch.fromTemplate(new THREE.Group()), null, 'неизвестная модель остаётся на обычном пути');
    batch.mesh.geometry.dispose(); source.geometry.dispose(); source.material.dispose();
});

// Проверяем настоящие методы Game без запуска WebGL/Telegram конструктора.
const gameText = await (await import('node:fs/promises')).readFile(new URL('../js/game.js', import.meta.url), 'utf8');
function gameMethod(name, prizeStub = {}) {
    let start = gameText.indexOf(`    ${name}(`);
    if (start < 0) start = gameText.indexOf(`    async ${name}(`);
    const end = gameText.indexOf('\n    }', start) + 6;
    return Function('QUALITY', 'RES_MIN', 'prize', `return ({${gameText.slice(start, end)}\n}).${name}`)('auto', 0.6, prizeStub);
}
const measureFps = gameMethod('measureFps');
const qualityLocked = gameMethod('qualityLocked');
const lowFpsCap = gameMethod('lowFpsCap');
const sustainedSlow = g => { g.qualityLocked = qualityLocked; g.lowFpsCap = lowFpsCap; for (let i = 0; i < 3; i++) measureFps.call(g); };

test('вручную выбранная графика не снижается: меняется только лимит кадров', () => {
    const g = {
        state: 'playing', runTime: 10, measuredState: 'playing', mobile: true,
        settings: { quality: 'medium' }, quality: 'medium', resScale: 1, perfStep: 0,
        frameMeter: { sample: () => 18, reset() {} }, frameBudget: () => 1000 / 60, hub: { toast() {} },
        setQuality() { assert.fail('уровень графики менять нельзя'); }, onResize() { assert.fail('разрешение менять нельзя'); },
    };
    sustainedSlow(g);
    assert.equal(g.performanceFpsCap, 30);
    g.frameBudget = () => 1000 / 30;
    for (let i = 0; i < 4; i++) sustainedSlow(g);
    assert.equal(g.quality, 'medium');
    assert.equal(g.resScale, 1);
    assert.equal(g.perfStep, 0);
});

// 01.11: на телефоне игра ощущалась как в 20 FPS — раньше при fps < 50 она сразу падала на 30 кадров.
// Теперь сначала меньше пикселей и эффектов, затем графика ниже; 30 кадров — только на дне и при fps < 30
test('телефон при нехватке кадров сначала снижает разрешение и графику, 30 кадров — только крайняя мера', () => {
    let fps = 36;
    const g = {
        state: 'playing', runTime: 10, measuredState: 'playing', mobile: true,
        settings: {}, quality: 'medium', resScale: 1, perfStep: 0,
        frameMeter: { sample: () => fps, reset() {} }, frameBudget: () => 1000 / 60,
        setQuality(level) { this.quality = level; }, onResize() {},
    };
    sustainedSlow(g);
    assert.equal(g.performanceFpsCap, undefined, 'кадры не режутся');
    assert.ok(g.resScale < 1 || g.perfStep > 0, 'сначала разрешение или эффекты');
    for (let i = 0; i < 12; i++) sustainedSlow(g); // 36 FPS держится — до нижней графики, но 30 не включается
    assert.equal(g.quality, 'low');
    assert.equal(g.performanceFpsCap, undefined, 'при 36 FPS кадры не режутся и на дне');
    fps = 22; // не тянет и 30 на нижней графике — тогда ровные 30
    sustainedSlow(g);
    assert.equal(g.performanceFpsCap, 30);
});

test('бой не пересобирает уровень графики во время раунда', () => {
    const g = {
        state: 'fight', measuredState: 'fight', mobile: true, settings: {},
        quality: 'medium', resScale: 0.7, perfStep: 0,
        frameMeter: { sample: () => 20, reset() {} }, frameBudget: () => 1000 / 60,
        setQuality() { assert.fail('пересборка шейдеров в бою'); },
    };
    sustainedSlow(g);
    assert.equal(g.quality, 'medium');
    assert.equal(g.performanceFpsCap, 30);
});


test('повторный выбор того же качества восстанавливает эффекты, снятые адаптацией', () => {
    const setSetting = gameMethod('setSetting');
    const previous = globalThis.localStorage;
    globalThis.localStorage = { setItem() {} };
    try {
        let applied = 0;
        const g = { settings: {}, quality: 'medium', autoQuality: 'medium', perfStep: 3,
            applySettings() {}, frameMeter: { reset() {} },
            setQuality(level) { assert.equal(level, 'medium'); assert.equal(this.perfStep, 0); applied++; },
        };
        setSetting.call(g, 'quality', 'auto');
        assert.equal(applied, 1);
    } finally { globalThis.localStorage = previous; }
});

test('по умолчанию 60 FPS на телефоне и ПК; экономия и 120 FPS выбираются явно', () => {
    const frameRate = gameMethod('frameRate');
    assert.equal(frameRate.call({ mobile: true, quality: 'high', settings: { frameRate: 120 } }), 120);
    assert.equal(frameRate.call({ mobile: true, quality: 'high', settings: { frameRate: 60 } }), 60);
    assert.equal(frameRate.call({ mobile: true, quality: 'medium', settings: { frameRate: 120 } }), 120);
    assert.equal(frameRate.call({ mobile: true, quality: 'medium', settings: {} }), 60);
    assert.equal(frameRate.call({ mobile: false, quality: 'high', settings: {} }), 60);
    assert.equal(frameRate.call({ mobile: false, settings: { frameRate: 30 } }), 30);
    assert.equal(frameRate.call({ mobile: true, settings: { frameRate: 30 } }), 30);
    assert.equal(frameRate.call({ settings: { frameRate: '120' } }), 60);
});

test('экономия ограничивает и главное меню, и активную игру', () => {
    const frameBudget = gameMethod('frameBudget');
    const g = { activeFrameRate: gameMethod('activeFrameRate'), frameRate: () => 30, tier: { fps: [120, 40] }, hub: { current: 'run' } };
    for (const state of ['menu', 'playing', 'fight', 'countdown']) {
        g.state = state;
        assert.equal(frameBudget.call(g), 1000 / 30);
    }
});

test('пробуждение не создаёт дубли кадров и сбрасывает время после простоя', () => {
    const wakeLoop = gameMethod('wakeLoop');
    const previous = { document: globalThis.document, requestAnimationFrame: globalThis.requestAnimationFrame };
    let requests = 0, resets = 0;
    globalThis.document = { hidden: false };
    globalThis.requestAnimationFrame = () => ++requests;
    const g = { tick() {}, dtS: 1, stillDrawn: true,
        clock: { getDelta() { resets++; } }, pacer: { reset() { resets++; } }, frameMeter: { reset() { resets++; } } };
    try {
        wakeLoop.call(g); wakeLoop.call(g);
        assert.equal(requests, 1);
        assert.equal(resets, 3);
        assert.equal(g.dtS, 0);
        assert.equal(g.stillDrawn, false);
        g.frameRequest = null;
        document.hidden = true;
        wakeLoop.call(g);
        assert.equal(requests, 1, 'скрытая вкладка не запускает кадры');
        document.hidden = false;
        wakeLoop.call(g);
        assert.equal(requests, 2);
    } finally { Object.assign(globalThis, previous); }
});

test('одиночные просадки не снижают качество; устойчивые сначала возвращают 60 FPS', () => {
    let fps = 40;
    const g = { state: 'playing', measuredState: 'playing', runTime: 10,
        frameMeter: { sample: () => fps, reset() {} }, frameBudget: () => 1000 / 120,
        setQuality() { assert.fail('качество не должно падать до повторного замера на 60 FPS'); },
        onResize() { assert.fail('разрешение не должно падать'); } };
    measureFps.call(g); measureFps.call(g);
    assert.equal(g.performanceFpsCap, undefined);
    fps = 115; measureFps.call(g);
    fps = 40; measureFps.call(g); measureFps.call(g);
    assert.equal(g.performanceFpsCap, undefined, 'хороший замер обнуляет серию просадок');
    measureFps.call(g);
    assert.equal(g.performanceFpsCap, 60);
});

test('все активные сцены получают бюджет 120 FPS; ограничение нагрузки применяется отдельно', () => {
    const frameBudget = gameMethod('frameBudget');
    const g = { activeFrameRate: gameMethod('activeFrameRate'), frameRate: () => 120, chapterScene: {}, tier: { fps: [120, 40] } };
    for (const state of ['playing', 'fight', 'countdown', 'bossintro', 'storyintro']) {
        g.state = state;
        assert.equal(frameBudget.call(g), 1000 / 120);
    }
    g.performanceFpsCap = 60;
    assert.equal(frameBudget.call(g), 1000 / 60);
});

test('высокая графика сохраняет чёткость без таймера нагрева и размытия', async () => {
    const { QUALITY_TIERS } = await import('../js/config.js');
    const phone = { ...QUALITY_TIERS.high, ...QUALITY_TIERS.high.phone };
    assert.equal(phone.heat, undefined);
    assert.equal(phone.fx, false);
    assert.ok(phone.ratio >= 1.75); // 02.11: ×2 лагало везде; ×1,75 с MSAA — ещё чётко (на «Средней» ×1,35)
    assert.ok(phone.shadowSize >= 1024);
});


test('награды ждут облако и записываются в актуальный профиль после ответа сервера', async () => {
    let ready, response, requested = false, saves = 0;
    const profile = { data: {}, ready: new Promise(resolve => { ready = resolve; }), save() { saves++; } };
    const syncRewards = gameMethod('syncRewards', { rewards() {
        requested = true;
        return new Promise(resolve => { response = resolve; });
    } });
    await syncRewards.call({}); // запуск до создания профиля — без ошибки
    const pending = syncRewards.call({ profile });
    assert.equal(requested, false);
    ready();
    await Promise.resolve();
    assert.equal(requested, true);
    const current = profile.data = {};
    response({ rewards: { 'boss:one': true } });
    await pending;
    assert.equal(current.bossPaid.one, 1);
    assert.equal(saves, 1);
});

test("телефон: дальние NPC анимируются реже, совсем дальние стоят; вблизи — плавно", () => {
    const tier = { far: 130, animationHz: 30, animationFarHz: 12, animationFar: 55 };
    const steps = (z, frames = 60) => {
        let n = 0;
        const o = { visible: true, position: { z }, userData: { mixer: { update: () => { n++; } } } };
        for (let i = 0; i < frames; i++) updateAmbientAnimation(o, 1 / 60, tier);
        return n;
    };
    assert.equal(steps(-5), 60);
    assert.equal(steps(-25), 30);
    assert.equal(steps(-45), 12);
    assert.equal(steps(-60), 0);
});

test('фоновая IK-поза обновляется вместе с клипом, включая NPC за героем в меню', async () => {
    const THREE = await import('../js/vendor/three.module.js');
    const { World } = await import('../js/world.js');
    let poses = 0, animations = 0, elapsed = 0;
    const o = new THREE.Group();
    o.userData = { side: 1, t: Infinity, y: 0, yTo: 0, thrown: [],
        rig: { position: {}, visible: true }, rub: { pants: {} },
        mixer: { update(dt) { animations++; elapsed += dt; } } };
    const world = { tier: { npc: 1, far: 130, animationHz: 30 }, nikitas: [o], rubPants() { poses++; } };
    for (const [z, hz] of [[-25, 30], [-5, 60], [12, 60]]) {
        o.position.z = z;
        poses = animations = elapsed = 0;
        for (let frame = 0; frame < 120; frame++) World.prototype.updateNikitas.call(world, 1 / 120, 0);
        assert.equal(poses, hz, `z=${z}: IK не запускается на пропущенных кадрах`);
        assert.equal(animations, hz);
        assert.ok(Math.abs(elapsed - 1) < 1e-6);
    }
    world.noNikita = true;
    poses = animations = 0;
    World.prototype.updateNikitas.call(world, 1, 0);
    assert.equal(poses + animations, 0, 'скрытый двойник не обновляется');
});

test('пустой пул брызг отдыхает, подкат и приземление снова включают физику', async () => {
    const THREE = await import('../js/vendor/three.module.js');
    const { World } = await import('../js/world.js');
    const world = Object.create(World.prototype);
    const geometry = new THREE.BufferGeometry(), count = 80;
    const positions = new THREE.Float32BufferAttribute(new Float32Array(count * 3).fill(-50), 3);
    geometry.setAttribute('position', positions);
    world.dropPoints = new THREE.Points(geometry);
    world.dropPoints.visible = false;
    world.nextDrop = 0;
    let reads = 0;
    world.drops = Array.from({ length: count }, () => ({
        get visible() { reads++; return this.live; },
        set visible(value) { this.live = value; },
        position: new THREE.Vector3(), userData: { v: new THREE.Vector3() },
    }));
    for (let i = 0; i < 60; i++) world.updateDrops(1 / 60, .1);
    assert.equal(reads, 0, 'пустой пул не перебирается');
    assert.equal(positions.version, 0);
    for (const spawn of [() => world.spray(0, 0), () => world.splash(0, 0, 14)]) {
        const i = world.nextDrop;
        spawn();
        assert.equal(world.dropPoints.visible, true);
        world.updateDrops(1 / 60, .1);
        assert.ok(positions.getY(i) > 0);
        for (let frame = 0; frame < 90; frame++) world.updateDrops(1 / 60, .1);
        assert.equal(world.dropPoints.visible, false);
        assert.equal(positions.getY(i), -50);
        const previousReads = reads, version = positions.version;
        for (let frame = 0; frame < 60; frame++) world.updateDrops(1 / 60, .1);
        assert.equal(reads, previousReads);
        assert.equal(positions.version, version);
    }
});

test('ночные фонари: экономный режим обновляет пятно на дороге; конус включается с уровнем графики', async () => {
    const THREE = await import('../js/vendor/three.module.js');
    const { World } = await import('../js/world.js');
    const w = Object.create(World.prototype);
    w.mat = { pole: new THREE.MeshStandardMaterial(), sodium: new THREE.MeshBasicMaterial() };
    let geometryCopies = 0;
    const clone = THREE.BufferGeometry.prototype.clone;
    try {
        THREE.BufferGeometry.prototype.clone = function() { geometryCopies++; return clone.call(this); };
        w.makeStreetLamp(-1);
    } finally { THREE.BufferGeometry.prototype.clone = clone; }
    assert.equal(geometryCopies, 3, 'только три детали общего материала требуют объединения');
    const lamp = w.lampGlows[0];
    assert.ok(lamp.children.every(m => !m.matrixAutoUpdate));
    const instance = () => new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 1);
    w.lampPools = instance();
    w.lampCones = instance();
    w.tier = { lights: 1, far: 64 };
    for (let i = 0; i < 60; i++) {
        lamp.position.set(2, 0, -55 + i);
        w.updateLampGlow();
    }
    assert.equal(w.lampPools.instanceMatrix.version, 60);
    assert.equal(w.lampCones.instanceMatrix.version, 0);
    assert.equal(w.lampCones.count, 0);
    w.tier.lights = 2;
    w.updateLampGlow();
    assert.equal(w.lampCones.count, 1);
    assert.equal(w.lampCones.instanceMatrix.version, 1);
    const matrix = new THREE.Matrix4();
    w.lampCones.getMatrixAt(0, matrix);
    assert.ok(Math.abs(matrix.elements[12] - (lamp.position.x + lamp.userData.glowX)) < 1e-6);
    assert.equal(matrix.elements[14], lamp.position.z);
});
