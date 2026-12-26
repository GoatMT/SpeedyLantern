import { performance } from 'node:perf_hooks';
import { createVehicle, stepVehicle } from '../src/physics/vehicle.js';
import { createRace, tickRace, collideRivals } from '../src/physics/race.js';
import { collidePractice } from '../src/physics/practice.js';

const renderHz = 60;
const renderFrames = 600;
console.log(`Physics and race AI CPU time at ${renderHz} rendered FPS`);
for (const physicsHz of [120, 240, 360, 480]) {
  const stepsPerFrame = physicsHz/renderHz;
  if (!Number.isInteger(stepsPerFrame)) continue;
  const dt = 1/physicsHz, car = createVehicle(), race = createRace({ seed: 17 });
  car.forward = 24; race.countdown = 0;
  const samples = [];
  for (let frame = 0; frame < renderFrames; frame++) {
    const start = performance.now();
    for (let step = 0; step < stepsPerFrame; step++) {
      stepVehicle(car, { throttle: 0.75, steer: frame%120 < 60 ? 0.3 : -0.3 }, dt);
      collidePractice(car);
      collideRivals(race, car);
      tickRace(race, car, dt);
    }
    samples.push(performance.now()-start);
  }
  samples.sort((a,b) => a-b);
  const average = samples.reduce((sum,value) => sum+value, 0)/samples.length;
  const p95 = samples[Math.floor(samples.length*0.95)];
  console.log(`${physicsHz} Hz · avg ${average.toFixed(3)} ms/frame · p95 ${p95.toFixed(3)} ms/frame`);
}
console.log('Rendering, asset upload, and GPU work are excluded.');
