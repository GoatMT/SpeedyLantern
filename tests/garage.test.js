import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCareer } from '../src/career.js';
import { CARS } from '../src/cars.js';
import { garageCapacity, purchase, rentalPrice } from '../src/garage.js';

test('houses expand storage and purchases deduct money without changing the original', () => {
  const initial = createCareer('Alex Lane');
  assert.equal(garageCapacity(initial), 1);
  const car = purchase(initial, 'car', 'SL-03');
  assert.equal(car.money, initial.money - CARS['SL-03'].price);
  assert.deepEqual(initial.cars, []);
  assert.throws(() => purchase(car, 'car', 'SL-01'), /garage is full/);
  const house = purchase(car, 'house', 'circuit-loft');
  assert.equal(garageCapacity(house), 3);
  assert.throws(() => purchase(house, 'house', 'circuit-loft'), /already own/);
  assert.throws(() => purchase(house, 'car', 'SL-01'), /more money/);
});

test('rental prices rise with tier and each garage preview is a PNG', async () => {
  assert.ok(rentalPrice('SL-03', 'SSL') > rentalPrice('SL-03', 'Bronze'));
  for (const id of Object.keys(CARS)) {
    const bytes = await readFile(new URL(`../public/thumbnails/${id}.png`, import.meta.url));
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.ok(bytes.length > 10000);
  }
});
