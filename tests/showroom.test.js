import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { readFile } from 'node:fs/promises';
import { createShowroomScene, loadCarAsset, SHOWROOM_CARS } from '../src/showroom.js';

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
