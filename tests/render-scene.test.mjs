import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../js/vendor/three.module.js';
import { RenderScene } from '../js/render-scene.js';

test('скрытый район пропускает матрицы детей, но восстанавливает их при появлении', () => {
    const scene = new RenderScene();
    const district = new THREE.Group(), bone = new THREE.Bone(), mesh = new THREE.Object3D();
    district.add(bone); bone.add(mesh); scene.add(district);
    scene.position.set(3, 2, 1); district.position.set(2, 0, -9); bone.position.y = 2; mesh.position.x = 4;
    scene.updateMatrixWorld();
    const before = mesh.matrixWorld.clone();
    let updates = 0;
    const original = bone.updateMatrixWorld;
    bone.updateMatrixWorld = function(...args) { updates++; return original.apply(this, args); };
    district.visible = false;
    district.position.z = -20; bone.position.y = 3;
    scene.updateMatrixWorld(); scene.updateMatrixWorld();
    assert.equal(updates, 0);
    assert.deepEqual(mesh.matrixWorld.elements, before.elements);
    assert.equal(district.matrixWorld.elements[14], -19, 'корень доступен целям света');
    assert.deepEqual(mesh.getWorldPosition(new THREE.Vector3()).toArray(), [9, 5, -19], 'явные мировые запросы работают и в скрытой ветке');
    district.visible = true;
    scene.updateMatrixWorld();
    assert.equal(updates, 1);
    const actual = mesh.matrixWorld.clone();
    THREE.Scene.prototype.updateMatrixWorld.call(scene);
    assert.deepEqual(actual.elements, mesh.matrixWorld.elements, 'результат совпадает со стандартной сценой');
});

test('видимые скелеты, замороженные локальные матрицы и смена родителя совпадают с Three.js', () => {
    const scene = new RenderScene(), parent = new THREE.Group(), other = new THREE.Group();
    const rig = new THREE.Group(), bone = new THREE.Bone(), leaf = new THREE.Object3D();
    rig.add(bone); bone.add(leaf); parent.add(rig); scene.add(parent, other);
    parent.position.set(-3, 2, 5); parent.rotation.y = .7; rig.scale.setScalar(.2);
    bone.position.y = 3; bone.rotation.z = -.5; leaf.position.set(1, 2, 3);
    leaf.updateMatrix(); leaf.matrixAutoUpdate = false;
    const equivalent = () => {
        scene.updateMatrixWorld();
        const expected = [];
        scene.traverse(o => expected.push([...o.matrixWorld.elements]));
        THREE.Scene.prototype.updateMatrixWorld.call(scene);
        const actual = [];
        scene.traverse(o => actual.push([...o.matrixWorld.elements]));
        assert.deepEqual(actual, expected);
    };
    equivalent();
    other.add(rig); other.position.set(4, -2, 0); other.rotation.x = .3;
    scene.scale.setScalar(2); bone.rotation.z += 1;
    equivalent();
});
