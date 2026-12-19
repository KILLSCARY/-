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

test('интро показывается только новому игроку и запускает первую главу', async () => {
    const hub = await read('../js/hub.js');
    assert.match(hub, /!this\.p\.data\.introSeen && !this\.guide\.done/);
    assert.match(hub, /how === "run"[^\n]*this\.game\.start\(\)/);
    const profile = await read('../js/profile.js');
    assert.match(profile, /d\.introSeen = !!\(d\.introSeen \|\| now\.introSeen\)/);
});

test('в переписке есть всё, что объясняет разницу трейдинга и арбитража', async () => {
    const src = await read('../js/intro.js');
    for (const text of ['SCAM', 'Привет, видела, ты заинтересовался биржей', 'У меня ученики делают +40% в неделю на золоте',
        'Это угадайка', 'Переверни её скрин', 'Открой связку сам', 'Заблокировать', 'Начать забег', 'Пропустить интро']) {
        assert.ok(src.includes(text), text);
    }
});
