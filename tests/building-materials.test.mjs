import test from 'node:test';
import assert from 'node:assert/strict';
import { facadeStyleIndex, metreWallUV } from '../src/building-materials.ts';

test('facade styles are stable and use mapped building types when available', () => {
  assert.equal(facadeStyleIndex('735437861', 'office'), 1);
  assert.ok([0, 2].includes(facadeStyleIndex('735437861', 'apartments')));
  assert.equal(facadeStyleIndex('735437861'), facadeStyleIndex('735437861'));
});

test('diagonal walls retain metre scale and vertical coordinates', () => {
  const vertices = [0, 0, 0, 3, 4, 0, 3, 4, 6, 0, 0, 6];
  const uv = metreWallUV.generateSideWallUV(null, vertices, 0, 1, 2, 3);
  assert.deepEqual(uv.map(p => [p.x, p.y]), [[0,0],[5,0],[5,6],[0,6]]);
});
