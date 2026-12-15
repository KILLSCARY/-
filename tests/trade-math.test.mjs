import test from 'node:test';
import assert from 'node:assert/strict';
import { pnl, pathAt, priceAt, leverState, leverRun, leverCrossing, arbResult, spreadOf } from '../js/trade-math.mjs';
import { LEARN } from '../js/config.js';

test('лонг зарабатывает на росте, шорт — на падении', () => {
    assert.equal(pnl(1, 100000, 10000, 10300), 3000);
    assert.equal(pnl(-1, 100000, 10000, 10300), -3000);
    assert.equal(pnl(-1, 100000, 10000, 9800), 2000);
    assert.equal(pnl(1, 100000, 10000, 9800), -2000);
});

test('путь цены: точный старт и итог, между точками — по прямой', () => {
    const pts = [[0, 0], [0.5, 0.04], [1, -0.02]];
    assert.equal(pathAt(pts, 0.25), 0.02);
    assert.equal(priceAt(pts, 10000, 0, 0.01), 10000);
    assert.equal(priceAt(pts, 10000, 1, 0.01), 9800);
});

test('плечо умножает и прибыль, и убыток; большое плечо закрывают до разворота цены', () => {
    assert.equal(leverState(10000, 5, 0.02).pl, 1000);
    assert.equal(leverState(10000, 5, -0.02).pl, -1000);
    const path = LEARN.lever.path;
    const x1 = leverRun(10000, 1, path), x20 = leverRun(10000, 20, path);
    assert.equal(x1.stoppedAt, null);
    assert.ok(x20.stoppedAt !== null && x20.calledAt !== null && x20.calledAt <= x20.stoppedAt);
    assert.equal(x20.pl, -8000);
    assert.ok(x1.pl > x20.pl);
});

test('первое пересечение порога на плавном графике совпадает с ценой ликвидации', () => {
    const { path, start } = LEARN.lever;
    const t = leverCrossing(path, 0.04);
    assert.ok(t > 0.3 && t < 0.75);
    assert.ok(leverCrossing(path, 0.025) < t);
    assert.equal(priceAt(path, start, t, 0, true), 9600);
    assert.equal(leverCrossing(path, 0.06), 0.75);
    assert.equal(leverCrossing(path, 0.08), null);
});

test('арбитраж: заработок на сокращении разницы, а при росте разницы — убыток', () => {
    const { open, scenarios } = LEARN.arb;
    const right = { moex: 1, forex: -1 }, wrong = { moex: -1, forex: 1 };
    const totals = scenarios.map((s) => arbResult(right, open, s.close).total);
    for (const [i, s] of scenarios.entries()) {
        const narrowed = spreadOf(s.close) < spreadOf(open);
        assert.equal(totals[i] > 0, narrowed, s.name);
        assert.equal(arbResult(wrong, open, s.close).total, -totals[i]);
    }
    assert.ok(totals.some((t) => t < 0), 'есть убыточный сценарий');
    assert.equal(arbResult(right, open, scenarios[0].close, 1, 10).fees, 40);
});

test('уроки тренажёра: верный ответ первым, id без повторов, у игр есть награда', () => {
    const ids = LEARN.steps.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const s of LEARN.steps) {
        assert.ok(s.reward > 0, s.id);
        if (s.kind !== 'lesson') continue;
        assert.ok(s.screens.length >= 2, s.id);
        const quiz = s.screens.find((x) => x.q);
        assert.ok(quiz && quiz.a.length >= 2 && quiz.ok && quiz.err, s.id);
    }
});

test('свопы съедают долгую связку, счёт без свопов выгоднее после нескольких ночей', async () => {
    const { costsNet } = await import('../js/trade-math.mjs');
    const { gross, accounts: { normal, noswap } } = LEARN.costs;
    assert.equal(costsNet(gross, normal.fee, normal.swap, 0).net, 480);
    assert.ok(costsNet(gross, normal.fee, normal.swap, 30).net < 0, 'за месяц свопы съели всё');
    const n = costsNet(gross, noswap.fee, noswap.swap, 10).net;
    assert.equal(n, costsNet(gross, noswap.fee, noswap.swap, 0).net, 'без свопов итог не зависит от ночей');
    assert.ok(costsNet(gross, normal.fee, normal.swap, 0).net > n && costsNet(gross, normal.fee, normal.swap, 10).net < n);
});

test('сканер: выгодные разницы не пересекаются и все умещаются в раунд', async () => {
    const { scanOpen } = await import('../js/trade-math.mjs');
    const { windows, life, round, assets } = LEARN.scanner;
    for (let i = 1; i < windows.length; i++) assert.ok(windows[i][0] >= windows[i - 1][0] + life, 'окна по очереди');
    assert.ok(windows.at(-1)[0] + life <= round);
    assert.ok(windows.every(([, a]) => a < assets.length));
    assert.deepEqual(scanOpen(windows, windows[0][0] + 0.1, life), { i: 0, asset: windows[0][1] });
    assert.equal(scanOpen(windows, 0, life), null);
});
