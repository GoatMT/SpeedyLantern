import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace, tickRace, raceStandings, sampleDistance, distanceAtProgress, LAP_LENGTH, RACE_LAPS } from '../src/physics/race.js';
import { nearestCircuit, circuitPoint, CIRCUIT } from '../src/physics/circuit.js';
import { createVehicle } from '../src/physics/vehicle.js';
import { createCareer, applyRaceResult } from '../src/career.js';
import { TRACK_LIST } from '../src/tracks.js';

test('each tier has five distinct LSL drivers from distinct clubs', () => {
  for (const tier of ['Bronze','Silver','Gold','Platinum','SSL']) {
    const race = createRace({ tier, seed: 42 });
    assert.equal(race.rivals.length, 5);
    assert.equal(new Set(race.rivals.map(r => r.id)).size, 5);
    assert.equal(new Set(race.rivals.map(r => r.club)).size, 5);
    assert.ok(race.rivals.every(r => r.tier === tier));
    assert.equal(new Set(race.rivals.map(r => r.preferredLane)).size, 5, 'drivers should begin on distinct lines');
    assert.equal(new Set(race.rivals.map(r => r.pace)).size, 5, 'drivers should have distinct pace');
    assert.ok(race.rivals.every(r => r.aggression >= 0.3 && r.aggression <= 1));
    assert.equal(raceStandings(race).at(-1).player, true);
  }
});
test('a rival moves off line to pass a slower car ahead', () => {
  const race = createRace({ seed: 42 });
  race.countdown = 0;
  const [attacker, blocker, ...rest] = race.rivals;
  attacker.distance = 20; attacker.lane = 0; attacker.preferredLane = -4.5; attacker.passSide = -1;
  blocker.distance = 27; blocker.lane = 0;
  rest.forEach((rival, index) => { rival.distance = 300+index*50; rival.lane = index ? 4.5 : -4.5; });
  const player = createVehicle();
  for (let i = 0; i < 120; i++) tickRace(race, player, 1/120);
  assert.ok(attacker.lane < -3.4, 'attacker should move into the clear passing lane');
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
test('every circuit has its own drivable route, map, rivals and complete race distance', () => {
  const lapLengths = [];
  for (const track of TRACK_LIST) {
    const race = createRace({ trackId: track.id, seed: 42 });
    const car = createVehicle('SL-01', track.id);
    const start = distanceAtProgress(nearestCircuit(car.x, car.z, track.id).progress, track.id);
    lapLengths.push(Math.round(race.lapLength));
    assert.equal(race.trackId, track.id);
    assert.equal(race.laps, track.laps);
    assert.equal(race.rivals.length, 5);
    assert.ok(race.rivals.every(rival => rival.trackId === track.id));
    assert.ok(track.anchors.length >= 14);
    race.countdown = 0;
    for (let d = 1; d <= Math.ceil(race.lapLength*race.laps); d++) {
      const point = sampleDistance(start+d, 0, track.id);
      car.x = point.x; car.z = point.z; car.forward = 30;
      tickRace(race, car, 1/120);
    }
    assert.equal(race.finished, true, `${track.name} should finish after its configured laps`);
  }
  assert.equal(new Set(lapLengths).size, TRACK_LIST.length, 'each circuit should have a distinct lap length');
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
