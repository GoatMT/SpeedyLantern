import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace, tickRace, raceStandings, sampleDistance, distanceAtProgress, LAP_LENGTH, RACE_LAPS } from '../src/physics/race.js';
import { nearestCircuit, circuitPoint, CIRCUIT } from '../src/physics/circuit.js';
import { createVehicle } from '../src/physics/vehicle.js';
import { createCareer, applyRaceResult } from '../src/career.js';

test('each tier has five distinct LSL drivers from distinct clubs', () => {
  for (const tier of ['Bronze','Silver','Gold','Platinum','SSL']) {
    const race = createRace({ tier, seed: 42 });
    assert.equal(race.rivals.length, 5);
    assert.equal(new Set(race.rivals.map(r => r.id)).size, 5);
    assert.equal(new Set(race.rivals.map(r => r.club)).size, 5);
    assert.ok(race.rivals.every(r => r.tier === tier));
    assert.equal(raceStandings(race).at(-1).player, true);
  }
});
test('circuit sampling and lap tracking wrap correctly', () => {
  for (const i of [0, 20, 80, 120, CIRCUIT.length-1]) {
    const p = circuitPoint(i);
    assert.ok(nearestCircuit(p.x,p.z).distance < 0.01);
    const q = sampleDistance(distanceAtProgress(i/CIRCUIT.length));
    assert.ok(Math.hypot(q.x-p.x,q.z-p.z) < 0.01);
  }
  const race = createRace(), car = createVehicle();
  race.countdown = 0;
  const start = distanceAtProgress(nearestCircuit(car.x,car.z).progress);
  for (let d = 1; d <= Math.ceil(LAP_LENGTH*RACE_LAPS); d++) {
    const p = sampleDistance(start+d);
    car.x = p.x; car.z = p.z; car.forward = 30;
    tickRace(race, car, 1/120);
  }
  assert.equal(race.finished, true);
});
test('career rewards, last place fees and promotions are saved in results', () => {
  let career = createCareer('Driver');
  for (let i=0; i<3; i++) career = applyRaceResult(career, { position: 1, total: 6, elapsed: 80 });
  assert.equal(career.tier, 'Silver');
  assert.equal(career.wins, 3);
  const before = career.money;
  career = applyRaceResult(career, { position: 6, total: 6, elapsed: 110 });
  assert.ok(career.money < before);
  assert.equal(career.raceHistory.length, 4);
});
