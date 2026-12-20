import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= {};
globalThis.location ??= { search: '' };

const { ChaseMission, obstacleThreat } = await import('../js/chase-mission.js');

const LANES = [-2.5, 0, 2.5];

function makeObs(type, lane, z, extra = {}) {
    const defaults = {
        truck: { halfZ: 5.5, roof: 2.1, ramp: 3 },
        car: { halfZ: 2.2, oncoming: 6 },
        atm: { halfZ: 0.55 },
        block: { halfZ: 0.5 },
        cop: { halfZ: 0.3 },
        starbox: { halfZ: 0.5 },
        answer: { halfZ: 0.35 },
        dumpster: { halfZ: 0.55, top: 0.75 },
        roadblock: { halfZ: 0.5, top: 0.85 },
        barrier: { halfZ: 0.3 },
    };
    return {
        visible: true,
        position: { x: LANES[lane], y: 0, z },
        userData: { type, lane, ...(defaults[type] || { halfZ: 0.5 }), ...extra },
    };
}

test('obstacleThreat распознаёт все типы препятствий из world.js (КАМАЗ, авто, банкомат, блоки, таблички, баки, барьеры)', () => {
    const runnerZ = -15.5;
    for (const type of ['truck', 'car', 'atm', 'block', 'cop', 'starbox', 'answer']) {
        const th = obstacleThreat(makeObs(type, 1, -28), 1, LANES[1], runnerZ, 18);
        assert.ok(th, `${type} должен определяться`);
        assert.equal(th.solid, true, `${type} — твёрдое препятствие для объезда`);
        assert.equal(th.jumpable, false);
        assert.equal(th.duckable, false);
    }
    const dump = obstacleThreat(makeObs('dumpster', 1, -22), 1, LANES[1], runnerZ, 18);
    assert.equal(dump.jumpable, true);
    assert.equal(dump.solid, false);

    const bar = obstacleThreat(makeObs('barrier', 1, -22), 1, LANES[1], runnerZ, 18);
    assert.equal(bar.duckable, true);
    assert.equal(bar.solid, false);

    // Встречное авто оценивается с запасом на сближение (effDist < rawDist)
    const car = obstacleThreat(makeObs('car', 1, -30), 1, LANES[1], runnerZ, 18);
    assert.ok(car.effDist < car.dist, 'у встречной машины меньше эффективная дистанция');
});

test('Наташа за 10 секунд плотной дороги оббегает КАМАЗы, блоки, авто и перепрыгивает/пригибается без единого прохода сквозь препятствие', () => {
    const obstacles = [
        // Волна 1: КАМАЗ по центру + блок слева -> должна уйти вправо (lane 2)
        makeObs('truck', 1, -40),
        makeObs('block', 0, -38),
        // Волна 2: встречное авто справа + банкомат по центру -> должна уйти влево (lane 0)
        makeObs('car', 2, -62),
        makeObs('atm', 1, -60),
        // Волна 3: все 3 полосы заняты, слева и справа КАМАЗы, по центру бак -> должна перепрыгнуть бак
        makeObs('truck', 0, -88),
        makeObs('dumpster', 1, -84),
        makeObs('truck', 2, -88),
        // Волна 4: все 3 полосы заняты, по центру и справа ДПС/табличка, слева барьер -> должна пригнуться под барьер
        makeObs('barrier', 0, -110),
        makeObs('cop', 1, -110),
        makeObs('answer', 2, -110),
        // Волна 5: двойной КАМАЗ слева и по центру -> уйти вправо
        makeObs('truck', 0, -138),
        makeObs('truck', 1, -138),
        // Волна 6: ящик со звездой справа + встречная машина по центру -> уйти влево
        makeObs('starbox', 2, -162),
        makeObs('car', 1, -166),
    ];

    const game = { speed: 18, lane: 1, world: { lanes: LANES, obstacles } };
    const cm = new ChaseMission(game);
    cm.runnerLane = 1;
    cm.runnerX = LANES[1];
    cm.runnerZ = -15.5;

    let dodges = 0;
    let jumps = 0;
    let ducks = 0;
    const clips = [];
    const dt = 1 / 60;

    for (let f = 0; f < 660; f++) {
        for (const o of obstacles) {
            o.position.z += (game.speed + (o.userData.oncoming || 0)) * dt;
        }
        const prevLane = cm.runnerLane;
        const nav = cm.pickSafeLane(cm.runnerLane);
        if (nav.lane !== prevLane) {
            cm.runnerLane = nav.lane;
            dodges++;
        }
        if (nav.jump && cm.runnerY <= 0.01) {
            cm.runnerVY = 11.8;
            jumps++;
        }
        if (nav.duck) {
            if (cm.runnerDuck <= 0) ducks++;
            cm.runnerDuck = Math.max(cm.runnerDuck, 0.42);
        }
        const steer = nav.urgent ? 14.5 : 11.5;
        cm.runnerX += (LANES[cm.runnerLane] - cm.runnerX) * Math.min(1, dt * steer);
        if (cm.runnerY > 0 || cm.runnerVY > 0) {
            cm.runnerVY -= 32 * dt;
            cm.runnerY = Math.max(0, cm.runnerY + cm.runnerVY * dt);
            if (cm.runnerY === 0) cm.runnerVY = 0;
        }
        if (cm.runnerDuck > 0) cm.runnerDuck = Math.max(0, cm.runnerDuck - dt);

        // Проверяем реальное пересечение в кадре
        for (const o of obstacles) {
            const d = o.userData;
            if (Math.abs(o.position.x - cm.runnerX) >= 0.9) continue;
            const nearZ = o.position.z + d.halfZ;
            const farZ = o.position.z - d.halfZ;
            if (nearZ < cm.runnerZ - 0.2 || farZ > cm.runnerZ + 0.2) continue;
            if (d.top && cm.runnerY > d.top - 0.05) continue;
            if (d.type === 'barrier' && cm.runnerDuck > 0) continue;
            clips.push({ f, type: d.type, lane: d.lane, rx: Number(cm.runnerX.toFixed(2)), ry: Number(cm.runnerY.toFixed(2)), oz: Number(o.position.z.toFixed(2)) });
        }
    }

    assert.deepEqual(clips, [], `Наташа не должна проходить сквозь препятствия: ${JSON.stringify(clips.slice(0, 5))}`);
    assert.ok(dodges >= 4, `Ожидались перестроения Наташи, было ${dodges}`);
    assert.ok(jumps >= 1, `Ожидался прыжок через бак, было ${jumps}`);
    assert.ok(ducks >= 1, `Ожидался присед под барьер, было ${ducks}`);
});

test('stop(true) сохраняет плавный морф при входе в эфир, а stop("force") сбрасывает его', () => {
    const cm = new ChaseMission({ world: { lanes: LANES, obstacles: [] } });
    let cleared = 0;
    cm.clearMorph = () => { cleared++; };
    cm.morphStarted = true;

    cm.stop(true);
    assert.equal(cleared, 0);
    assert.equal(cm.morphStarted, true);

    cm.stop('force');
    assert.equal(cleared, 1);
    assert.equal(cm.morphStarted, false);
});
