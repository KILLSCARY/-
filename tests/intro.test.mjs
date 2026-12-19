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

test('в переписке Наташа Инфокоуч, гарантированный проигрыш на ставке, калькулятор связки и блокировка', async () => {
    const src = await read('../js/intro.js');
    for (const text of [
        'Наташа Инфокоуч', 'SCAM',
        'Привет, видела, ты заинтересовался биржей',
        'У меня ученики делают +40% в неделю на золоте',
        'Золото сейчас пойдёт вверх, я чувствую рынок. Давай со мной, пока не поздно',
        'const real = -pick;',
        'Не переживай, я знаю все схемы. Хочешь больше — вход стоит 5 000 ₽, плюс подарком тебе 4% в связочку подкинем',
        'Переверни её скрин',
        'Открой связку сам',
        'Понятно, дальше',
        'Заблокировать Наташу',
        'Вы заблокировали Наташу Инфокоуч',
        'Начать забег',
        'Пропустить интро',
    ]) {
        assert.ok(src.includes(text), text);
    }
});
