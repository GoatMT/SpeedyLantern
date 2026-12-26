import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareer, normalizeSettings, DEFAULT_SETTINGS } from '../src/career.js';

test('new careers start in Bronze with a clean inventory', () => {
  const career = createCareer('  Alex   Lane  ');
  assert.equal(career.driver.name, 'Alex Lane');
  assert.equal(career.tier, 'Bronze');
  assert.equal(career.money, 25000);
  assert.deepEqual(career.cars, []);
  assert.deepEqual(career.settings, DEFAULT_SETTINGS);
});

test('invalid driver names are rejected', () => {
  for (const name of ['', ' ', 'A', 'a'.repeat(25)]) {
    assert.throws(() => createCareer(name));
  }
});

test('settings are normalized to supported values', () => {
  assert.deepEqual(normalizeSettings({ quality: 'unknown', motion: false }), {
    quality: 'auto', clarity: false, motion: false, sound: true
  });
  assert.equal(normalizeSettings({ quality: 'high' }).quality, 'high');
  assert.equal(normalizeSettings({ clarity: true }).clarity, true);
});
