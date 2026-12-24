import test from 'node:test';
import assert from 'node:assert/strict';
import { flipRgbaRows } from '../src/rgba-rows.js';

test('WebGL rows are reordered from bottom-up to top-down', () => {
  const pixels = new Uint8Array([1,2,3,4, 5,6,7,8, 9,10,11,12, 13,14,15,16]);
  assert.deepEqual([...flipRgbaRows(pixels, 2, 2)], [9,10,11,12,13,14,15,16,1,2,3,4,5,6,7,8]);
});
