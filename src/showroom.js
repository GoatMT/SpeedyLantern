import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { createCircuitEnvironment, createVehicleShadow } from './circuit-scene.js';
import { applyPaint } from './paint.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/index.js';
import '@babylonjs/core/Cameras/Inputs/arcRotateCameraPointersInput.js';
import { registerLocalMeshoptDecoder } from './meshopt-decoder.js';

export const SHOWROOM_CARS = Object.freeze(['SL-03', 'SL-01', 'SL-02']);

export function createShowroomScene(engine, trackId) {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.70, 0.76, 0.78);
  scene.fogDensity = 0.0015;
  const camera = new ArcRotateCamera('showroom-camera', -0.95, 1.38, 6.8, new Vector3(-100, 0.65, 0), scene);
  camera.lowerRadiusLimit = 5.3;
  camera.upperRadiusLimit = 16;
  camera.lowerBetaLimit = 0.65;
  camera.upperBetaLimit = 1.5;
  camera.panningSensibility = 0;
  camera.wheelPrecision = 80;
  const ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene);
  ambient.intensity = 0.85;
  ambient.groundColor = new Color3(0.31, 0.32, 0.29);
  const key = new DirectionalLight('late afternoon sun', new Vector3(-1, -1.5, 0.6), scene);
  key.diffuse = new Color3(1, 0.89, 0.72);
  key.intensity = 1.3;
  const environment = createCircuitEnvironment(scene, trackId);
  const vehicleRoot = new TransformNode('showroom vehicle', scene);
  vehicleRoot.position.set(-100, 0.025, 0);
  vehicleRoot.rotation.y = Math.PI;
  const shadow = createVehicleShadow(scene);
  shadow.position.set(-100, 0.045, 0);
  return { scene, camera, vehicleRoot, environment };
}

export async function loadCarAsset(scene, source, options = {}) {
  registerLocalMeshoptDecoder();
  return LoadAssetContainerAsync(source, scene, options);
}

export function createShowroom(canvas, initialSettings, initialTrackId = 'lantern-park') {
  const engine = new Engine(canvas, true, { alpha: true, preserveDrawingBuffer: false });
  const { scene, camera, vehicleRoot, environment: initialEnvironment } = createShowroomScene(engine, initialTrackId);
  let activeTrack = initialTrackId;
  let environment = initialEnvironment;
  camera.attachControl(canvas, true);
  let settings = initialSettings, current = null, request = 0, disposed = false;
  let wheels = [], steering = [], elapsed = 0;
  function applySettings(next) {
    settings = next;
    const ratio = next.quality === 'low' ? 1.5 : next.quality === 'high' ? 1 : Math.max(1, window.devicePixelRatio / 1.5);
    engine.setHardwareScalingLevel(ratio);
    environment.setShadowFilter(next.quality === 'high' ? 'pcss' : 'pcf');
    environment.setParallaxQuality(next.quality);
  }
  function selectTrack(trackId) {
    if (trackId === activeTrack) return;
    environment.dispose();
    environment = createCircuitEnvironment(scene, trackId);
    environment.setShadowFilter(settings.quality === 'high' ? 'pcss' : 'pcf');
    environment.setParallaxQuality(settings.quality);
    activeTrack = trackId;
    for (const mesh of current?.meshes || []) environment.addShadowCaster(mesh);
  }
  async function selectCar(id, paint) {
    if (!SHOWROOM_CARS.includes(id)) throw new Error('Unknown showroom car.');
    const ticket = ++request;
    const url = new URL(`${import.meta.env.BASE_URL}models/optimized/${id}.lod0.glb`, document.baseURI).href;
    const container = await loadCarAsset(scene, url);
    if (disposed || ticket !== request) { container.dispose(); return false; }
    current?.dispose();
    current = container;
    current.addAllToScene();
    const nodes = [...current.transformNodes, ...current.meshes];
    for (const mesh of current.meshes) environment.addShadowCaster(mesh);
    applyPaint(nodes, paint, scene);
    for (const node of nodes.filter(n => !n.parent)) node.parent = vehicleRoot;
    wheels = nodes.filter(node => node.name.startsWith('WHEEL_'));
    steering = nodes.filter(node => node.name.startsWith('STEER_F'));
    for (const node of [...wheels, ...steering]) {
      node.rotationQuaternion = null;
      node.rotation.set(0, 0, 0);
    }
    return true;
  }
  applySettings(settings);
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime(), 50) / 1000;
    if (!settings.motion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    elapsed += dt;
    if (!camera.inertialAlphaOffset && !camera.inertialBetaOffset && elapsed < 4) {
      camera.alpha += Math.cos(elapsed * 1.5) * dt * 0.025;
    }
  });
  const render = () => scene.render();
  engine.runRenderLoop(render);
  const resize = () => engine.resize();
  window.addEventListener('resize', resize);
  return {
    applySettings, selectCar, selectTrack,
    setActive(active) {
      if (active) { engine.resize(); engine.runRenderLoop(render); }
      else engine.stopRenderLoop(render);
    },
    dispose() {
      disposed = true; request++;
      window.removeEventListener('resize', resize);
      current?.dispose(); environment.dispose(); scene.dispose(); engine.dispose();
    }
  };
}
