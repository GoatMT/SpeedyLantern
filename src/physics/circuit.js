// Closed, smooth centerline in world metres. The same path drives rendering,
// surface grip, barriers and the HUD map.
const anchors = [
  [-130, 0], [-72, 0], [0, 0], [78, 0], [130, -15],
  [151, -48], [136, -83], [92, -102], [38, -101], [-18, -80],
  [-72, -94], [-123, -82], [-151, -48], [-151, -18]
];
const catmull = (a, b, c, d, t) => 0.5 * (2*b + (-a+c)*t +
  (2*a-5*b+4*c-d)*t*t + (-a+3*b-3*c+d)*t*t*t);
export const CIRCUIT = Object.freeze(anchors.flatMap((b, i) => {
  const n = anchors.length, a = anchors[(i+n-1)%n], c = anchors[(i+1)%n], d = anchors[(i+2)%n];
  return Array.from({ length: 12 }, (_, j) => ({
    x: catmull(a[0], b[0], c[0], d[0], j/12),
    z: catmull(a[1], b[1], c[1], d[1], j/12)
  }));
}));
export const ROAD_HALF_WIDTH = 8;
export const BARRIER_DISTANCE = 19;

export function nearestCircuit(x, z) {
  let best = Infinity, result;
  for (let i = 0; i < CIRCUIT.length; i++) {
    const a = CIRCUIT[i], b = CIRCUIT[(i+1)%CIRCUIT.length];
    const dx = b.x-a.x, dz = b.z-a.z;
    const t = Math.max(0, Math.min(1, ((x-a.x)*dx + (z-a.z)*dz)/(dx*dx+dz*dz)));
    const px = a.x+t*dx, pz = a.z+t*dz, d2 = (x-px)**2+(z-pz)**2;
    if (d2 < best) {
      best = d2;
      const length = Math.hypot(dx, dz);
      result = { x: px, z: pz, nx: -dz/length, nz: dx/length, progress: (i+t)/CIRCUIT.length };
    }
  }
  return { ...result, distance: Math.sqrt(best) };
}

export function circuitPoint(index, offset = 0) {
  const n = CIRCUIT.length, a = CIRCUIT[(index+n-1)%n], b = CIRCUIT[(index+1)%n], p = CIRCUIT[index%n];
  const dx = b.x-a.x, dz = b.z-a.z, length = Math.hypot(dx, dz);
  return { x: p.x-dz/length*offset, z: p.z+dx/length*offset };
}

export function circuitMap() {
  const points = CIRCUIT.map(p => [14+(p.x+160)*0.61, 12+(p.z+110)*0.76]);
  return { path: points.map(([x,z], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${z.toFixed(1)}`).join(' ')+' Z',
    point: progress => points[Math.floor(((progress%1)+1)%1*points.length)] };
}
