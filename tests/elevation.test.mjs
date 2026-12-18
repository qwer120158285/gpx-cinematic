import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeGpx } from '../src/gpx.ts';
import { elevationReport } from '../src/elevation.ts';

test('elevation report calculates ascent and grade without inventing terrain', () => {
  const gpx = '<gpx><trkseg><trkpt lat="0" lon="0"><ele>10</ele></trkpt><trkpt lat="0" lon="0.001"><ele>20</ele></trkpt><trkpt lat="0" lon="0.002"><ele>15</ele></trkpt></trkseg></gpx>';
  const result = elevationReport(analyzeGpx(gpx));
  assert.equal(result.rawAscentM, 10);
  assert.equal(result.terrainComparison.status, 'unavailable');
  assert.ok(result.segments[0].gradePercent > 8 && result.segments[0].gradePercent < 10);
});
test('paired terrain marks large differences for review and excludes disconnected ascent', () => {
  const gpx = '<gpx><trkseg><trkpt lat="0" lon="0"><ele>10</ele></trkpt><trkpt lat="0" lon="0.001"><ele>20</ele></trkpt></trkseg><trkseg><trkpt lat="0" lon="1"><ele>100</ele></trkpt><trkpt lat="0" lon="1.001"><ele>101</ele></trkpt></trkseg></gpx>';
  const result = elevationReport(analyzeGpx(gpx), { source: 'survey', verticalDatum: null, elevationsM: [0, 0, null, null] });
  assert.equal(result.rawAscentM, 11);
  assert.equal(result.comparisons[1].flag, 'review');
  assert.equal(result.comparisons[2].flag, 'unknown');
});
