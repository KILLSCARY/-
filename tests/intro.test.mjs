import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { showIntro } from '../js/intro.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('интро подключено и не трогает DOM при импорте', async () => {
    assert.equal(typeof showIntro, 'function');
    const html = await read('../index.html');
    assert.match(html, /css\/intro\.css/);
    await assert.doesNotReject(read('../img/intro/skyline.jpg'));
    await assert.doesNotReject(read('../img/intro/pavel_gold_57k.jpg'));
});

test('интро стартует сразу на 100% загрузки только у нового игрока и запускает первую главу', async () => {
    const hub = await read('../js/hub.js');
    assert.match(hub, /!this\.p\.data\.introSeen && !this\.guide\.done/);
    assert.match(hub, /async startBootIntro\(/);
    assert.match(hub, /how === "run"[^\n]*this\.game\.start\(\)/);
    const game = await read('../js/game.js');
    assert.match(game, /this\.hub\?\.startBootIntro\?\.\(\)/);
    const profile = await read('../js/profile.js');
    assert.match(profile, /d\.introSeen = !!\(d\.introSeen \|\| now\.introSeen\)/);
});

test('ставка Наташи всегда идёт против выбора игрока, а в чате есть чек, блок и +57 000 ₽ Павла', async () => {
    const src = await read('../js/intro.js');
    assert.match(src, /const real = -pick;/);
    for (const control of [
        'Пропустить интро', 'Открыть сообщения', 'SCAM', 'data-g="1"', 'data-g="-1"',
        'вход стоит 5 000 ₽', 'Переверни её скрин', '−211 000 ₽', '−27 000 ₽',
        'Заблокировать Наташу', 'Вы заблокировали Наташу Инфокоуч',
        '+57.000Р ЧИСТЫМИ С АРБИТРАЖА ЗОЛОТА', 'наши знания/система+софт+связи',
        'data-l="m"', 'data-l="f"', 'Понятно, дальше', 'Начать забег',
    ]) assert.ok(src.includes(control), control);
});

test('каналы в списке чатов висят для атмосферы и не открываются', async () => {
    const src = await read('../js/intro.js');
    assert.match(src, /if \(!c \|\| c\.channel\) return;/);
    assert.match(src, /pi-dlg-static/);
});

test('сканер складывает результаты трёх сделок после комиссий и завершает забег', async () => {
    const { ScannerMission } = await import('../js/scanner-mission.js');
    const noop = () => {};
    const game = { x: 0, distance: 0, world: { flash: noop, splash: noop, ring: noop }, fx: {}, kick: noop, audio: { play: noop } };
    const mission = new ScannerMission(game);
    mission.q = () => ({ style: {} });
    const receipts = [];
    mission.showToast = (title, formula) => receipts.push(formula.replace(/\s/g, ' '));
    let total = 0;
    for (const [index, spread] of [320, 420, 520].entries()) {
        mission.collectDeal(index);
        total += spread * 50 - 2000;
        assert.equal(mission.profit, total);
        assert.equal(receipts[index], `${spread} ₽ × 50 г − 2 000 ₽`);
        assert.equal(mission.finishing, index === 2);
    }
    assert.equal(total, 57000);
});

test('единый комикс-интро и ачивки 3D-раннера подключены, ачивки начисляются ровно один раз', async () => {
    const { showComicIntro } = await import('../js/comic-intro.js');
    assert.equal(typeof showComicIntro, 'function');
    const html = await read('../index.html');
    assert.match(html, /css\/comic-intro\.css/);
    for (const art of ['fs_1_natasha.jpg', 'fs_2_pavel_entry.jpg', 'fs_3_pies.jpg', 'fs_4_gold.jpg', 'fs_5_system.jpg', 'fs_6_moscowcity.jpg']) {
        await assert.doesNotReject(read(`../img/comic/${art}`));
    }
    const { achList, achReady, achClaim } = await import('../js/achievements.mjs');
    const data = { introSeen: true, bestDist: 620, earned: 1600, chests: 0, heroes: ['speedy'] };
    assert.equal(achReady(data), 3);
    assert.equal(achClaim(data, 'comic'), 300);
    assert.equal(achClaim(data, 'comic'), 0);
    assert.equal(achReady(data), 2);
    assert.equal(achList(data).find((a) => a.id === 'dist500').done, true);
    assert.equal(achList(data).find((a) => a.id === 'dist1500').done, false);
});
