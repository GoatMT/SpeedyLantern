import { nearestCircuit } from './circuit.js';
import { DEFAULT_TRACK, getTrack } from '../tracks.js';
// SI units. Heading increases from world +X toward +Z.
export const FIXED_HZ = 240;
export const FIXED_STEP = 1 / FIXED_HZ;
export const VEHICLES = Object.freeze({
  'SL-03': Object.freeze({ mass: 1320, wheelbase: 2.99, frontShare: 0.48, inertia: 2350,
    power: 430000, brake: 24500, grip: 1.31, aero: 1.12, drag: 0.68, maxSpeed: 78, steer: 0.50 }),
  'SL-01': Object.freeze({ mass: 790, wheelbase: 3.55, frontShare: 0.46, inertia: 1250,
    power: 640000, brake: 22000, grip: 1.62, aero: 1.65, drag: 0.48, maxSpeed: 94, steer: 0.48 }),
  'SL-02': Object.freeze({ mass: 805, wheelbase: 3.62, frontShare: 0.47, inertia: 1330,
    power: 675000, brake: 21500, grip: 1.56, aero: 1.58, drag: 0.46, maxSpeed: 97, steer: 0.46 })
});
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const approach = (x, target, rate, dt) => x + (target - x) * (1 - Math.exp(-rate * dt));
const G = 9.81;

export function createVehicle(id = 'SL-01', trackId = DEFAULT_TRACK) {
  const spec = VEHICLES[id];
  if (!spec) throw new Error('Unknown vehicle');
  const track = getTrack(trackId);
  return { id, trackId: track.id, spec, x: track.start.x, z: track.start.z,
    heading: track.start.heading, forward: 0, lateral: 0, yawRate: 0,
    steer: 0, gear: 1, rpm: 900, boost: 100, damage: 0, tireTemp: 70, tireWear: 100,
    acceleration: 0, slipping: false, impact: 0, boostLocked: false };
}

export function surfaceAt(x, z, weather = 'dry', trackId = DEFAULT_TRACK) {
  const paved = nearestCircuit(x, z, trackId).distance <= getTrack(trackId).roadHalfWidth + 1.25;
  return { paved, grip: paved ? (weather === 'wet' ? 0.72 : 1) : 0.46,
    rolling: paved ? 0.015 : 0.075 };
}

export function stepVehicle(v, input = {}, dt = FIXED_STEP, weather = 'dry') {
  const s = v.spec, surface = surfaceAt(v.x, v.z, weather, v.trackId);
  const throttle = clamp(input.throttle || 0, 0, 1);
  const brake = clamp(input.brake || 0, 0, 1);
  // Keep steering responsive through medium and high speeds while still
  // reducing lock enough to prevent sudden spins on the straights.
  const steerTarget = clamp(input.steer || 0, -1, 1) * s.steer / (1 + Math.abs(v.forward) * 0.014);
  v.steer = approach(v.steer, steerTarget, 14, dt);
  const speed = Math.abs(v.forward);
  if (v.boost <= 0) v.boostLocked = true;
  if (v.boost >= 10) v.boostLocked = false;
  const boostOn = !!input.boost && throttle > 0 && !v.boostLocked && v.boost > 0 && v.forward > 2;
  v.boost = clamp(v.boost + (boostOn ? -23 : 4) * dt, 0, 100);
  if (input.manual) {
    if (input.shift) v.gear = clamp(v.gear + Math.sign(input.shift), 0, 8);
  } else {
    if (v.forward < -0.5) v.gear = 0;
    else if (v.gear === 0) v.gear = 1;
    if (v.gear > 0 && v.rpm > 11600 && v.gear < 8) v.gear++;
    else if (v.gear > 1 && v.rpm < 6300) v.gear--;
  }
  const gearSpeed = [12, 30, 39, 49, 60, 72, 83, 94, 105];
  v.rpm = clamp(900 + speed / gearSpeed[v.gear] * 11000, 900, 12500);
  // Braking at a standstill engages reverse in automatic mode.
  const reverse = v.gear === 0 || (!input.manual && brake > 0 && v.forward < 0.35 && throttle === 0);
  const limiter = input.manual && v.rpm >= 12000 ? 0 : 1;
  const drive = reverse ? -(input.manual ? throttle : brake) * s.brake * 0.19 : throttle * limiter * Math.min(22000, s.power / Math.max(9, speed)) * (boostOn ? 1.23 : 1);
  const braking = reverse ? 0 : brake * s.brake + (input.handbrake ? 3500 : 0);
  const sign = Math.sign(v.forward) || 1;
  const resistance = s.drag * speed * speed + surface.rolling * s.mass * G;
  const maxForward = reverse ? 12 : s.maxSpeed * (1 - v.damage * 0.0025);
  let fx = drive * (1 - v.damage * 0.006) - sign * (braking + resistance);
  if (speed < 0.2 && !drive) fx = 0;
  const wheelBase = s.wheelbase, lf = wheelBase * (1 - s.frontShare), lr = wheelBase * s.frontShare;
  const transfer = clamp(s.mass * v.acceleration * 0.30 / wheelBase, -s.mass*G*0.18, s.mass*G*0.18);
  const downforce = s.aero * speed * speed;
  const frontLoad = (s.mass * G + downforce) * s.frontShare - transfer;
  const rearLoad = (s.mass * G + downforce) * (1 - s.frontShare) + transfer;
  const tempGrip = clamp(1 - Math.abs(v.tireTemp - 88) * 0.0025, 0.78, 1);
  const wearGrip = 0.64 + clamp(v.tireWear, 0, 100) * 0.0036;
  const mu = s.grip * surface.grip * tempGrip * wearGrip * (1 - v.damage * 0.002);
  const slipF = Math.atan2(v.lateral + lf * v.yawRate, Math.max(speed, 2)) * sign - v.steer;
  const slipR = Math.atan2(v.lateral - lr * v.yawRate, Math.max(speed, 2)) * sign;
  const frontLimit = Math.max(1, mu * frontLoad);
  const rearLimit = Math.max(1, mu * rearLoad * (input.handbrake ? 0.38 : 1));
  // Limit longitudinal force to available tire grip and reserve lateral grip.
  fx = clamp(fx, -mu * (frontLoad + rearLoad), mu * rearLoad);
  const rearLateral = rearLimit * Math.sqrt(Math.max(0.04, 1 - (fx * 0.65 / rearLimit) ** 2));
  const fyF = -frontLimit * Math.tanh(85000 * slipF / frontLimit) * sign;
  const fyR = -rearLateral * Math.tanh(95000 * slipR / rearLateral) * sign;
  const blend = clamp((speed - 2) / 4, 0, 1);
  const lateralAccel = (fyF * Math.cos(v.steer) + fyR) / s.mass;
  const yawAccel = (lf * fyF * Math.cos(v.steer) - lr * fyR) / s.inertia;
  const oldForward = v.forward;
  v.forward += (fx / s.mass + v.yawRate * v.lateral * blend) * dt;
  if (Math.abs(v.forward) > maxForward) v.forward = Math.sign(v.forward) * maxForward;
  if (!drive && oldForward * v.forward < 0) v.forward = 0;
  const dynamicLat = v.lateral + (lateralAccel - v.yawRate * v.forward) * dt;
  const dynamicYaw = v.yawRate + yawAccel * dt;
  v.lateral = dynamicLat * blend;
  v.yawRate = blend * dynamicYaw + (1 - blend) * (v.forward * Math.tan(v.steer) / wheelBase);
  v.yawRate = clamp(v.yawRate, -3.5, 3.5);
  v.lateral = clamp(v.lateral, -45, 45);
  v.heading = Math.atan2(Math.sin(v.heading + v.yawRate * dt), Math.cos(v.heading + v.yawRate * dt));
  const c = Math.cos(v.heading), sn = Math.sin(v.heading);
  v.x += (v.forward * c - v.lateral * sn) * dt;
  v.z += (v.forward * sn + v.lateral * c) * dt;
  v.acceleration = clamp((v.forward - oldForward) / dt, -30, 30);
  v.slipping = blend > 0.5 && (Math.abs(slipF) > 0.12 || Math.abs(slipR) > 0.12 || !!input.handbrake);
  v.tireTemp = clamp(v.tireTemp + ((Math.abs(slipF) + Math.abs(slipR)) * speed * 0.8 - (v.tireTemp - 65) * 0.035) * dt, 55, 150);
  const wearRate = 0.006 + (Math.abs(slipF)+Math.abs(slipR))*speed*0.018 +
    brake*speed*0.0018 + (input.handbrake ? speed*0.014 : 0);
  v.tireWear = clamp(v.tireWear-wearRate*dt, 0, 100);
  v.impact = Math.max(0, v.impact - dt * 2);
  return v;
}

export function resolveBarrier(v, nx, nz, penetration) {
  if (penetration <= 0) return 0;
  // Normal points out of the obstacle, in world coordinates.
  v.x += nx * penetration; v.z += nz * penetration;
  const c = Math.cos(v.heading), s = Math.sin(v.heading);
  let vx = v.forward * c - v.lateral * s, vz = v.forward * s + v.lateral * c;
  const inward = vx * nx + vz * nz;
  if (inward >= 0) return 0;
  const hit = -inward;
  vx = (vx - 1.18 * inward * nx) * 0.82;
  vz = (vz - 1.18 * inward * nz) * 0.82;
  v.forward = vx*c + vz*s; v.lateral = -vx*s + vz*c;
  v.yawRate *= 0.6;
  v.damage = clamp(v.damage + Math.max(0, hit - 2) * 0.32, 0, 100);
  v.impact = Math.min(1, hit / 18);
  return hit;
}
