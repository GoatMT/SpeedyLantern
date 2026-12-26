const catmull = (a, b, c, d, t) => 0.5 * (2*b + (-a+c)*t +
  (2*a-5*b+4*c-d)*t*t + (-a+3*b-3*c+d)*t*t*t);

function circuitFrom(anchors, samples = 12) {
  return Object.freeze(anchors.flatMap((b, i) => {
    const n = anchors.length, a = anchors[(i+n-1)%n], c = anchors[(i+1)%n], d = anchors[(i+2)%n];
    return Array.from({ length: samples }, (_, j) => Object.freeze({
      x: catmull(a[0], b[0], c[0], d[0], j/samples),
      z: catmull(a[1], b[1], c[1], d[1], j/samples)
    }));
  }));
}

const standardGrid = { x: -100, z: 0, heading: 0 };
const common = {
  roadHalfWidth: 8,
  barrierDistance: 19,
  bounds: Object.freeze({ x: 215, z: 150 }),
  laps: 3,
  pit: Object.freeze({ x: -12, z: -40, rotation: 0 })
};

export const TRACKS = Object.freeze({
  'lantern-park': Object.freeze({
    ...common, id: 'lantern-park', name: 'Lantern Park', region: 'Lantern City',
    description: 'A flowing woodland circuit with a fast opening straight and a technical final sector.',
    difficulty: 'Club circuit', environment: 'forest', pace: 1,
    anchors: Object.freeze([[-130,0],[-72,0],[0,0],[78,0],[130,-15],[151,-48],[136,-83],
      [92,-102],[38,-101],[-18,-80],[-72,-94],[-123,-82],[-151,-48],[-151,-18]]),
    start: standardGrid,
    palette: Object.freeze({ turf: [0.23,0.30,0.15], runoff: [0.49,0.43,0.32], accent: [0.06,0.29,0.42], sky: ['#719bb9','#d4d9d3','#63744f'] })
  }),
  'lantern-bay': Object.freeze({
    ...common, id: 'lantern-bay', name: 'Lantern Bay', region: 'East Lantern Docks',
    description: 'A low grip harbour course edged by the water, freight yards and a long slipstream straight.',
    difficulty: 'Street circuit', environment: 'harbour', pace: 0.97,
    pit: Object.freeze({ x: -12, z: -45, rotation: 0 }),
    anchors: Object.freeze([[-150,0],[-70,0],[20,0],[112,0],[151,-13],[163,-43],[157,-73],
      [137,-91],[116,-82],[98,-56],[73,-39],[45,-39],[19,-59],[-4,-91],[-38,-106],
      [-79,-106],[-119,-89],[-151,-61],[-164,-31],[-157,-9]]),
    start: standardGrid,
    palette: Object.freeze({ turf: [0.27,0.32,0.30], runoff: [0.39,0.40,0.37], accent: [0.07,0.43,0.58], sky: ['#789db0','#e1d9c9','#73828a'] })
  }),
  'crystal-ridge': Object.freeze({
    ...common, id: 'crystal-ridge', name: 'Crystal Ridge', region: 'North Lantern Highlands',
    description: 'A highland road course with committed sweepers, tight hairpins and forested runoff.',
    difficulty: 'Technical circuit', environment: 'ridge', pace: 0.94,
    pit: Object.freeze({ x: -9, z: -43, rotation: 0 }),
    anchors: Object.freeze([[-150,0],[-72,0],[10,0],[97,0],[132,-9],[149,-32],[143,-54],
      [124,-66],[102,-57],[87,-34],[67,-17],[42,-21],[31,-43],[12,-65],[-15,-78],
      [-47,-77],[-70,-58],[-91,-36],[-119,-37],[-144,-24],[-159,-10]]),
    start: standardGrid,
    palette: Object.freeze({ turf: [0.24,0.31,0.21], runoff: [0.43,0.41,0.34], accent: [0.31,0.49,0.53], sky: ['#769bb9','#cdd7dd','#62766d'] })
  }),
  'sunset-speedway': Object.freeze({
    ...common, id: 'sunset-speedway', name: 'Sunset Speedway', region: 'West Lantern Basin',
    description: 'A broad, high speed venue built for late braking, clean exits and side by side racing.',
    difficulty: 'Grand prix circuit', environment: 'speedway', pace: 1.04,
    pit: Object.freeze({ x: -8, z: -44, rotation: 0 }),
    anchors: Object.freeze([[-150,0],[-70,0],[15,0],[103,0],[142,-8],[162,-30],[165,-58],
      [151,-82],[127,-95],[101,-94],[79,-79],[59,-62],[31,-53],[1,-52],[-29,-57],
      [-57,-66],[-84,-78],[-111,-78],[-137,-61],[-158,-34],[-160,-12]]),
    start: standardGrid,
    palette: Object.freeze({ turf: [0.39,0.31,0.19], runoff: [0.56,0.47,0.34], accent: [0.72,0.28,0.10], sky: ['#a66b53','#e3b486','#72724f'] })
  })
});

export const DEFAULT_TRACK = 'lantern-park';
export const TRACK_LIST = Object.freeze(Object.values(TRACKS));

export function getTrack(id = DEFAULT_TRACK) {
  return TRACKS[id] || TRACKS[DEFAULT_TRACK];
}

const circuits = new Map(TRACK_LIST.map(track => [track.id, circuitFrom(track.anchors)]));
export function trackCircuit(id = DEFAULT_TRACK) {
  return circuits.get(getTrack(id).id);
}

