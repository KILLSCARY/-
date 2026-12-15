import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CHASER, POLICE_OFFICER, CHAPTER_BOSSES, FIGHTERS, STORIES } from '../js/config.js';
import { World } from '../js/world.js';

const roles = [
    { id: 'mizulina', arena: 'models/mizulina.glb', portrait: 'mizulina.webp', street: CHASER,
        lite: 'models/obj/lite/inspector.glb', streetClips: [CHASER.run, CHASER.arrest] },
    { id: 'cop', arena: 'models/cop_fight.glb', portrait: 'cop.webp', street: POLICE_OFFICER,
        lite: 'models/obj/lite/cop.glb', streetClips: [POLICE_OFFICER.run, ...POLICE_OFFICER.idle] },
];

test('декорации у камеры не заслоняют бойцов и возвращаются после боя', () => {
    const bin = (side, z) => ({ position: { x: 0, y: 0, z }, visible: true, userData: { side, rig: {} } });
    const world = { nikitas: [bin(-1, 0), bin(-1, -20), bin(1, 2)], tier: { npc: 1 }, noNikita: true };
    World.prototype.updateNikitas.call(world, .016, 0, true);
    assert.deepEqual(world.nikitas.map(o => o.visible), [false, true, true]);
    World.prototype.updateNikitas.call(world, .016, 0, false);
    assert.deepEqual(world.nikitas.map(o => o.visible), [true, true, true]);
});

async function loadGlb(url) {
    const bytes = await readFile(new URL('../' + url.split('?')[0], import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
    return JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
}

test('прежние модели погони, патруля и ринга содержат нужные анимации', async () => {
    assert.equal(CHAPTER_BOSSES.find(b => b.id === 'inspector').model, CHASER.url);
    for (const { id, arena, portrait, street, lite, streetClips } of roles) {
        const fighter = FIGHTERS[id];
        assert.equal(fighter.model.split('?')[0], arena);
        assert.equal(FIGHTERS['free_' + id].model, fighter.model);
        for (const url of [street.url, lite]) {
            const model = await loadGlb(url);
            for (const name of streetClips) assert.ok(model.animations.some(a => a.name === name), url + '/' + name);
        }
        const gltf = await loadGlb(fighter.model);
        const durations = new Map(gltf.animations.map(clip => {
            assert.ok(clip.channels.some(c => c.target.path === 'rotation'), clip.name);
            return [clip.name, Math.max(...clip.samplers.map(s => gltf.accessors[s.input].max[0]))];
        }));
        const segments = Object.values(fighter.moves).flatMap(move =>
            move.seq ? [move, ...Object.values(move.seq)] : [move]);
        for (const segment of segments) {
            assert.ok(segment.from >= 0 && segment.from < segment.to, segment.clip);
            // Исходный клип уклона длится 31/24 с, в таблице приёмов конец округлён до 1,3 с.
            assert.ok(durations.get(segment.clip) + .01 >= segment.to, id + '/' + segment.clip);
        }
        assert.ok(durations.get('ko') > 0);
        assert.ok(gltf.nodes.some(node => node.skin === 0), 'rig drives the mesh');
        assert.equal(fighter.portrait.split('?')[0], 'img/heroes/' + portrait);
        const image = await readFile(new URL('../' + fighter.portrait.split('?')[0], import.meta.url));
        assert.equal(image.toString('ascii', 8, 12), 'WEBP');
    }
});

test('у Инфоцыганки одно имя в погоне, сюжете и свободном бою', () => {
    assert.equal(CHASER.hud, 'ИНФОЦЫГАНКА');
    assert.equal(STORIES[0].title, 'Инфоцыганка');
    for (const actor of [CHAPTER_BOSSES[0], FIGHTERS.mizulina, FIGHTERS.free_mizulina]) {
        assert.equal(actor.name, 'Инфоцыганка');
        assert.equal(actor.she, true);
    }
});

