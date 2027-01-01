export const DEFAULT_TRACK_ID = 'lantern-park';

export const TRACK_LIST = Object.freeze([
  Object.freeze({
    id: 'lantern-park', name: 'Lantern Park', country: 'Lantern City', laps: 3,
    environment: 'woodland', start: Object.freeze({ x: -100, z: 0 }),
    anchors: Object.freeze([
      [-130, 0], [-72, 0], [0, 0], [78, 0], [130, -15], [151, -48],
      [136, -83], [92, -102], [38, -101], [-18, -80], [-72, -94],
      [-123, -82], [-151, -48], [-151, -18]
    ])
  }),
  Object.freeze({
    id: 'lantern-bay', name: 'Lantern Bay', country: 'East Lantern Coast', laps: 3,
    environment: 'coast', start: Object.freeze({ x: -125, z: 0 }),
    anchors: Object.freeze([
      [-150, 0], [-118, -24], [-69, -35], [-12, -28], [40, -10], [94, 5],
      [137, 22], [153, 53], [134, 84], [91, 101], [42, 95], [-2, 76],
      [-53, 69], [-103, 77], [-143, 58], [-159, 31]
    ])
  }),
  Object.freeze({
    id: 'crystal-ridge', name: 'Crystal Ridge', country: 'North Lantern Range', laps: 3,
    environment: 'ridge', start: Object.freeze({ x: -130, z: 0 }),
    anchors: Object.freeze([
      [-153, 0], [-122, -33], [-79, -52], [-33, -43], [3, -14], [38, -51],
      [85, -79], [127, -63], [151, -30], [145, 7], [118, 39], [83, 43],
      [51, 68], [6, 86], [-46, 83], [-95, 59]
    ])
  }),
  Object.freeze({
    id: 'sunset-speedway', name: 'Sunset Speedway', country: 'West Lantern Plains', laps: 4,
    environment: 'speedway', start: Object.freeze({ x: -130, z: -22 }),
    anchors: Object.freeze([
      [-155, -22], [-131, -50], [-88, -67], [-32, -72], [26, -69], [81, -57],
      [124, -35], [146, -4], [145, 28], [121, 54], [78, 68], [23, 72],
      [-34, 66], [-84, 52], [-125, 32], [-151, 5]
    ])
  })
]);

export const TRACKS = Object.freeze(Object.fromEntries(TRACK_LIST.map(track => [track.id, track])));
export function getTrack(trackId = DEFAULT_TRACK_ID) {
  return TRACKS[trackId] || TRACKS[DEFAULT_TRACK_ID];
}
