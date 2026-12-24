import test from 'node:test';
import assert from 'node:assert/strict';
import { validateIvf } from '../src/ivf-validation.js';

function fixture() {
  const bytes = new Uint8Array(45), view = new DataView(bytes.buffer);
  bytes.set([68,75,73,70], 0);
  view.setUint16(6, 32, true);
  bytes.set([86,80,56,48], 8);
  view.setUint16(12, 2, true); view.setUint16(14, 3, true);
  view.setUint32(16, 30, true); view.setUint32(20, 1, true);
  view.setUint32(24, 1, true); view.setUint32(32, 1, true);
  return bytes;
}
const expected = {width: 2, height: 3, frames: 1};
test('accepts a complete IVF frame with expected dimensions', () => {
  assert.equal(validateIvf(fixture().buffer, expected).frameCount, 1);
});
test('rejects invalid headers, dimensions, counts and truncated frames', () => {
  const bad = fixture(); bad[0] = 0;
  assert.throws(() => validateIvf(bad.buffer, expected), /header/);
  assert.throws(() => validateIvf(fixture().buffer, {...expected, width: 4}), /dimensions/);
  assert.throws(() => validateIvf(fixture().buffer, {...expected, frames: 2}), /frame count/);
  assert.throws(() => validateIvf(fixture().slice(0, 44).buffer, expected), /length/);
  const missing = fixture(); new DataView(missing.buffer).setUint32(32, 0, true);
  assert.throws(() => validateIvf(missing.buffer, expected), /length/);
});
