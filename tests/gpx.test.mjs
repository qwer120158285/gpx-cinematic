import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeGpx } from '../src/gpx.ts';

test('sample report identifies sparse course and source', () => {
  const report = analyzeGpx(readFileSync('data/guangzhou-reti-sports.gpx', 'utf8'));
  assert.equal(report.points.length, 156);
  assert.equal(report.source.creator, 'RetiSports - https://retisports.com');
  assert.ok(report.segments.some(segment => segment.distanceM > 2500 && segment.sparse));
});

test('selected range reports only its inclusive points and explains selection', async () => {
  const { selectRange } = await import('../src/gpx.ts');
  const report = analyzeGpx(readFileSync('data/guangzhou-reti-sports.gpx', 'utf8'));
  const range = selectRange(report, 0, 2);
  assert.equal(range.startIndex, 0);
  assert.equal(range.endIndex, 2);
  assert.equal(range.pointCount, 3);
  assert.ok(range.distanceM > 0);
  assert.match(range.basis, /sparse/i);
  assert.throws(() => selectRange(report, 2, 1));
});
