import { DEFAULT_TRACK_ID, getTrack } from '../tracks.js';

const catmull = (a, b, c, d, t) => 0.5 * (2*b + (-a+c)*t +
  (2*a-5*b+4*c-d)*t*t + (-a+3*b-3*c+d)*t*t*t);
const circuitCache = new Map();
export function getCircuit(trackId = DEFAULT_TRACK_ID) {
  const track = getTrack(trackId);
  if (!circuitCache.has(track.id)) {
    const anchors = track.anchors;
    const points = anchors.flatMap((b, i) => {
      const n = anchors.length, a = anchors[(i+n-1)%n], c = anchors[(i+1)%n], d = anchors[(i+2)%n];
      return Array.from({ length: 12 }, (_, j) => ({
        x: catmull(a[0], b[0], c[0], d[0], j/12),
        z: catmull(a[1], b[1], c[1], d[1], j/12)
      }));
    });
    circuitCache.set(track.id, Object.freeze(points));
  }
  return circuitCache.get(track.id);
}

export const CIRCUIT = getCircuit();
export const ROAD_HALF_WIDTH = 8;
export const BARRIER_DISTANCE = 19;

export function nearestCircuit(x, z, trackId = DEFAULT_TRACK_ID) {
  const circuit = getCircuit(trackId);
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

export function circuitPoint(index, offset = 0, trackId = DEFAULT_TRACK_ID) {
  const circuit = getCircuit(trackId), n = circuit.length;
  const a = circuit[(index+n-1)%n], b = circuit[(index+1)%n], p = circuit[((index%n)+n)%n];
  const dx = b.x-a.x, dz = b.z-a.z, length = Math.hypot(dx, dz);
  return { x: p.x-dz/length*offset, z: p.z+dx/length*offset };
}

export function circuitMap(trackId = DEFAULT_TRACK_ID) {
  const circuit = getCircuit(trackId);
  const xs = circuit.map(p => p.x), zs = circuit.map(p => p.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const scale = Math.min(180/(maxX-minX), 92/(maxZ-minZ));
  const xPad = (200-(maxX-minX)*scale)/2, zPad = (110-(maxZ-minZ)*scale)/2;
  const points = circuit.map(p => [xPad+(p.x-minX)*scale, zPad+(p.z-minZ)*scale]);
  return { path: points.map(([x,z], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${z.toFixed(1)}`).join(' ')+' Z',
    point: progress => points[Math.floor(((progress%1)+1)%1*points.length)] };
}
