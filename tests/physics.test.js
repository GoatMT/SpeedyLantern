import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicle, stepVehicle, resolveBarrier, surfaceAt, FIXED_HZ, FIXED_STEP } from '../src/physics/vehicle.js';
import { FixedClock, collidePractice, PRACTICE_BOUNDS } from '../src/physics/practice.js';

function advance(vehicle, seconds, input, weather = 'dry') {
  for (let i = 0; i < Math.round(seconds / FIXED_STEP); i++) stepVehicle(vehicle, input, FIXED_STEP, weather);
}

test('acceleration, shifting, braking and reverse work', () => {
  const v = createVehicle();
  advance(v, 3, { throttle: 1 });
  assert.ok(v.forward > 25 && v.gear > 1);
  const speed = v.forward;
  advance(v, 1, { brake: 1 });
  assert.ok(v.forward < speed - 10);
  advance(v, 3, { brake: 1 });
  assert.ok(v.forward < 0);
});

test('steering, boost, manual gears and weather change the simulation', () => {
  const v = createVehicle('SL-02');
  advance(v, 2, { throttle: 1, boost: true });
  assert.ok(v.boost < 100);
  advance(v, 0.3, { throttle: 0.5, steer: 0.3, manual: true, shift: 1 });
  assert.ok(v.heading > 0);
  const manual = createVehicle();
  stepVehicle(manual, { manual: true, shift: 1 });
  assert.equal(manual.gear, 2);
  assert.ok(surfaceAt(0, 0, 'wet').grip < surfaceAt(0, 0, 'dry').grip);
  assert.equal(surfaceAt(180, 0).paved, false);
});

test('steering responds smoothly, reverses direction cleanly and recentres after release', () => {
  const left = createVehicle('SL-02'), right = createVehicle('SL-02');
  left.forward = right.forward = 22;
  advance(left, 0.55, { steer: 0.7 });
  advance(right, 0.55, { steer: -0.7 });
  assert.ok(left.heading > 0.1, 'left input should turn left');
  assert.ok(right.heading < -0.1, 'right input should turn right');
  assert.ok(Math.abs(left.heading+right.heading) < 0.015, 'left and right response should match');
  advance(left, 0.5, { steer: 0 });
  assert.ok(Math.abs(left.steer) < 0.02, 'wheel angle should return to centre after release');
});

test('sliding and braking wear tyres and reduce their available grip', () => {
  const fresh = createVehicle('SL-02'), worn = createVehicle('SL-02');
  fresh.forward = worn.forward = 28;
  worn.tireWear = 20;
  advance(fresh, 1, { steer: 0.8, throttle: 0.8, handbrake: true });
  advance(worn, 1, { steer: 0.8, throttle: 0.8, handbrake: true });
  assert.ok(fresh.tireWear < 100, 'hard driving should consume tyre life');
  assert.ok(worn.tireWear < 20);
  assert.ok(Math.abs(worn.yawRate) < Math.abs(fresh.yawRate), 'worn tyres should have less cornering grip');
});

test('barriers stop outward travel and cause damage', () => {
  const v = createVehicle();
  v.x = 0; v.z = 18.5; v.heading = Math.PI/2; v.forward = 35;
  collidePractice(v);
  assert.ok(v.z < 18);
  assert.ok(v.forward < 0);
  assert.ok(v.damage > 0);
  assert.equal(resolveBarrier(v, -1, 0, 0), 0);
});

test('fixed clock is independent of frame rate and caps stalls', () => {
  function count(frame) {
    const clock = new FixedClock(FIXED_STEP);
    let n = 0;
    for (let time = 0; time < 1 - 1e-8; time += frame) clock.advance(frame, () => n++);
    return n;
  }
  assert.equal(FIXED_HZ, 240);
  assert.equal(count(1/60), 240);
  assert.equal(count(1/30), 240);
  assert.equal(count(1/144), 240);
  const clock = new FixedClock(FIXED_STEP);
  assert.equal(clock.advance(20, () => {}), 12);
});
