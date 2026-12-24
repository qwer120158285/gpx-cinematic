import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate } from '../src/offline-report.js';
test('unknown stages prevent a complete cost estimate', () => {
  assert.equal(estimate({render: 20, readback: 5, encoding: null, disk: null}, 10, 100).totalMs, null);
});
test('measured stages scale by output frames', () => {
  assert.equal(estimate({render: 20, readback: 5, encoding: 10, disk: 5}, 10, 100).totalMs, 400);
});
