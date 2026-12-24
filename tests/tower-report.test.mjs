import { test } from 'node:test';
import assert from 'node:assert/strict';
import { towerEvidence } from '../src/tower-evidence.js';

test('report identifies the reconstructed tower dimensions and their provenance', () => {
  assert.equal(towerEvidence.dimensions.totalHeightM, 600);
  assert.equal(towerEvidence.dimensions.waistHeightM, 280);
  assert.equal(towerEvidence.dimensions.outerColumns, 24);
  assert.ok(towerEvidence.sources.length);
  assert.ok(towerEvidence.estimates.length);
});
test('preview offers ground, aerial and M0 comparisons', async () => {
  const { previewViews } = await import('../src/tower-views.js');
  assert.deepEqual(previewViews.map(v => v.id), ['ground', 'opposite', 'aerial', 'm0']);
  assert.ok(previewViews.find(v => v.id === 'aerial').position[1] > 600);
});
