import { validateIvf } from './ivf-validation.js';
import { flipRgbaRows } from './rgba-rows.js';
import { estimate } from './offline-report.js';
export async function runOffline(gl, draw, device) {
  if (!globalThis.VideoEncoder || !globalThis.VideoFrame) throw new Error('WebCodecs unavailable');
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight, frames = 12, fps = 30;
  const config = {codec:'vp8', width, height, framerate:fps, bitrate:4000000};
  if (!(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('VP8 encoding unavailable');
  const pixels = new Uint8Array(width * height * 4);
  const samples = [];
  let render = 0, readback = 0;
  for (let i = 0; i < frames; i++) {
    let t = performance.now(); draw(i); gl.finish(); render += performance.now() - t;
    t = performance.now(); gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    readback += performance.now() - t;
    samples.push(flipRgbaRows(pixels, width, height));
  }
  const chunks = []; let failure;
  const encoder = new VideoEncoder({output: chunk => {
    const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); chunks.push(data);
  }, error: e => { failure = e; }});
  const t = performance.now();
  encoder.configure(config);
  for (let i = 0; i < frames; i++) {
    const frame = new VideoFrame(samples[i], {format:'RGBA', codedWidth:width, codedHeight:height, timestamp: Math.round(i * 1e6 / fps)});
    encoder.encode(frame, {keyFrame:i === 0}); frame.close();
  }
  await encoder.flush(); encoder.close();
  if (failure) throw failure;
  const encoding = performance.now() - t;
  // IVF framing for VP8, playable with ffplay or convertible with FFmpeg.
  const header = new Uint8Array(32), h = new DataView(header.buffer);
  header.set([68,75,73,70]); h.setUint16(6,32,true); header.set([86,80,56,48],8);
  h.setUint16(12,width,true); h.setUint16(14,height,true);
  h.setUint32(16,fps,true); h.setUint32(20,1,true); h.setUint32(24,chunks.length,true);
  const parts = [header];
  chunks.forEach((data,i) => {
    const b = new Uint8Array(12), v = new DataView(b.buffer);
    v.setUint32(0,data.length,true); v.setUint32(4,i,true); parts.push(b,data);
  });
  const video = new Blob(parts, {type:'video/x-ivf'});
  const validation = validateIvf(await video.arrayBuffer(), {width, height, frames});
  let disk = null, diskNote = 'Origin private filesystem unavailable';
  try {
    const root = await navigator.storage.getDirectory();
    const name = 'offline-experiment-' + crypto.randomUUID() + '.ivf';
    const start = performance.now();
    const file = await root.getFileHandle(name, {create:true});
    const writer = await file.createWritable(); await writer.write(video); await writer.close();
    disk = performance.now() - start;
    await root.removeEntry(name);
    diskNote = 'Origin private filesystem write and close; OS cache may absorb writes';
  } catch (e) { diskNote = String(e); }
  const stages = {render, readback, encoding, disk};
  return {video, report:{timestamp:new Date().toISOString(), width,height,fps,frames,device,
    stagesMs:stages, validation, diskNote, codec:'VP8/IVF', orientation:'WebGL rows converted to top-down',
    estimate:estimate(stages,frames,300),
    limitations:'Serial stage totals exclude setup, pixel array copying, IVF packaging and download; encoder timing includes frame construction and flush. 300 frames assumes unchanged scene complexity and throughput.'}};
}
