import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streetReport } from '../src/street-report.js';
test('street report distinguishes mapped heights from estimates and credits OSM', () => {
  const r = streetReport();
  assert.ok(r.roads > 0 && r.buildings > 0);
  assert.equal(r.buildings, r.heightFromTags + r.estimatedHeight);
  assert.ok(r.estimatedHeight > 0);
  assert.match(r.attribution, /OpenStreetMap/);
});
