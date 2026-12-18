import terrainRaw from '../data/guangzhou-terrain.json?raw';
import type { GpxReport } from './gpx';
import { elevationReport } from './elevation';

const evidence = JSON.parse(terrainRaw) as {
  source: string; verticalDatum: string;
  samples: { lat: number; lon: number; elevationM: number | null }[];
};
export function sampleElevationReport(course: GpxReport) {
  const matches = course.points.length === evidence.samples.length &&
    course.points.every((p, i) => p.lat === evidence.samples[i].lat && p.lon === evidence.samples[i].lon);
  return elevationReport(course, matches ? {
    source: evidence.source, verticalDatum: evidence.verticalDatum,
    elevationsM: evidence.samples.map(p => p.elevationM)
  } : undefined);
}
export function renderElevation(course: GpxReport) {
  const result = sampleElevationReport(course);
  const chart = document.getElementById('elevation-chart')!;
  const values = course.points.flatMap(p => p.elevationM === null ? [] : [p.elevationM]);
  values.push(...result.comparisons.flatMap(p => p.terrainM === null ? [] : [p.terrainM]));
  const low = Math.min(...values), high = Math.max(...values);
  const x = (i: number) => 45 + 720 * course.points[i].distanceM / (course.totalDistanceM || 1);
  const y = (v: number) => 165 - 130 * (v - low) / (high - low || 1);
  let svg = '';
  for (const s of result.segments) {
    const a = course.points[s.from].elevationM, b = course.points[s.to].elevationM;
    const ta = result.comparisons[s.from].terrainM, tb = result.comparisons[s.to].terrainM;
    const line = (v: number, w: number, color: string) => `<line x1="${x(s.from)}" y1="${y(v)}" x2="${x(s.to)}" y2="${y(w)}" stroke="${color}" stroke-width="2"/>`;
    if (a !== null && b !== null) svg += line(a, b, result.comparisons[s.to].flag === 'review' ? '#efb65d' : '#65c9b2');
    if (ta !== null && tb !== null) svg += line(ta, tb, '#9ba8ed');
  }
  if (values.length) svg += `<text x="45" y="20" fill="#aab8c5" font-size="12">${low}–${high} m</text>`;
  chart.innerHTML = svg;
  const grades = result.segments.flatMap(s => s.gradePercent === null ? [] : [s.gradePercent]);
  const reviews = result.comparisons.filter(p => p.flag === 'review').length;
  document.getElementById('elevation-summary')!.textContent =
    `Raw ascent ${result.rawAscentM.toFixed(1)} m · segment grade ${grades.length ? Math.min(...grades).toFixed(1) + ' to ' + Math.max(...grades).toFixed(1) + '%' : 'unknown'} · ${reviews} differences above 10 m. ` +
    (result.terrainComparison.source ?? 'Terrain unavailable for this track') + '. GPX datum unknown. Raw points, no smoothing; ascent is not official.';
  return result;
}
