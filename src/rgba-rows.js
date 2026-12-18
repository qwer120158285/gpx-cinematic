export function flipRgbaRows(pixels, width, height) {
  const stride = width * 4;
  const result = new Uint8Array(pixels.length);
  for (let y = 0; y < height; y++) {
    result.set(pixels.subarray(y * stride, (y + 1) * stride), (height - 1 - y) * stride);
  }
  return result;
}
