import { haixinshaOrigin } from './haixinsha-data.js';
export const origin = haixinshaOrigin;
export function projectCoordinate(lon, lat) {
  return [(lon - origin[0]) * 111320 * Math.cos(origin[1] * Math.PI / 180),
    (origin[1] - lat) * 111320];
}
export const detailThresholdsM = [100, 700];
export function detailAtDistance(m) {
  return m < detailThresholdsM[0] ? 'near' : m < detailThresholdsM[1] ? 'mid' : 'far';
}

export function comparisonReport(view, buildings, tower, evidence, manualMinutes) {
  return {
    view, evidence, manualMinutes,
    detail: {tower, buildings, thresholdsM: detailThresholdsM},
    reviews: {ground: {status: 'pending'}, aerial: {status: 'pending'}}
  };
}
