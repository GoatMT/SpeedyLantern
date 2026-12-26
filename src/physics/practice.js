import { resolveBarrier } from './vehicle.js';
import { nearestCircuit } from './circuit.js';
import { DEFAULT_TRACK, getTrack } from '../tracks.js';

export const PRACTICE_BOUNDS = Object.freeze({ x: 215, z: 150 });
export const OBSTACLES = Object.freeze([
  ...Array.from({ length: 8 }, (_, i) => ({ x: -55 + i * 18, z: i % 2 ? 30 : -30, radius: 0.6 })),
  { x: 115, z: 0, radius: 3 }, { x: 115, z: 12, radius: 3 }, { x: 115, z: -12, radius: 3 }
]);

export function collidePractice(vehicle, trackId = vehicle.trackId || DEFAULT_TRACK) {
  const track = getTrack(trackId), r = 1.15, { x, z } = track.bounds;
  const p = nearestCircuit(vehicle.x, vehicle.z, track.id);
  if (p.distance > track.barrierDistance-r) {
    const dx = p.x-vehicle.x, dz = p.z-vehicle.z;
    resolveBarrier(vehicle, dx/p.distance, dz/p.distance, p.distance-(track.barrierDistance-r));
  }
  if (vehicle.x > x-r) resolveBarrier(vehicle, -1, 0, vehicle.x-(x-r));
  if (vehicle.x < -x+r) resolveBarrier(vehicle, 1, 0, (-x+r)-vehicle.x);
  if (vehicle.z > z-r) resolveBarrier(vehicle, 0, -1, vehicle.z-(z-r));
  if (vehicle.z < -z+r) resolveBarrier(vehicle, 0, 1, (-z+r)-vehicle.z);
}

export class FixedClock {
  constructor(step, maxSteps = 12) { this.step = step; this.maxSteps = maxSteps; this.accumulator = 0; }
  advance(seconds, update) {
    this.accumulator += Math.min(Math.max(seconds, 0), this.step*this.maxSteps);
    let count = 0;
    while (this.accumulator + 1e-10 >= this.step && count < this.maxSteps) {
      update(this.step); this.accumulator -= this.step; count++;
    }
    return count;
  }
  reset() { this.accumulator = 0; }
}
