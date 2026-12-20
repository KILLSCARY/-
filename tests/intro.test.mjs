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

test('журнал запускается до движка независимо от профиля, повторный вход сохраняет прогресс', async () => {
    const html = await read('../index.html');
    const opening = html.indexOf('import("./js/journal-entry.js")');
    assert.ok(opening >= 0 && opening < html.indexOf('import("./js/game.js")'));
    assert.match(html, /rel="preload"[^>]+fs_1_natasha\.jpg/);
    const hub = await read('../js/hub.js');
    assert.doesNotMatch(hub, /shouldShowIntro|return this\.showWelcome\(\)|delete d\.storyRouteDraft/);
    assert.match(hub, /await this\.game\.start\(/);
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

test('единый комикс-интро, воронка pmb-nss.com и ачивки 3D-раннера подключены, ачивки начисляются ровно один раз', async () => {
    const { showJournal } = await import('../js/journal.js');
    const { PMB_LINKS, CALC_TIERS, PMB_MODULES, openBookingSheet, openDetailsSheet } = await import('../js/pmb-offer.js');
    assert.equal(typeof showJournal, 'function');
    assert.equal(typeof openBookingSheet, 'function');
    assert.equal(typeof openDetailsSheet, 'function');
    assert.equal(CALC_TIERS.length, 4);
    assert.equal(PMB_MODULES.length, 7);
    assert.match(PMB_LINKS.yookassa, /^https:\/\/yookassa\.ru\//);
    assert.match(PMB_LINKS.lava, /^https:\/\/app\.lava\.top\//);
    assert.match(PMB_LINKS.supbot, /nss_supbot/);
    const html = await read('../index.html');
    assert.match(html, /css\/journal\.css/);
    assert.match(html, /css\/pmb-offer\.css/);
    const journal = await read('../js/journal.js');
    for (const art of [
        'fs_1_natasha.jpg', 'fs_2_pavel_entry.jpg', 'fs_11_natasha_busted.jpg', 'fs_7_night_chaos.jpg',
        'fs_8_scanner_screen.jpg', 'fs_10_swap_shield.jpg', 'fs_9_prop_vault.jpg',
        'fs_19_growth_calc.jpg', 'fs_20_bonuses_gift.jpg', 'fs_22_guarantee_handshake.jpg', 'fs_21_booking_ticket.jpg',
        'fs_12_team_launch.jpg',
    ]) {
        assert.ok(journal.includes(art), art);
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
