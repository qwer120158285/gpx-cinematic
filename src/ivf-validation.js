export function validateIvf(buffer, expected) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const text = (offset, length) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  if (bytes.length < 32 || text(0, 4) !== 'DKIF' || view.getUint16(4, true) !== 0 ||
      view.getUint16(6, true) !== 32 || text(8, 4) !== 'VP80') throw new Error('Invalid VP8 IVF header');
  const width = view.getUint16(12, true), height = view.getUint16(14, true);
  const frameCount = view.getUint32(24, true);
  if (!width || !height || width !== expected.width || height !== expected.height ||
      frameCount !== expected.frames || !view.getUint32(16, true) || !view.getUint32(20, true)) {
    throw new Error('Unexpected IVF dimensions, frame count or time base');
  }
  let offset = 32, count = 0;
  while (offset < bytes.length) {
    if (bytes.length - offset < 12) throw new Error('Truncated IVF frame header');
    const size = view.getUint32(offset, true);
    if (!size || size > bytes.length - offset - 12) throw new Error('Invalid IVF frame length');
    offset += 12 + size;
    count++;
  }
  if (count !== frameCount) throw new Error('IVF frame count mismatch');
  return { status: 'structure validated', width, height, frameCount, byteLength: bytes.length };
}
