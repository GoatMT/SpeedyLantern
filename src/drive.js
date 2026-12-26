import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { loadCarAsset } from './showroom.js';
import { createVehicle, stepVehicle, FIXED_STEP } from './physics/vehicle.js';
import { FixedClock, collidePractice } from './physics/practice.js';
import { createCircuitEnvironment, createVehicleShadow } from './circuit-scene.js';
import { applyPaint } from './paint.js';
import { nearestCircuit } from './physics/circuit.js';
import { createRace, tickRace, raceStandings, rivalPose, collideRivals } from './physics/race.js';
import { DEFAULT_TRACK, getTrack } from './tracks.js';
import { activeGamepad, readGamepad } from './gamepad.js';

export function normalizeDriveSettings(value = {}) {
  return {
    layout: value.layout === 'arrows' ? 'arrows' : 'wasd',
    gearbox: value.gearbox === 'manual' ? 'manual' : 'automatic',
    weather: value.weather === 'wet' ? 'wet' : 'dry',
    onScreen: value.onScreen === 'always' ? 'always' : 'auto'
  };
}

function createEngineSound() {
  let context, oscillator, gain, filter;
  return {
    start() {
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        if (!context) {
          context = new Audio();
          oscillator = context.createOscillator();
          oscillator.type = 'sawtooth';
          filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 450;
          gain = context.createGain(); gain.gain.value = 0;
          oscillator.connect(filter); filter.connect(gain); gain.connect(context.destination); oscillator.start();
        }
        if (context.state === 'suspended') context.resume().catch(() => {});
      } catch { /* Audio is optional. */ }
    },
    update(rpm, audible) {
      if (!context) return;
      const t = context.currentTime;
      oscillator.frequency.setTargetAtTime(35 + rpm / 65, t, 0.05);
      filter.frequency.setTargetAtTime(250 + rpm / 8, t, 0.08);
      gain.gain.setTargetAtTime(audible ? 0.025 : 0, t, 0.08);
    },
    dispose() { if (context) context.close().catch(() => {}); }
  };
}

export function createDrive(canvas, hud, options) {
  const engine = new Engine(canvas, true, { alpha: true, preserveDrawingBuffer: false });
  const scale = options.quality === 'low' ? 1.6 : options.quality === 'high' ? 1 : Math.max(1, window.devicePixelRatio/1.5);
  engine.setHardwareScalingLevel(scale);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = options.clarity ? 0.001 : 0.0018;
  scene.fogColor = new Color3(0.70, 0.76, 0.78);
  const camera = new FreeCamera('chase camera', new Vector3(-108, 3.1, -0.01), scene);
  camera.minZ = 0.1; camera.maxZ = 700;
  const ambient = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  ambient.intensity = 0.85;
  ambient.groundColor = new Color3(0.31, 0.32, 0.29);
  const sun = new DirectionalLight('sun', new Vector3(-1, -2, 1), scene);
  sun.diffuse = new Color3(1, 0.89, 0.72);
  sun.intensity = 1.3;
  let trackId = getTrack(options.trackId || DEFAULT_TRACK).id;
  let environment = createCircuitEnvironment(scene, trackId), asphalt = environment.asphalt;
  const root = new TransformNode('vehicle motion', scene);
  const shadow = createVehicleShadow(scene);
  const smokeMat = new StandardMaterial('tire smoke', scene);
  smokeMat.diffuseColor = new Color3(0.65, 0.68, 0.72); smokeMat.alpha = options.clarity ? 0.14 : 0.22;
  const smoke = Array.from({ length: 16 }, () => {
    const mesh = MeshBuilder.CreateSphere('smoke puff', { diameter: 1, segments: 5 }, scene);
    mesh.material = smokeMat; mesh.isVisible = false;
    return { mesh, life: 0 };
  });
  let puff = 0, smokeTime = 0;
  let vehicle = createVehicle(options.car, trackId), prefs = normalizeDriveSettings(options.preferences);
  const raceOptions = { tier: options.tier, seed: options.seed, exclude: options.exclude, trackId };
  let mode = 'race', race = createRace(raceOptions);
  const rivals = [], rivalMaterials = [];
  let paused = true, disposed = false, loaded = false, container, wheels = [], steering = [];
  let gearShift = 0, shake = 0, lastImpact = 0, cameraMode = 0;
  let hudTime = 0;
  const keys = new Set(), taps = new Map(), touch = new Set(), touchTaps = new Map(), clock = new FixedClock(FIXED_STEP);
  const sound = createEngineSound();
  const cameraName = () => ['Chase', 'Close', 'Cockpit'][cameraMode];
  function cycleCamera() {
    cameraMode = (cameraMode + 1) % 3;
    options.onCamera?.(cameraName());
    return cameraName();
  }
  const onKey = event => {
    if (event.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA|BUTTON/.test(event.target.tagName)) return;
    const fallback = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', q: 'KeyQ', e: 'KeyE',
      r: 'KeyR', c: 'KeyC', ' ': 'Space', Shift: 'ShiftLeft', Escape: 'Escape',
      ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight' };
    const code = (event.code && event.code !== 'Unidentified' ? event.code : null) ||
      fallback[event.key] || fallback[String(event.key).toLowerCase()];
    const allowed = ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyQ','KeyE','KeyR','KeyC','Escape'];
    if (!allowed.includes(code)) return;
    event.preventDefault();
    if (event.type === 'keydown') {
      if (!event.repeat) {
        // The capture-phase Escape handler in drive-ui owns pause/resume.
        // Leaving this branch inert avoids toggling twice when resuming.
        if (code === 'Escape') return;
        if (paused) return;
        if (code === 'KeyC') { cycleCamera(); return; }
        if (code === 'KeyQ') gearShift = -1;
        if (code === 'KeyE') gearShift = 1;
        if (code === 'KeyR') reset();
        taps.set(code, 8);
      }
      keys.add(code);
    } else {
      keys.delete(code);
    }
  };
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
  const blur = () => { keys.clear(); taps.clear(); touch.clear(); touchTaps.clear(); if (!paused) options.onPause(); };
  window.addEventListener('blur', blur);
  const resize = () => engine.resize();
  window.addEventListener('resize', resize);
  function reset() {
    vehicle = createVehicle(options.car, trackId); keys.clear(); taps.clear(); touch.clear(); touchTaps.clear(); clock.reset(); gearShift = 0;
    race = createRace(raceOptions);
  }
  function readInput() {
    const a = prefs.layout === 'arrows' ? ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'] : ['KeyW','KeyS','KeyA','KeyD'];
    const held = key => keys.has(key) || taps.has(key);
    const touched = key => touch.has(key) || touchTaps.has(key);
    const pad = activeGamepad();
    const analog = readGamepad(pad);
    const digitalSteer = +(held(a[2]) || touched('left')) - +(held(a[3]) || touched('right'));
    const input = {
      throttle: Math.max(+(held(a[0]) || touched('gas')), analog?.throttle || 0),
      brake: Math.max(+(held(a[1]) || touched('brake')), analog?.brake || 0),
      steer: analog?.steer || digitalSteer,
      boost: held('ShiftLeft') || held('ShiftRight') || touched('boost') || !!analog?.boost,
      handbrake: held('Space') || touched('handbrake') || !!analog?.handbrake,
      manual: prefs.gearbox === 'manual', shift: gearShift
    };
    for (const [key, steps] of taps) {
      if (steps <= 1) taps.delete(key); else taps.set(key, steps - 1);
    }
    for (const [key, steps] of touchTaps) {
      if (steps <= 1) touchTaps.delete(key); else touchTaps.set(key, steps - 1);
    }
    gearShift = 0;
    return input;
  }
  function render() {
    if (!paused && loaded) {
      clock.advance(engine.getDeltaTime()/1000, dt => {
        if (paused) return;
        if (mode === 'race' && race.countdown > 0) { tickRace(race, vehicle, dt); return; }
        stepVehicle(vehicle, readInput(), dt, prefs.weather);
        collidePractice(vehicle, trackId);
        if (mode === 'race') {
          collideRivals(race, vehicle);
          tickRace(race, vehicle, dt);
          if (race.finished) {
            paused = true;
            options.onFinish?.({ position: raceStandings(race).findIndex(r => r.player)+1,
              elapsed: race.elapsed, total: race.rivals.length+1, trackId });
          }
        }
      });
    }
    const c = Math.cos(vehicle.heading), s = Math.sin(vehicle.heading);
    root.position.set(vehicle.x, 0.025, vehicle.z);
    root.rotation.y = Math.PI - vehicle.heading;
    root.rotation.z = Math.max(-0.025, Math.min(0.025, vehicle.acceleration * 0.001));
    root.setEnabled(cameraMode !== 2);
    shadow.isVisible = cameraMode !== 2;
    for (let i = 0; i < rivals.length; i++) {
      const { node } = rivals[i], rival = race.rivals[i], pose = rivalPose(rival, trackId);
      node.setEnabled(mode === 'race');
      node.position.set(pose.x, 0.025, pose.z);
      node.rotation.y = Math.PI-pose.heading;
    }
    shadow.position.set(vehicle.x, 0.035, vehicle.z);
    shadow.rotation.z = vehicle.heading;
    for (const w of wheels) w.rotation.z += vehicle.forward * Math.min(engine.getDeltaTime(), 50)/1000/0.4;
    for (const w of steering) w.rotation.y = -vehicle.steer;
    const dt = Math.min(engine.getDeltaTime()/1000, 0.05);
    if (!paused && vehicle.slipping && prefs.weather === 'dry') {
      smokeTime += dt;
      if (smokeTime > (options.clarity ? 0.085 : 0.045)) {
        smokeTime = 0;
        const particle = smoke[puff++ % smoke.length];
        particle.life = 0.7;
        particle.mesh.position.set(vehicle.x-c*1.6, 0.35, vehicle.z-s*1.6);
        particle.mesh.isVisible = true;
      }
    }
    for (const particle of smoke) {
      if (particle.life <= 0) continue;
      particle.life -= dt;
      if (particle.life <= 0) { particle.mesh.isVisible = false; continue; }
      const size = 0.18 + (0.7-particle.life)*1.5;
      particle.mesh.scaling.set(size, size*0.65, size);
      particle.mesh.position.y += dt*0.18;
    }
    if (vehicle.impact > lastImpact) shake = vehicle.impact * 0.24;
    lastImpact = vehicle.impact; shake *= Math.exp(-8*dt);
    const distance = cameraMode === 0 ? 8.2 : cameraMode === 1 ? 5.2 : -0.8;
    const height = cameraMode === 0 ? 3.15 : cameraMode === 1 ? 1.9 : 1.05;
    const desired = new Vector3(vehicle.x-c*distance + Math.sin(performance.now()*0.06)*shake, height+shake*0.5, vehicle.z-s*distance);
    camera.position = Vector3.Lerp(camera.position, desired, 1-Math.exp(-9*dt));
    // Keep the chase camera inside the guardrails when the car runs wide.
    const cameraTrack = nearestCircuit(camera.position.x, camera.position.z, trackId);
    const barrierDistance = getTrack(trackId).barrierDistance;
    if (cameraTrack.distance > barrierDistance-1) {
      const scale = (barrierDistance-1)/cameraTrack.distance;
      camera.position.x = cameraTrack.x+(camera.position.x-cameraTrack.x)*scale;
      camera.position.z = cameraTrack.z+(camera.position.z-cameraTrack.z)*scale;
    }
    camera.setTarget(new Vector3(vehicle.x+c*3, 0.65, vehicle.z+s*3));
    scene.render();
    sound.update(vehicle.rpm, !paused && options.sound);
    hudTime += dt;
    if (hudTime < 0.1) return;
    hudTime = 0;
    options.onTelemetry?.({ speed: Math.abs(vehicle.forward)*3.6, steer: Math.abs(vehicle.steer),
      tireWear: vehicle.tireWear,
      progress: nearestCircuit(vehicle.x, vehicle.z, trackId).progress,
      race: mode === 'race' ? { countdown: Math.ceil(race.countdown),
        lap: Math.min(race.laps, Math.floor(race.playerDistance/race.lapLength)+1),
        laps: race.laps, elapsed: race.elapsed, standings: raceStandings(race) } : null,
      braking: keys.has(prefs.layout === 'arrows' ? 'ArrowDown' : 'KeyS') || touch.has('brake') });
    hud.querySelector('[data-hud=speed]').textContent = Math.round(Math.abs(vehicle.forward)*3.6);
    hud.querySelector('[data-hud=gear]').textContent = vehicle.gear === 0 ? 'R' : vehicle.gear;
    hud.querySelector('[data-hud=rpm]').textContent = Math.round(vehicle.rpm);
    hud.querySelector('[data-hud=damage]').textContent = Math.round(vehicle.damage) + '%';
    hud.querySelector('[data-hud=temp]').textContent = Math.round(vehicle.tireTemp) + '°C';
    hud.querySelector('[data-hud=wear]').textContent = Math.round(vehicle.tireWear) + '%';
    hud.querySelector('[data-hud=boost]').style.width = vehicle.boost + '%';
    hud.querySelector('[data-hud=surface]').textContent = vehicle.slipping ? 'TIRE SLIP' : prefs.weather === 'wet' ? 'WET' : 'DRY';
  }
  engine.runRenderLoop(render);
  function applyWeather() {
    const wet = prefs.weather === 'wet';
    asphalt.diffuseColor = wet ? new Color3(0.15, 0.18, 0.21) : new Color3(0.24, 0.25, 0.26);
    asphalt.specularColor = wet ? new Color3(0.55, 0.60, 0.68) : new Color3(0.08, 0.08, 0.08);
    asphalt.specularPower = wet ? 64 : 16;
  }
  applyWeather();
  const ready = (async () => {
    const url = new URL(`${import.meta.env.BASE_URL}models/${options.car}.glb`, document.baseURI).href;
    const asset = await loadCarAsset(scene, url);
    if (disposed) { asset.dispose(); return; }
    container = asset; container.addAllToScene();
    const colors = [[0.035,0.23,0.54],[0.90,0.45,0.04],[0.06,0.42,0.23],[0.42,0.08,0.46],[0.58,0.62,0.65]];
    for (let i = 0; i < race.rivals.length; i++) {
      const copies = container.instantiateModelsToScene(name => 'rival '+i+' '+name);
      const node = new TransformNode('rival vehicle '+i, scene);
      const paints = new Map();
      for (const child of copies.rootNodes) {
        child.parent = node;
        for (const mesh of [child, ...child.getChildMeshes()]) {
          const mat = mesh.material;
          if (!mat || !/paint/i.test(mat.name)) continue;
          if (!paints.has(mat)) {
            const tinted = mat.clone('rival paint '+i);
            if (tinted.albedoColor) tinted.albedoColor = new Color3(...colors[i]);
            if (tinted.diffuseColor) tinted.diffuseColor = new Color3(...colors[i]);
            paints.set(mat, tinted); rivalMaterials.push(tinted);
          }
          mesh.material = paints.get(mat);
        }
      }
      rivals.push({ node, copies });
    }
    const nodes = [...container.transformNodes, ...container.meshes];
    applyPaint(nodes, options.paint);
    for (const node of nodes.filter(n => !n.parent)) node.parent = root;
    wheels = nodes.filter(n => n.name.startsWith('WHEEL_'));
    steering = nodes.filter(n => n.name.startsWith('STEER_F'));
    for (const n of [...wheels, ...steering]) { n.rotationQuaternion = null; n.rotation.set(0, 0, 0); }
    loaded = true;
  })();
  return {
    ready, reset,
    updateRaceOptions(value) { Object.assign(raceOptions, value); },
    setTrack(value) {
      const next = getTrack(value).id;
      if (next === trackId) return getTrack(next);
      trackId = next; raceOptions.trackId = next;
      environment.dispose();
      environment = createCircuitEnvironment(scene, trackId); asphalt = environment.asphalt;
      applyWeather(); reset();
      return getTrack(next);
    },
    cycleCamera,
    setMode(value) { mode = value === 'free' ? 'free' : 'race'; reset(); },
    setPaused(value) {
      paused = value; keys.clear(); taps.clear(); touch.clear(); touchTaps.clear(); clock.reset();
      if (!value) sound.start();
    },
    setPreferences(value) { prefs = normalizeDriveSettings(value); applyWeather(); },
    touchControl(key, down) {
      if (down) { touch.add(key); touchTaps.set(key, 8); } else touch.delete(key);
    },
    shiftControl(direction) { gearShift = Math.sign(direction); },
    dispose() {
      disposed = true; engine.stopRenderLoop(render);
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', blur); window.removeEventListener('resize', resize);
      sound.dispose();
      environment.dispose();
      for (const rival of rivals) { rival.copies.dispose(); rival.node.dispose(); }
      for (const mat of rivalMaterials) mat.dispose();
      container?.dispose(); scene.dispose(); engine.dispose();
    }
  };
}
