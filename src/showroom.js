import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { PointLight } from '@babylonjs/core/Lights/pointLight.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import '@babylonjs/core/Cameras/Inputs/arcRotateCameraPointersInput.js';

export function createShowroom(canvas, initialSettings) {
  const engine = new Engine(canvas, true, { alpha: true, preserveDrawingBuffer: false });
  const { scene, camera } = createShowroomScene(engine);
  camera.attachControl(canvas, true);
  let settings = initialSettings;
  function applySettings(next) {
    settings = next;
    const ratio = next.quality === 'low' ? 1.5 : next.quality === 'high' ? 1 : Math.max(1, window.devicePixelRatio / 1.5);
    engine.setHardwareScalingLevel(ratio);
  }
  applySettings(settings);
  let frame = 0;
  scene.onBeforeRenderObservable.add(() => {
    frame++;
    if (settings.motion && frame > 120 && !camera.inertialAlphaOffset && !camera.inertialBetaOffset) {
      camera.alpha += engine.getDeltaTime() * 0.000025;
    }
  });
  engine.runRenderLoop(() => scene.render());
  const resize = () => engine.resize();
  window.addEventListener('resize', resize);
  return {
    applySettings,
    dispose() { window.removeEventListener('resize', resize); scene.dispose(); engine.dispose(); }
  };
}

export function createShowroomScene(engine) {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  scene.ambientColor = new Color3(0.12, 0.15, 0.21);
  const camera = new ArcRotateCamera('showroom-camera', -0.9, 1.13, 11.8, new Vector3(0, 0.55, 0), scene);
  camera.lowerRadiusLimit = 8;
  camera.upperRadiusLimit = 16;
  camera.lowerBetaLimit = 0.65;
  camera.upperBetaLimit = 1.5;
  camera.panningSensibility = 0;
  camera.wheelPrecision = 80;
  const ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene);
  ambient.intensity = 0.85;
  ambient.groundColor = new Color3(0.18, 0.23, 0.32);
  const key = new DirectionalLight('key', new Vector3(-1, -2, 1), scene);
  key.intensity = 2;
  const rim = new PointLight('gold-rim', new Vector3(-3, 3, 2), scene);
  rim.diffuse = new Color3(1, 0.65, 0.18);
  rim.intensity = 32;
  const fill = new PointLight('blue-fill', new Vector3(2, 3, -3), scene);
  fill.diffuse = new Color3(0.35, 0.65, 1);
  fill.intensity = 25;

  function material(name, rgb, specular = 0.3, emissive = null) {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = new Color3(...rgb);
    mat.specularColor = new Color3(specular, specular, specular);
    mat.specularPower = 48;
    if (emissive) mat.emissiveColor = new Color3(...emissive);
    return mat;
  }
  const gold = material('championship gold', [0.96, 0.56, 0.09], 0.85);
  const lightGold = material('illuminated gold', [1, 0.68, 0.18], 0.6, [0.3, 0.14, 0.02]);
  const carbon = material('carbon', [0.055, 0.075, 0.105], 0.5);
  const rubber = material('rubber', [0.025, 0.03, 0.04], 0.08);
  const metal = material('machined alloy', [0.52, 0.59, 0.67], 0.85);
  const glass = material('visor', [0.055, 0.13, 0.19], 0.9);
  const floor = material('stage', [0.055, 0.075, 0.11], 0.25);
  const car = new Mesh('SL-01 display car', scene);
  function box(name, size, pos, mat, parent = car) {
    const mesh = MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
    mesh.position.set(...pos);
    mesh.material = mat;
    mesh.parent = parent;
    return mesh;
  }
  function tube(name, a, b, radius, mat, parent = car) {
    const start = new Vector3(...a), end = new Vector3(...b);
    const mesh = MeshBuilder.CreateTube(name, { path: [start, end], radius, tessellation: 8, cap: 3 }, scene);
    mesh.material = mat;
    mesh.parent = parent;
    return mesh;
  }
  function hull() {
    const sections = [
      [-2.05, 0.32, 0.37, 0.68], [-1.35, 0.59, 0.33, 0.91],
      [-0.55, 0.62, 0.32, 0.89], [0.15, 0.49, 0.30, 0.72],
      [1.05, 0.32, 0.25, 0.56], [2.15, 0.16, 0.23, 0.39]
    ];
    const positions = [], indices = [];
    for (const [x, w, bottom, top] of sections) {
      positions.push(x, bottom, -w * 0.72, x, bottom + (top-bottom)*0.55, -w,
        x, top, -w*0.55, x, top, w*0.55,
        x, bottom + (top-bottom)*0.55, w, x, bottom, w*0.72);
    }
    for (let i = 0; i < sections.length - 1; i++) {
      for (let j = 0; j < 6; j++) {
        const a = i*6+j, b = i*6+(j+1)%6, c = (i+1)*6+j, d = (i+1)*6+(j+1)%6;
        indices.push(a, b, c, b, d, c);
      }
    }
    indices.push(0,2,1,0,3,2,0,4,3,0,5,4,30,31,32,30,32,33,30,33,34,30,34,35);
    const normals = [];
    VertexData.ComputeNormals(positions, indices, normals);
    const data = new VertexData();
    data.positions = positions; data.indices = indices; data.normals = normals;
    const mesh = new Mesh('sculpted monocoque', scene);
    data.applyToMesh(mesh); mesh.material = gold; mesh.parent = car;
    gold.backFaceCulling = false;
  }
  hull();
  box('floor tray', [3.8, 0.07, 1.45], [-0.25, 0.27, 0], carbon);
  for (const side of [-1, 1]) {
    const pod = box('side pod', [1.35, 0.34, 0.40], [-0.8, 0.52, side*0.67], gold);
    pod.rotation.y = side * 0.10;
    box('side intake', [0.035, 0.18, 0.27], [-0.11, 0.55, side*0.67], carbon);
    box('pod stripe', [0.96, 0.018, 0.045], [-0.78, 0.705, side*0.73], carbon);
  }
  box('cockpit opening', [0.72, 0.035, 0.50], [-0.30, 0.895, 0], rubber);
  const helmet = MeshBuilder.CreateSphere('helmet', { diameter: 0.31, segments: 12 }, scene);
  helmet.position.set(-0.43, 1.04, 0); helmet.material = metal; helmet.parent = car;
  const visor = MeshBuilder.CreateSphere('visor', { diameter: 0.22, segments: 10 }, scene);
  visor.scaling.set(0.55, 0.55, 1.05);
  visor.position.set(-0.30, 1.06, 0); visor.material = glass; visor.parent = car;
  tube('halo left', [-0.62,0.94,-0.25],[-0.1,1.18,-0.22],0.036,carbon);
  tube('halo right', [-0.62,0.94,0.25],[-0.1,1.18,0.22],0.036,carbon);
  tube('halo cross', [-0.1,1.18,-0.22],[-0.1,1.18,0.22],0.036,carbon);
  tube('halo pillar', [-0.1,1.18,0],[0.08,0.73,0],0.03,carbon);
  box('front wing', [0.50,0.055,2.55], [2.02,0.19,0], carbon);
  box('front wing stripe', [0.10,0.025,2.40], [2.15,0.23,0], gold);
  box('rear wing', [0.47,0.09,2.15], [-2.02,1.03,0], carbon);
  box('rear wing gold edge', [0.08,0.045,2.12], [-2.22,1.09,0], gold);
  for (const side of [-1,1]) {
    box('front endplate', [0.54,0.21,0.045], [2.02,0.26,side*1.26], gold);
    box('rear endplate', [0.51,0.36,0.045], [-2.03,1.04,side*1.05], gold);
    box('wing support', [0.10,0.48,0.07], [-1.9,0.78,side*0.35], carbon);
  }
  for (const x of [-1.55, 1.30]) {
    for (const side of [-1,1]) {
      const z = side*0.99;
      tube('wishbone', [x-0.35,0.42,side*0.36],[x,0.40,z],0.028,metal);
      tube('wishbone', [x+0.25,0.38,side*0.35],[x,0.40,z],0.028,carbon);
      const tire = MeshBuilder.CreateCylinder('slick tire', { diameter: x<0 ? 0.83 : 0.75, height: x<0 ? 0.43 : 0.32, tessellation: 32 }, scene);
      tire.rotation.x = Math.PI/2; tire.position.set(x, x<0 ? 0.415 : 0.375, z);
      tire.material = rubber; tire.parent = car;
      const rimMesh = MeshBuilder.CreateCylinder('wheel rim', { diameter: 0.42, height: x<0 ? 0.44 : 0.33, tessellation: 20 }, scene);
      rimMesh.rotation.x = Math.PI/2; rimMesh.position.copyFrom(tire.position);
      rimMesh.material = metal; rimMesh.parent = car;
      const hub = MeshBuilder.CreateCylinder('hub', { diameter: 0.16, height: x<0 ? 0.45 : 0.34, tessellation: 12 }, scene);
      hub.rotation.x = Math.PI/2; hub.position.copyFrom(tire.position);
      hub.material = gold; hub.parent = car;
    }
  }
  const platform = MeshBuilder.CreateCylinder('display platform', { diameter: 9, height: 0.16, tessellation: 96 }, scene);
  platform.position.y = -0.09; platform.material = floor;
  for (const diameter of [8.75, 7.8]) {
    const ring = MeshBuilder.CreateTorus('stage ring', { diameter, thickness: diameter > 8 ? 0.025 : 0.012, tessellation: 96 }, scene);
    ring.position.y = 0.001; ring.material = diameter > 8 ? lightGold : metal;
  }
  return { scene, camera };
}
