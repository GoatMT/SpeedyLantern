import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { createShowroomScene } from '../src/showroom.js';

test('showroom scene creates a camera, car and display platform', () => {
  const engine = new NullEngine();
  try {
    const { scene, camera } = createShowroomScene(engine);
    assert.ok(camera);
    assert.ok(scene.getMeshByName('sculpted monocoque'));
    assert.ok(scene.getMeshByName('display platform'));
    assert.equal(scene.meshes.filter(mesh => mesh.name === 'slick tire').length, 4);
    scene.render();
    scene.dispose();
  } finally {
    engine.dispose();
  }
});
