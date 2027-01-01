import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { readFile } from 'node:fs/promises';
import { createShowroomScene, loadCarAsset, SHOWROOM_CARS } from '../src/showroom.js';
import { createCircuitEnvironment } from '../src/circuit-scene.js';
import { TRACK_LIST } from '../src/tracks.js';
import { applyPaint } from '../src/paint.js';
import { createStaggeredCubeUpdater } from '../src/staggered-reflections.js';

test('dynamic reflection updater renders one cube face per frame and wraps cleanly', () => {
  const faces = [], order = [];
  const observable = { notifyObservers: () => order.push('bind') };
  const renderer = {
    prepareRenderList: () => order.push('prepare'),
    initRender: () => order.push('init'),
    finishRender: () => order.push('finish')
  };
  const target = {
    isCube: true, _objectRenderer: renderer,
    onBeforeBindObservable: observable, onAfterUnbindObservable: observable,
    _renderToTarget: face => faces.push(face),
    getRenderWidth: () => 96, getRenderHeight: () => 96
  };
  const scene = { incrementRenderId() {}, resetCachedMaterial() {} };
  const update = createStaggeredCubeUpdater(scene, { cubeTexture: target }, 1);
  for (let frame = 0; frame < 7; frame++) update();
  assert.deepEqual(faces, [0, 1, 2, 3, 4, 5, 0]);
  assert.equal(order.filter(item => item === 'prepare').length, 7);
});

test('body paint gets layered clearcoat flakes while decal materials remain untouched', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const body = new PBRMaterial('Aurora GP paint', scene);
    const decal = new PBRMaterial('Number white sponsor', scene);
    const bodyMesh = MeshBuilder.CreateBox('body', {}, scene); bodyMesh.material = body;
    const decalMesh = MeshBuilder.CreateBox('decal', {}, scene); decalMesh.material = decal;
    applyPaint([bodyMesh, decalMesh], '#d02035', scene);
    assert.equal(body.clearCoat.isEnabled, true);
    assert.equal(body.clearCoat.intensity, 0.82);
    assert.ok(body.clearCoat.bumpTexture, 'paint receives a microflake normal map');
    assert.equal(body.albedoColor.toHexString(), '#D02035');
    assert.equal(decal.clearCoat.isEnabled, false, 'non-paint material stays unchanged');
    assert.equal(decal.albedoColor.toHexString(), '#FFFFFF', 'decal color stays authored');
  } finally {
    scene.dispose(); engine.dispose();
  }
});

function glbDocument(bytes) {
  assert.equal(bytes.toString('utf8', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a);
  return JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
}

function triangleCount(document) {
  return document.meshes.flatMap(mesh => mesh.primitives)
    .reduce((total, primitive) => total + (document.accessors[primitive.indices]?.count || 0), 0) / 3;
}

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

test('surface POM is restricted to details and switches to normal-map fallback outside High quality', () => {
  const engine = new NullEngine();
  try {
    const { scene, camera, environment } = createShowroomScene(engine);
    const kerb = scene.getMaterialByName('painted kerbs');
    const asphalt = scene.getMaterialByName('circuit asphalt');
    const cracks = scene.meshes.filter(mesh => mesh.name === 'braking-zone cracks');
    assert.ok(kerb.bumpTexture, 'kerbs retain a normal map for fallback');
    assert.ok(cracks.length > 0, 'selected corners have small braking-zone detail patches');
    assert.equal(asphalt.bumpTexture, null, 'continuous tyre contact surface has no POM height offset');
    assert.ok(cracks.every(mesh => {
      const positions = mesh.getVerticesData('position');
      return positions.every((value, index) => index % 3 !== 1 || value === 0.028);
    }), 'crack height detail stays shader-only on its shallow edge patches');
    environment.setParallaxQuality('high');
    camera.setTarget(new Vector3(0, 0, 0)); camera.setPosition(new Vector3(0, 4, 5));
    scene.render();
    assert.equal(kerb.useParallaxOcclusion, true, 'POM activates at close range on High');
    environment.setParallaxQuality('low'); scene.render();
    assert.equal(kerb.useParallax, false, 'lower preset returns to normal mapping');
    environment.dispose(); scene.dispose();
  } finally { engine.dispose(); }
});

test('solid foliage uses two-sided wrap lighting for sun through canopies', () => {
  const engine = new NullEngine();
  try {
    const { scene } = createShowroomScene(engine);
    const foliage = scene.getMaterialByName('leaf canopy');
    assert.equal(foliage.twoSidedLighting, true);
    assert.ok(foliage.emissiveColor.g > 0, 'subtle green wrap fill keeps shaded leaves readable');
    scene.dispose();
  } finally { engine.dispose(); }
});

test('every selectable venue builds its own 3D environment and releases it cleanly', () => {
  const engine = new NullEngine();
  try {
    for (const track of TRACK_LIST) {
      const environment = createShowroomScene(engine, track.id);
      assert.ok(environment.scene.getMaterialByName(track.name+' circuit accent'));
      assert.ok(environment.scene.getMeshByName('road surface'));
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
  test(`${id} LODs and collision proxy load with separate pivots`, async () => {
    const engine = new NullEngine();
    const { scene } = createShowroomScene(engine);
    try {
      const triangleCounts = [];
      for (let lod = 0; lod < 4; lod++) {
        const file = `${id}.lod${lod}.glb`;
        const bytes = await readFile(new URL(`../public/models/optimized/${file}`, import.meta.url));
        const document = glbDocument(bytes);
        assert.ok(document.extensionsRequired?.includes('EXT_meshopt_compression'), `${file} is Meshopt-compressed`);
        assert.ok(document.extensionsRequired?.includes('KHR_mesh_quantization'), `${file} has quantized vertex data`);
        triangleCounts.push(triangleCount(document));
        const container = await loadCarAsset(scene, new Uint8Array(bytes), { pluginExtension: '.glb', name: file });
        const nodes = [...container.transformNodes, ...container.meshes];
        assert.equal(nodes.filter(n => n.name.startsWith('WHEEL_')).length, 4, `${file} wheel pivots`);
        assert.equal(nodes.filter(n => n.name.startsWith('STEER_F')).length, 2, `${file} steering pivots`);
        assert.ok(container.meshes.length > 0, `${file} has visible geometry`);
        container.addAllToScene();
        if (lod === 0) {
          applyPaint(nodes, null, scene);
          const bodyPaint = nodes.find(n => /paint/i.test(n.material?.name || ''))?.material;
          assert.ok(bodyPaint?.clearCoat.isEnabled, `${file} body uses clearcoat paint`);
          assert.ok(bodyPaint.clearCoat.bumpTexture, `${file} body uses the microflake normal map`);
        }
        scene.render();
        container.dispose();
      }
      assert.ok(triangleCounts.every((count, i) => i === 0 || count < triangleCounts[i-1]), `${id} LODs reduce triangle count`);
      const collisionFile = `${id}.collision.glb`;
      const collisionBytes = await readFile(new URL(`../public/models/collision/${collisionFile}`, import.meta.url));
      const collision = await loadCarAsset(scene, new Uint8Array(collisionBytes), { pluginExtension: '.glb', name: collisionFile });
      assert.ok([...collision.transformNodes, ...collision.meshes].some(n => n.name.startsWith('COLLISION_')));
      assert.ok(collision.meshes.length > 0);
      collision.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
}
