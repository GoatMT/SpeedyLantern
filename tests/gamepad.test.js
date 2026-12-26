import test from 'node:test';
import assert from 'node:assert/strict';
import { readGamepad } from '../src/gamepad.js';

const makePad = (axis = 0, values = {}) => ({
  connected: true, axes: [axis],
  buttons: Array.from({ length: 8 }, (_, index) => ({ value: values[index] || 0, pressed: (values[index] || 0) > 0.5 }))
});

test('controller throttle and brake use pressure sensitive triggers', () => {
  const input = readGamepad(makePad(0, { 6: 0.35, 7: 0.8 }));
  assert.equal(input.throttle, 0.8);
  assert.equal(input.brake, 0.35);
});

test('controller steering filters stick noise and keeps both directions balanced', () => {
  assert.equal(readGamepad(makePad(0.08)).steer, 0);
  const left = readGamepad(makePad(-0.72)).steer;
  const right = readGamepad(makePad(0.72)).steer;
  assert.ok(left < 0 && right > 0);
  assert.ok(Math.abs(left+right) < 1e-9);
});

test('controller boost and handbrake use shoulder and face buttons', () => {
  const pad = makePad(0, { 0: 1, 5: 1 });
  const input = readGamepad(pad);
  assert.equal(input.handbrake, true);
  assert.equal(input.boost, true);
});

test('disconnected controller returns neutral input', () => {
  assert.deepEqual(readGamepad({ connected: false }), {
    throttle: 0, brake: 0, steer: 0, boost: false, handbrake: false
  });
});
