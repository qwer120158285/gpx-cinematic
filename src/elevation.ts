import type { GpxReport } from './gpx';

export type TerrainEvidence = { source: string; elevationsM: (number | null)[]; verticalDatum: string | null };
export function elevationReport(course: GpxReport, terrain?: TerrainEvidence) {
  if (terrain && terrain.elevationsM.length !== course.points.length) throw new Error('Terrain samples must correspond to GPX points');
  const segments = course.segments.map(s => {
    const a = course.points[s.from].elevationM, b = course.points[s.to].elevationM;
    return { ...s, gradePercent: a === null || b === null || !s.distanceM ? null : (b - a) / s.distanceM * 100 };
  });
  let rawAscentM = 0;
  for (const s of course.segments) {
    const a = course.points[s.from].elevationM, b = course.points[s.to].elevationM;
    if (a !== null && b !== null) rawAscentM += Math.max(0, b - a);
  }
  const comparisons = course.points.map((p, i) => {
    const ground = terrain?.elevationsM[i] ?? null;
    const differenceM = ground === null || p.elevationM === null ? null : p.elevationM - ground;
    return { index: i, terrainM: ground, differenceM,
      flag: differenceM === null ? 'unknown' : Math.abs(differenceM) > 10 ? 'review' : 'unverified' };
  });
  return {
    rawAscentM, segments, comparisons,
    terrainComparison: { status: terrain ? 'unverified' : 'unavailable', source: terrain?.source ?? null,
      verticalDatum: terrain?.verticalDatum ?? null, reviewThresholdM: 10 },
    method: 'Original GPX points; horizontal great-circle distance; raw positive differences within connected segments. No smoothing or official ascent validation. Differences above 10 m are review flags only; GPX datum is unknown.'
  };
}
