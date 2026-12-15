import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../js/vendor/three.module.js';
import { CardGirls } from '../js/cards.js';
import { CARDS } from '../js/config.js';

test('Никита получает награду только за подбираемый слиток, один раз за встречу', t => {
    const scene = new THREE.Scene();
    const girl = new THREE.Group(), card = new THREE.Group(), glow = new THREE.SpriteMaterial();
    girl.add(card);
    scene.add(girl);
    const bubble = { hidden: true, style: { setProperty() {} } };
    girl.userData = { card, bubble, cardGlow: { material: glow }, cardHome: {
        parent: girl, p: card.position.clone(), r: card.rotation.clone(), s: card.scale.clone(),
    } };
    let wallet = 0, creditedQuests = 0, pickups = 0;
    const game = {
        distance: 0, lane: 0, state: 'playing', x: 0, y: 0, perk: { stink: true },
        world: { scene, lanes: [-2, 0, 2], flash() {} }, audio: { play() {} },
        profile: { addCards(n) { wallet += n; } }, quest() { creditedQuests++; }, cardFx() { pickups++; },
    };
    const girls = Object.assign(Object.create(CardGirls.prototype), {
        g: game, pool: [girl], banks: [{ ...CARDS.banks[0], glow }], bankI: 0, flying: [],
        cardMats() { return []; }, hint() {},
    });
    girls.reset();
    let roll = 0.1;
    t.mock.method(Math, 'random', () => roll);
    function encounter() {
        girls.spawn(-CARDS.tossAhead);
        game.lane = girl.userData.lane;
        const offered = card.visible;
        girls.update(CARDS.tossTime, 0);
        girls.update(0.01, 4);
        girl.userData.active = false;
        return offered;
    }
    assert.equal(encounter(), false);
    assert.deepEqual([girls.got, wallet, creditedQuests, pickups], [0, 0, 0, 0]);
    roll = 0.9;
    assert.equal(encounter(), true);
    assert.deepEqual([girls.got, wallet, creditedQuests, pickups], [1, 1, 1, 1]);
    game.perk = {};
    roll = 0.1;
    assert.equal(encounter(), true);
    assert.deepEqual([girls.got, wallet, creditedQuests, pickups], [2, 2, 2, 2]);
});
