import { DEFAULT_TRACK, getTrack, trackCircuit } from '../tracks.js';

export const CIRCUIT = trackCircuit(DEFAULT_TRACK);
export const ROAD_HALF_WIDTH = getTrack(DEFAULT_TRACK).roadHalfWidth;
export const BARRIER_DISTANCE = getTrack(DEFAULT_TRACK).barrierDistance;

export function nearestCircuit(x, z, trackId = DEFAULT_TRACK) {
  const circuit = trackCircuit(trackId);
  let best = Infinity, result;
  for (let i = 0; i < circuit.length; i++) {
    const a = circuit[i], b = circuit[(i+1)%circuit.length];
    const dx = b.x-a.x, dz = b.z-a.z;
    const t = Math.max(0, Math.min(1, ((x-a.x)*dx + (z-a.z)*dz)/(dx*dx+dz*dz)));
    const px = a.x+t*dx, pz = a.z+t*dz, d2 = (x-px)**2+(z-pz)**2;
    if (d2 < best) {
      best = d2;
      const length = Math.hypot(dx, dz);
      result = { x: px, z: pz, nx: -dz/length, nz: dx/length, progress: (i+t)/circuit.length };
    }
  }
  return { ...result, distance: Math.sqrt(best) };
}

export function circuitPoint(index, offset = 0, trackId = DEFAULT_TRACK) {
  const circuit = trackCircuit(trackId), n = circuit.length;
  const a = circuit[(index+n-1)%n], b = circuit[(index+1)%n], p = circuit[index%n];
  const dx = b.x-a.x, dz = b.z-a.z, length = Math.hypot(dx, dz);
  return { x: p.x-dz/length*offset, z: p.z+dx/length*offset };
}

export function circuitMap(trackId = DEFAULT_TRACK) {
  const circuit = trackCircuit(trackId);
  const minX = Math.min(...circuit.map(p => p.x)), maxX = Math.max(...circuit.map(p => p.x));
  const minZ = Math.min(...circuit.map(p => p.z)), maxZ = Math.max(...circuit.map(p => p.z));
  const scale = Math.min(188/Math.max(1,maxX-minX), 80/Math.max(1,maxZ-minZ));
  const left = (220-(maxX-minX)*scale)/2, top = (105-(maxZ-minZ)*scale)/2;
  const points = circuit.map(p => [left+(p.x-minX)*scale, top+(p.z-minZ)*scale]);
  return {
    path: points.map(([x,z], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${z.toFixed(1)}`).join(' ')+' Z',
    point: progress => points[Math.floor(((progress%1)+1)%1*points.length)]
  };
}
