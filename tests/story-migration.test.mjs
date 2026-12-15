import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = {};
globalThis.location = { search: '' };
globalThis.localStorage = { getItem() { return null; }, setItem() {} };

const { Profile } = await import('../js/profile.js');
const { CHAPTERS, QUESTIONS, STORIES } = await import('../js/config.js');
const { STORY_ROUTES } = await import('../js/story-routes.mjs');
const { RUN_OBJECTIONS } = await import('../js/run-objections.mjs');

test('12 возражений доступны в сюжетных забегах по прежним ключам наград', () => {
    const prompts = new Set();
    for (const story of STORIES) {
        const cards = story.after ? [...story.questions, story.after] : story.questions;
        assert.equal(story.questions.length, story.chapter === 1 ? 3 : 4);
        assert.equal(cards.length, 4);
        cards.forEach((card, index) => {
            assert.equal(card.id, `${story.chapter}.${index + 1}`);
            assert.equal(card.q, RUN_OBJECTIONS[story.chapter][index].q);
            assert.ok(card.explain.trim());
            assert.equal(card.a.length, 3);
            assert.equal(new Set(card.a).size, 3);
            assert.ok(card.a.every(answer => answer.trim().length > 0));
            prompts.add(card.q);
        });
    }
    assert.equal(prompts.size, 12);
    assert.ok(QUESTIONS.some(card => card.q.includes('4 000 ₽') && card.a[0] === '200 ₽'));
    assert.ok(QUESTIONS.some(card => card.q.includes('выписке') && card.a[0] === '−300 ₽'));
});

test('в каждой главе есть игровая сцена и оба прежних пути с сохранёнными исходами', () => {
    assert.deepEqual(CHAPTERS.map(c => c.boss), ['mizulina', 'cop', 'pavel']);
    assert.deepEqual(STORIES.map(s => s.chapter), [1, 2, 3]);
    for (const story of STORIES) {
        const { routes } = STORY_ROUTES[story.id];
        assert.equal(new Set(routes.map(r => r.id)).size, 3);
        assert.equal(routes.filter(r => r.activity).length, 1);
        assert.equal(routes.filter(r => !r.activity).length, 2);
        for (const route of routes) {
            assert.ok(route.choices.some(c => c.success && c.outcome));
            if (route.activity) {
                for (const ending of route.choices) assert.ok(route.steps.includes(ending.atStep));
            } else assert.ok(route.choices.some(c => !c.success && c.outcome));
            assert.equal(new Set(route.choices.map(c => c.id)).size, route.choices.length);
            if (!story.final) assert.ok(STORY_ROUTES[story.id + 1].callbacks[route.id]);
        }
    }
});

test('старый профиль сохраняет валюту, награды, фразы и пройденные сюжетные бои', async () => {
    const p = new Profile(); await p.ready;
    p.load({ beaten: 4, story: 1, earned: 52000, usdt: 42, chests: 2, bossPaid: { 1: 1 }, heroes: ['sasha'] });
    assert.equal(p.chapter().index, 1);
    assert.equal(p.data.story, 1);
    assert.equal(p.data.usdt, 42);
    assert.equal(p.data.chests, 2);
    assert.deepEqual(p.data.bossPaid, { 1: 1 });
    assert.ok(p.phrases().includes('ИНВЕСТИЦИЯ'));
    p.load(p.data);
    assert.equal(p.chapter().index, 1);
    p.beatBoss();
    assert.equal(p.chapter().index, 2);
});

test('пройденный старый финал остаётся завершённым', async () => {
    const p = new Profile(); await p.ready;
    p.load({ beaten: 5, story: 3, exam: true, usdt: 500 });
    assert.equal(p.chapter().done, true);
    assert.equal(p.data.usdt, 500);
});

test('облако новее: прогресс «Тренажёра» объединяется, а не затирается', async () => {
    const p = new Profile(); await p.ready;
    p.data.learn = { done: { asset: 1 }, mistakes: { asset: 2 }, time: 60, sent: { open: 1 } };
    const was = { t: 1 }, now = { t: 2, learn: { done: { quote: 1 }, mistakes: { asset: 1, long: 3 }, time: 30 } };
    p.carry(was, now);
    assert.deepEqual(p.data.learn.done, { asset: 1, quote: 1 });
    assert.deepEqual(p.data.learn.mistakes, { asset: 2, long: 3 });
    assert.equal(p.data.learn.time, 60);
});

test('главы 2 и 3 ссылаются на существующие мини-игры «Тренажёра», события проходят проверку сервера', async () => {
    const { LEARN } = await import('../js/config.js');
    const { EVENT_RE } = await import('../api/_lib/config.mjs');
    const games = LEARN.steps.filter((s) => s.kind === 'game').map((s) => s.id);
    for (const s of STORIES.filter((x) => x.learn)) assert.ok(games.includes(s.learn), s.learn);
    const names = ['open', ...LEARN.steps.flatMap((s) => [s.id, `start-${s.id}`, `miss-${s.id}`]), ...LEARN.ranks.map((r) => `rank-${r.id}`)];
    for (const n of names) assert.match(`learn:${n}`, EVENT_RE);
});
