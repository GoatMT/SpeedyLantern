import { getCircuit, nearestCircuit } from './circuit.js';
import { DEFAULT_TRACK_ID, getTrack } from '../tracks.js';
import roster from '../lsl-roster.json' with { type: 'json' };

const pathCache = new Map();
function racePath(trackId = DEFAULT_TRACK_ID) {
  const track = getTrack(trackId);
  if (!pathCache.has(track.id)) {
    const circuit = getCircuit(track.id), lengths = [0];
    for (let i = 0; i < circuit.length; i++) {
      const a = circuit[i], b = circuit[(i+1)%circuit.length];
      lengths.push(lengths[i] + Math.hypot(b.x-a.x, b.z-a.z));
    }
    const startProgress = nearestCircuit(track.start.x, track.start.z, track.id).progress;
    pathCache.set(track.id, { circuit, lengths, lapLength: lengths.at(-1), startDistance: lengths.at(-1)*startProgress });
  }
  return pathCache.get(track.id);
}
export const LAP_LENGTH = racePath().lapLength;
export const RACE_LAPS = 3;
const wrap = (x, n) => ((x%n)+n)%n;
export function distanceAtProgress(progress, trackId = DEFAULT_TRACK_ID) {
  const { lengths, circuit } = racePath(trackId);
  const t = wrap(progress, 1)*circuit.length, i = Math.floor(t);
  return lengths[i]+(lengths[i+1]-lengths[i])*(t-i);
}
export function sampleDistance(distance, offset = 0, trackId = DEFAULT_TRACK_ID) {
  const { lengths, circuit, lapLength } = racePath(trackId);
  const d = wrap(distance, lapLength);
  let lo = 0, hi = circuit.length;
  while (hi-lo > 1) {
    const mid = (lo+hi)>>1;
    if (lengths[mid] <= d) lo = mid; else hi = mid;
  }
  const a = circuit[lo], b = circuit[(lo+1)%circuit.length];
  const t = (d-lengths[lo])/(lengths[lo+1]-lengths[lo]);
  const heading = Math.atan2(b.z-a.z, b.x-a.x);
  return { x: a.x+(b.x-a.x)*t-Math.sin(heading)*offset,
    z: a.z+(b.z-a.z)*t+Math.cos(heading)*offset, heading };
}
export const CLUBS = Object.fromEntries(roster.clubs.map(club => [club.id, club]));
export function createRace({ tier = 'Bronze', seed = 1, exclude = '', trackId = DEFAULT_TRACK_ID } = {}) {
  const track = getTrack(trackId), actualTrackId = track.id;
  const { startDistance, lapLength } = racePath(actualTrackId);
  const candidates = roster.players.filter(p => p.tier === tier && p.id !== exclude &&
    p.name.toLowerCase() !== String(exclude).trim().toLowerCase());
  let randomState = seed >>> 0;
  const random = () => ((randomState = (Math.imul(randomState,1664525)+1013904223) >>> 0)/4294967296);
  for (let i = candidates.length-1; i > 0; i--) {
    const j = Math.floor(random()*(i+1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const selected = [], clubs = new Set();
  for (const player of candidates) {
    if (clubs.has(player.club)) continue;
    selected.push(player); clubs.add(player.club);
    if (selected.length === 5) break;
  }
  return { trackId: actualTrackId, laps: track.laps, lapLength, startDistance,
    countdown: 3, elapsed: 0, finished: false, playerDistance: 0,
    lastDistance: startDistance,
    rivals: selected.map((player, i) => ({ ...player, trackId: actualTrackId, distance: (i+1)*8, speed: 0, finishTime: null,
      lane: i%2 ? -3 : 3, baseLane: i%2 ? -3 : 3, pace: 0.74+(player.rating-45)*0.0055 })) };
}
export function tickRace(race, vehicle, dt) {
  if (race.finished) return;
  if (race.countdown > 0) { race.countdown = Math.max(0, race.countdown-dt); return; }
  race.elapsed += dt;
  const current = distanceAtProgress(nearestCircuit(vehicle.x, vehicle.z, race.trackId).progress, race.trackId);
  let delta = current-race.lastDistance;
  if (delta > race.lapLength/2) delta -= race.lapLength;
  if (delta < -race.lapLength/2) delta += race.lapLength;
  // Discontinuous jumps cannot count as completed distance.
  if (Math.abs(delta) < Math.max(3, Math.abs(vehicle.forward)*dt*3))
    race.playerDistance = Math.max(0, race.playerDistance+delta);
  race.lastDistance = current;
  for (const rival of race.rivals) {
    if (rival.finishTime !== null) continue;
    const d = race.startDistance+rival.distance;
    const a = sampleDistance(d+8, 0, race.trackId), b = sampleDistance(d+28, 0, race.trackId);
    const bend = Math.abs(Math.atan2(Math.sin(b.heading-a.heading), Math.cos(b.heading-a.heading)))/20;
    const target = Math.min(65*rival.pace, Math.sqrt(12/Math.max(0.003,bend))*rival.pace);
    rival.speed += Math.max(-23*dt, Math.min(12*dt, target-rival.speed));
    rival.distance += rival.speed*dt;
    if (rival.distance >= race.lapLength*race.laps) {
      rival.distance = race.lapLength*race.laps; rival.finishTime = race.elapsed;
      continue;
    }
    const pose = rivalPose(rival), dx = vehicle.x-pose.x, dz = vehicle.z-pose.z;
    const lateral = -Math.sin(pose.heading)*dx+Math.cos(pose.heading)*dz;
    const ahead = Math.cos(pose.heading)*dx+Math.sin(pose.heading)*dz;
    const lane = Math.abs(ahead) < 11 && Math.abs(lateral) < 3.5
      ? (rival.baseLane > 0 ? -3 : 3) : rival.baseLane;
    rival.lane += Math.max(-2*dt, Math.min(2*dt, lane-rival.lane));
  }
  if (race.playerDistance >= race.lapLength*race.laps - 1) race.finished = true;
}
export function raceStandings(race) {
  return [{ name: 'You', distance: race.playerDistance, player: true, finishTime: race.finished ? race.elapsed : null },
    ...race.rivals.map(r => ({ name: r.name, club: r.club, rating: r.rating, distance: r.distance, finishTime: r.finishTime, player: false }))]
    .sort((a,b) => a.finishTime !== null && b.finishTime !== null ? a.finishTime-b.finishTime
      : a.finishTime !== null ? -1 : b.finishTime !== null ? 1 : b.distance-a.distance);
}
export function rivalPose(rival) {
  if (rival.finishTime !== null) {
    const grid = Math.round(rival.distance/racePath(rival.trackId).lapLength);
    return sampleDistance(racePath(rival.trackId).startDistance-25-(rival.rating%5)*6-grid, 14, rival.trackId);
  }
  return sampleDistance(racePath(rival.trackId).startDistance+rival.distance, rival.lane, rival.trackId);
}
export function collideRivals(race, v) {
  for (const rival of race.rivals) {
    if (rival.finishTime !== null) continue;
    const p = rivalPose(rival), c = Math.cos(p.heading), s = Math.sin(p.heading);
    const dx = v.x-p.x, dz = v.z-p.z, forward = dx*c+dz*s, side = -dx*s+dz*c;
    if (Math.abs(forward) >= 3.8 || Math.abs(side) >= 1.9) continue;
    const lateralHit = 1.9-Math.abs(side) < (3.8-Math.abs(forward))*0.5;
    const nx = lateralHit ? -s*(Math.sign(side)||1) : c*(Math.sign(forward)||1);
    const nz = lateralHit ? c*(Math.sign(side)||1) : s*(Math.sign(forward)||1);
    const depth = lateralHit ? 1.9-Math.abs(side) : 3.8-Math.abs(forward);
    v.x += nx*depth; v.z += nz*depth;
    const vc = Math.cos(v.heading), vs = Math.sin(v.heading);
    let vx = v.forward*vc-v.lateral*vs, vz = v.forward*vs+v.lateral*vc;
    const relative = (vx-rival.speed*c)*nx+(vz-rival.speed*s)*nz;
    if (relative < 0) {
      vx -= relative*nx*0.8; vz -= relative*nz*0.8;
      v.forward = vx*vc+vz*vs; v.lateral = -vx*vs+vz*vc;
      v.damage = Math.min(100, v.damage+Math.max(0,-relative-3)*0.08);
    }
  }
}
