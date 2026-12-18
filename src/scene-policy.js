export const origin = [113.3245, 23.1065];
export function projectCoordinate(lon, lat) {
  return [(lon - origin[0]) * 111320 * Math.cos(origin[1] * Math.PI / 180),
    (origin[1] - lat) * 111320];
}
export function detailAtDistance(m) {
  return m < 100 ? 'near' : m < 700 ? 'mid' : 'far';
}

export function comparisonReport(view, buildings, tower, evidence, manualMinutes) {
  return {
    view, evidence, manualMinutes,
    detail: {tower, buildings, thresholdsM: [100, 700]},
    reviews: {ground: {status: 'pending'}, aerial: {status: 'pending'}}
  };
}
