import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { readFile } from 'node:fs/promises';
import { createShowroomScene, loadCarAsset, SHOWROOM_CARS } from '../src/showroom.js';
import { createCircuitEnvironment } from '../src/circuit-scene.js';
import { TRACK_LIST } from '../src/tracks.js';

test('showroom scene creates a camera and circuit environment', () => {
  const engine = new NullEngine();
  try {
    const { scene, camera } = createShowroomScene(engine);
    assert.ok(camera);
    assert.ok(scene.getMeshByName('road surface'));
    assert.ok(scene.getMeshByName('armco rail'));
    scene.render();
    scene.dispose();
  } finally {
    engine.dispose();
  }
});

test('every selectable venue builds its own 3D environment and releases it cleanly', () => {
  const engine = new NullEngine();
  try {
    for (const track of TRACK_LIST) {
      const environment = createShowroomScene(engine, track.id);
      assert.ok(environment.scene.getMaterialByName(track.name+' circuit accent'));
      assert.ok(environment.scene.getMeshByName('road surface'));
      assert.ok(environment.scene.meshes.filter(mesh => mesh.name === 'track supporter').length >= 500,
        `${track.name} should have spectators around its circuit`);
      assert.ok(environment.scene.meshes.filter(mesh => mesh.name === 'trackside tree canopy').length >= 24,
        `${track.name} should have trackside trees`);
      const laterAsset = MeshBuilder.CreateBox('late car asset', { size: 1 }, environment.scene);
      environment.environment.dispose();
      assert.equal(environment.scene.getMeshByName('road surface'), null);
      assert.equal(environment.scene.getMeshByName('late car asset'), laterAsset);
      const replacement = createCircuitEnvironment(environment.scene, track.id);
      assert.ok(environment.scene.getMeshByName('road surface'));
      replacement.dispose();
      assert.equal(environment.scene.getMeshByName('late car asset'), laterAsset);
      environment.scene.dispose();
    }
  } finally {
    engine.dispose();
  }
});

for (const id of SHOWROOM_CARS) {
  test(`${id} loads with separate wheel and steering pivots`, async () => {
    const engine = new NullEngine();
    const { scene } = createShowroomScene(engine);
    try {
      const bytes = await readFile(new URL(`../public/models/${id}.glb`, import.meta.url));
      const container = await loadCarAsset(scene, new Uint8Array(bytes), {
        pluginExtension: '.glb', name: `${id}.glb`
      });
      const nodes = [...container.transformNodes, ...container.meshes];
      assert.equal(nodes.filter(n => n.name.startsWith('WHEEL_')).length, 4);
      assert.equal(nodes.filter(n => n.name.startsWith('STEER_F')).length, 2);
      assert.ok(container.meshes.length > 0);
      container.addAllToScene();
      scene.render();
      container.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
}
