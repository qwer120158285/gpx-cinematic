import test from 'node:test';
import assert from 'node:assert/strict';
import { detailAtDistance, projectCoordinate } from '../src/scene-policy.js';

test('detail decreases with distance from camera in metres', () => {
  assert.equal(detailAtDistance(30), 'near');
  assert.equal(detailAtDistance(300), 'mid');
  assert.equal(detailAtDistance(1200), 'far');
});
test('geographic coordinates use a common metre origin with north toward negative z', () => {
  assert.deepEqual(projectCoordinate(113.3245, 23.1065), [0, 0]);
  const [x,z] = projectCoordinate(113.3245, 23.1075);
  assert.equal(x, 0);
  assert.ok(z < -110 && z > -112);
});

test('comparison report keeps unreviewed cameras and unknown effort explicit', async () => {
  const { comparisonReport } = await import('../src/scene-policy.js');
  const report = comparisonReport('ground', { near: 2, mid: 3, far: 4 }, 'mid', {}, null);
  assert.equal(report.reviews.ground.status, 'pending');
  assert.equal(report.reviews.aerial.status, 'pending');
  assert.equal(report.manualMinutes, null);
  assert.deepEqual(report.detail.buildings, { near: 2, mid: 3, far: 4 });
});
