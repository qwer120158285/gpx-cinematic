import { reconstructedScene, updateSceneDetail } from './comparison';
import * as THREE from "three";
import "./style.css";
import { makeReconstructedTower } from "./reconstructed-tower";
import { towerEvidence } from "./tower-evidence.js";
import { previewViews } from "./tower-views.js";

type ProfileId = "A" | "B" | "C" | "D";
type Profile = { id: ProfileId; width: number; height: number; highQuality: boolean; shadows: boolean; cinematic: boolean; };
const PROFILES: Record<ProfileId, Profile> = {
  A: { id: "A", width: 1280, height: 720, highQuality: false, shadows: false, cinematic: false },
  B: { id: "B", width: 1920, height: 1080, highQuality: false, shadows: false, cinematic: false },
  C: { id: "C", width: 1920, height: 1080, highQuality: true, shadows: true, cinematic: false },
  D: { id: "D", width: 1920, height: 1080, highQuality: true, shadows: true, cinematic: true }
};
const FPS = 30;
const DURATION_SECONDS = 10;
const FRAME_COUNT = FPS * DURATION_SECONDS;
const WARMUP_FRAMES = 30;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const viewport = $("viewport");
const profileSelect = $("profile") as HTMLSelectElement;
const runButton = $("run") as HTMLButtonElement;
const downloadButton = $("download") as HTMLButtonElement;
let lastReport: Record<string, unknown> | null = null;
let activeRenderer: THREE.WebGLRenderer | null = null;

function radiusAt(t: number): number {
  const stops = [{ y: 0, r: 88 }, { y: 120, r: 62 }, { y: 260, r: 28 }, { y: 450, r: 66 }];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    if (t <= b.y) {
      const u = THREE.MathUtils.clamp((t - a.y) / (b.y - a.y), 0, 1);
      return THREE.MathUtils.lerp(a.r, b.r, u);
    }
  }
  return 66;
}

function makeM0Tower(highQuality: boolean): THREE.Group {
  const tower = new THREE.Group();
  const height = 450;
  const divisions = highQuality ? 64 : 32;
  const levels = highQuality ? 56 : 28;
  const points: THREE.Vector3[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= levels; j++) {
    const y = height * j / levels;
    const r = radiusAt(y);
    for (let i = 0; i < divisions; i++) {
      const a = Math.PI * 2 * i / divisions;
      points.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
  }
  for (let j = 0; j < levels; j++) {
    for (let i = 0; i < divisions; i++) {
      const next = (i + 1) % divisions;
      const a = j * divisions + i, b = j * divisions + next;
      const c = (j + 1) * divisions + i, d = (j + 1) * divisions + next;
      indices.push(a, c, b, b, c, d);
    }
  }
  const shellGeometry = new THREE.BufferGeometry();
  shellGeometry.setFromPoints(points);
  shellGeometry.setIndex(indices);
  shellGeometry.computeVertexNormals();
  const shell = new THREE.Mesh(shellGeometry, new THREE.MeshStandardMaterial({
    color: highQuality ? 0x789aa5 : 0x91a8ae,
    metalness: 0.72, roughness: highQuality ? 0.24 : 0.42,
    side: THREE.DoubleSide, wireframe: true
  }));
  shell.castShadow = true;
  tower.add(shell);

  // Structural diagonals and horizontal belt rings, represented as line segments.
  const linePositions: number[] = [];
  for (let j = 0; j <= levels; j++) {
    const y = height * j / levels, r = radiusAt(y);
    for (let i = 0; i < divisions; i++) {
      const a = Math.PI * 2 * i / divisions;
      const b = Math.PI * 2 * (i + 1) / divisions;
      if (j % 2 === 0) linePositions.push(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(b) * r, y, Math.sin(b) * r);
      if (j < levels) {
        const y2 = height * (j + 1) / levels, r2 = radiusAt(y2);
        const target = (i + (j % 2 === 0 ? 1 : divisions - 1)) % divisions;
        const a2 = Math.PI * 2 * target / divisions;
        linePositions.push(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a2) * r2, y2, Math.sin(a2) * r2);
      }
    }
  }
  const latticeGeometry = new THREE.BufferGeometry();
  latticeGeometry.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
  const lattice = new THREE.LineSegments(latticeGeometry, new THREE.LineBasicMaterial({ color: 0xc4d8d5 }));
  tower.add(lattice);

  const platformHeights = [112, 168, 238, 310, 382, 444];
  for (const y of platformHeights) {
    const r = radiusAt(y) * 1.16;
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r * 1.015, highQuality ? 5 : 3, highQuality ? 64 : 32),
      new THREE.MeshStandardMaterial({ color: 0x526c78, metalness: 0.82, roughness: 0.3 })
    );
    platform.position.y = y;
    platform.castShadow = true;
    platform.receiveShadow = true;
    tower.add(platform);
  }

  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 8, 150, highQuality ? 16 : 8),
    new THREE.MeshStandardMaterial({ color: 0xb7c7c7, metalness: 0.8, roughness: 0.24 })
  );
  antenna.position.y = 525;
  tower.add(antenna);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(4, highQuality ? 24 : 12, highQuality ? 16 : 8),
    new THREE.MeshBasicMaterial({ color: 0xff6655 })
  );
  beacon.position.y = 599;
  tower.add(beacon);
  tower.position.y = 0;
  return tower;
}

function makeScene(profile: Profile, m0 = false): { scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer } {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101c2a);
  scene.fog = new THREE.Fog(0x101c2a, 850, 2400);
  const camera = new THREE.PerspectiveCamera(38, profile.width / profile.height, 1, 4000);
  camera.position.set(900, 390, 900);

  const renderer = new THREE.WebGLRenderer({ antialias: profile.highQuality, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(profile.width, profile.height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = profile.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x101c2a);
  viewport.replaceChildren(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xb8d7e8, 0x25313a, 2.0));
  const key = new THREE.DirectionalLight(0xffe0b4, 3.2);
  key.position.set(450, 800, 350);
  key.castShadow = profile.shadows;
  key.shadow.mapSize.set(profile.highQuality ? 2048 : 1024, profile.highQuality ? 2048 : 1024);
  key.shadow.camera.left = -180; key.shadow.camera.right = 180;
  key.shadow.camera.top = 620; key.shadow.camera.bottom = -20;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x65a8dc, 2.0);
  rim.position.set(-500, 350, -350);
  scene.add(rim);

  const tower = m0 ? makeM0Tower(profile.highQuality) : makeReconstructedTower(profile.highQuality);
  scene.add(tower);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(1250, profile.highQuality ? 128 : 48),
    new THREE.MeshStandardMaterial({ color: 0x182b34, roughness: 0.92, metalness: 0.05 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -2;
  ground.receiveShadow = true;
  scene.add(ground);

  // A sparse radial ground grid gives scale cues without loading city assets.
  const grid = new THREE.GridHelper(1600, 40, 0x38505b, 0x263d48);
  grid.position.y = -1;
  scene.add(grid);
  return { scene, camera, renderer };
}

function placeCamera(camera: THREE.PerspectiveCamera, frame: number, cinematic: boolean): void {
  const t = frame / (FRAME_COUNT - 1);
  const angle = -0.72 + t * Math.PI * 2;
  const radius = cinematic ? 1040 - 180 * Math.sin(t * Math.PI) : 1120;
  const height = cinematic ? 270 + 260 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2)) : 360;
  camera.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
  const targetY = cinematic ? 230 + 55 * Math.sin(t * Math.PI * 2) : 270;
  camera.lookAt(0, targetY, 0);
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] ?? 0;
}
function fmt(value: number): string { return `${value.toFixed(2)} ms`; }
function rendererName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
}
function memoryMb(): number | null {
  const perf = performance as Performance & { memory?: { usedJSHeapSize: number } };
  return perf.memory ? perf.memory.usedJSHeapSize / 1024 / 1024 : null;
}
function saveJson(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

async function runBenchmark(): Promise<void> {
  runButton.disabled = true;
  downloadButton.disabled = true;
  lastReport = null;
  const profile = PROFILES[profileSelect.value as ProfileId];
  $("resolution").textContent = `${profile.width} × ${profile.height}`;
  $("status").textContent = "Building scene…";
  $("progress").textContent = `0 / ${FRAME_COUNT}`;
  $("progress-bar").style.width = "0%";
  $("result-note").textContent = "Benchmark running. Avoid switching tabs or interacting with the machine.";

  if (activeRenderer) { activeRenderer.dispose(); activeRenderer = null; }
  const { scene, camera, renderer } = makeScene(profile);
  activeRenderer = renderer;
  const gl = renderer.getContext();
  const gpu = rendererName(gl);
  const timings: number[] = [];
  let peakMemory = memoryMb() ?? 0;

  try {
    $("status").textContent = `Warming up · ${WARMUP_FRAMES} frames`;
    for (let i = 0; i < WARMUP_FRAMES; i++) {
      placeCamera(camera, i, profile.cinematic);
      renderer.render(scene, camera);
      gl.finish();
    }
    $("status").textContent = "Measuring…";
    const totalStart = performance.now();
    for (let frame = 0; frame < FRAME_COUNT; frame++) {
      const start = performance.now();
      placeCamera(camera, frame, profile.cinematic);
      renderer.render(scene, camera);
      gl.finish();
      const elapsed = performance.now() - start;
      timings.push(elapsed);
      peakMemory = Math.max(peakMemory, memoryMb() ?? 0);
      if (frame % 3 === 0 || frame === FRAME_COUNT - 1) {
        $("progress").textContent = `${frame + 1} / ${FRAME_COUNT}`;
        $("progress-bar").style.width = `${(frame + 1) / FRAME_COUNT * 100}%`;
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      }
    }
    const wallClockMs = performance.now() - totalStart;
    const totalRenderMs = timings.reduce((a, b) => a + b, 0);
    const average = totalRenderMs / timings.length;
    const info = renderer.info;
    const report = {
      project: "gpx-cinematic",
      benchmark: "guangzhou-tower-reconstruction-v1",
      towerEvidence,
      reviews,
      timestamp: new Date().toISOString(),
      profile,
      durationSeconds: DURATION_SECONDS,
      targetFps: FPS,
      frameCount: FRAME_COUNT,
      warmupFrames: WARMUP_FRAMES,
      timingMethod: "performance.now around camera update + renderer.render + WebGLRenderingContext.finish",
      timingMs: {
        average, median: percentile(timings, 0.5), p95: percentile(timings, 0.95),
        p99: percentile(timings, 0.99), min: Math.min(...timings), max: Math.max(...timings),
        totalRender: totalRenderMs, wallClock: wallClockMs, effectiveFps: 1000 / average
      },
      runtime: {
        userAgent: navigator.userAgent, platform: navigator.platform,
        webglVersion: gl instanceof WebGL2RenderingContext ? "WebGL2" : "WebGL1",
        renderer: gpu, vendor: gl.getParameter(gl.VENDOR),
        maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
        peakJsHeapMb: peakMemory || null
      },
      scene: { drawCalls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures },
      frameTimingsMs: timings,
      notes: [
        "Procedural visual approximation; not an official or survey-accurate Guangzhou Tower model.",
        "Browser/WebGL render time only. Video encoding, disk I/O, and FFmpeg are not included.",
        "gl.finish() is called for each frame to wait for submitted GPU work; this is a synchronized benchmark, not an interactive frame-rate test.",
        "Keep browser, power mode, and background load consistent when comparing runs."
      ]
    };
    lastReport = report;
    $("avg").textContent = fmt(average);
    $("p95").textContent = fmt(percentile(timings, 0.95));
    $("fps").textContent = (1000 / average).toFixed(2);
    $("total").textContent = `${(totalRenderMs / 1000).toFixed(2)} s`;
    $("gpu").textContent = gpu;
    $("memory").textContent = peakMemory ? `${peakMemory.toFixed(1)} MB` : "Unavailable";
    $("calls").textContent = String(info.render.calls);
    $("triangles").textContent = info.render.triangles.toLocaleString();
    $("range").textContent = `${fmt(Math.min(...timings))} – ${fmt(Math.max(...timings))}`;
    $("status").textContent = "Complete";
    $("result-note").textContent = average <= 1000 / FPS
      ? "Average frame time is within the 33.33 ms target. This does not by itself prove a stable 30-fps video pipeline."
      : "Average frame time exceeds 33.33 ms. The measured render path is below the 30-fps target on this run.";
    downloadButton.disabled = false;
    // Save a still preview of the final camera frame.
    renderer.domElement.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = `guangzhou-tower-${profile.id}-preview.png`; link.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  } catch (error) {
    $("status").textContent = "Failed";
    $("result-note").textContent = error instanceof Error ? error.message : String(error);
  } finally {
    runButton.disabled = false;
  }
}

runButton.addEventListener("click", () => void runBenchmark());
downloadButton.addEventListener("click", () => {
  if (lastReport) saveJson(lastReport, `gpx-cinematic-benchmark-${profileSelect.value}.json`);
});
profileSelect.addEventListener("change", () => {
  const profile = PROFILES[profileSelect.value as ProfileId];
  $("resolution").textContent = `${profile.width} × ${profile.height}`;
});

// Preview and review use the same scene entry as the benchmark.
let previewScene: ReturnType<typeof makeScene> | null = null;
const viewSelect = $("view") as HTMLSelectElement;
const reviewStatus = $("review-status") as HTMLSelectElement;
const reviewNotes = $("review-notes") as HTMLTextAreaElement;
const photoLink = $("photo") as HTMLAnchorElement;
for (const view of previewViews) {
  const option = document.createElement("option");
  option.value = view.id;
  option.textContent = view.label;
  viewSelect.append(option);
}
function showPreview(): void {
  const view = previewViews.find(v => v.id === viewSelect.value) ?? previewViews[0];
  if (activeRenderer) activeRenderer.dispose();
  previewScene = makeScene(PROFILES.B, view.id === "m0");
  activeRenderer = previewScene.renderer;
  const { scene, camera, renderer } = previewScene;
  camera.position.fromArray(view.position);
  camera.lookAt(new THREE.Vector3().fromArray(view.target));
  renderer.render(scene, camera);
  photoLink.href = view.photo;
  const image = $("reference-image") as HTMLImageElement;
  const filename = decodeURIComponent(view.photo.split("File:")[1]);
  image.src = "https://commons.wikimedia.org/wiki/Special:FilePath/" + filename;
}
function reviewRecord() {
  return {
    view: viewSelect.value, status: reviewStatus.value,
    notes: reviewNotes.value, reference: photoLink.href,
    recordedAt: new Date().toISOString()
  };
}
const reviews: ReturnType<typeof reviewRecord>[] = [];
$("save-review").addEventListener("click", () => {
  reviews.push(reviewRecord());
  $("review-result").textContent = JSON.stringify(reviews, null, 2);
  saveJson({ towerEvidence, reviews }, "guangzhou-tower-review.json");
});
viewSelect.addEventListener("change", showPreview);
showPreview();

import { summarize, compareReports, renderingKind } from './benchmark-report.js';
type PairedReport = {
  protocol: string; machine: string; timestamp: string; config: Record<string, unknown>;
  scenes: Record<string, { frameTimingsMs: number[]; renderer: string; rendering: string; [key: string]: unknown }>;
};
let paired: PairedReport | null = null;
let imported: PairedReport[] = [];
function displayPairs() {
  try {
    const result = compareReports(imported);
    $("fixed-result").textContent = JSON.stringify(result, null, 2);
  } catch (error) { $("fixed-result").textContent = String(error); }
}
$("fixed-run").addEventListener("click", async () => {
  const button = $("fixed-run") as HTMLButtonElement;
  const download = $("fixed-download") as HTMLButtonElement;
  button.disabled = true; runButton.disabled = true; viewSelect.disabled = true; download.disabled = true;
  paired = null;
  const profile = PROFILES.A;
  const config = { width: profile.width, height: profile.height, profile: profile.id,
    highQuality: profile.highQuality, shadows: profile.shadows, cinematic: profile.cinematic,
    frames: FRAME_COUNT, warmup: WARMUP_FRAMES, camera: 'orbit-v1', pixelRatio: 1,
    threeRevision: THREE.REVISION, timing: 'camera-render-finish' };
  const scenes: PairedReport['scenes'] = {};
  try {
    if (activeRenderer) { activeRenderer.dispose(); activeRenderer.forceContextLoss(); activeRenderer = null; }
    for (const key of ['m0', 'reconstructed']) {
      $("fixed-result").textContent = 'Measuring ' + key;
      const {scene, camera, renderer} = makeScene(profile, true);
      activeRenderer = renderer;
      const measuredScene = key === 'm0' ? scene : reconstructedScene;
      const gl = renderer.getContext();
      const name = rendererName(gl);
      const times: number[] = [];
      for (let i = 0; i < WARMUP_FRAMES; i++) {
        placeCamera(camera, i, profile.cinematic);
        if (key !== 'm0') updateSceneDetail(camera.position);
        renderer.render(measuredScene, camera); gl.finish();
      }
      for (let i = 0; i < FRAME_COUNT; i++) {
        const start = performance.now();
        placeCamera(camera, i, profile.cinematic);
        if (key !== 'm0') updateSceneDetail(camera.position);
        renderer.render(measuredScene, camera); gl.finish();
        times.push(performance.now() - start);
        if (i % 10 === 0) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      }
      scenes[key] = { frameTimingsMs: times, renderer: name, rendering: renderingKind(name),
        ...summarize(times), runtime: { userAgent: navigator.userAgent, platform: navigator.platform,
          webgl: gl.getParameter(gl.VERSION), vendor: gl.getParameter(gl.VENDOR) },
        timestamp: new Date().toISOString() };
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
          object.geometry.dispose();
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
        }
      });
      renderer.dispose(); renderer.forceContextLoss(); activeRenderer = null;
    }
    paired = { timestamp: new Date().toISOString(), protocol: 'fixed-v1', machine: ($('machine-label') as HTMLInputElement).value || 'Local run', config, scenes };
    download.disabled = false;
    $("fixed-result").textContent = JSON.stringify(compareReports([paired]), null, 2);
  } catch (error) { $("fixed-result").textContent = String(error); }
  finally { button.disabled = false; runButton.disabled = false; viewSelect.disabled = false; showPreview(); }
});
$("fixed-download").addEventListener("click", () => { if (paired) saveJson(paired, 'fixed-camera-report.json'); });
$("fixed-import").addEventListener("change", async event => {
  try {
    const files = Array.from((event.target as HTMLInputElement).files ?? []);
    const next = await Promise.all(files.map(async file => JSON.parse(await file.text()) as PairedReport));
    compareReports(next); imported = next; displayPairs();
  } catch (error) { $("fixed-result").textContent = String(error); }
});


import { runOffline } from './offline-experiment.js';
let offlineVideo: Blob | null = null;
let offlineReport: unknown = null;
const offlineVideoButton = $('offline-video') as HTMLButtonElement;
const offlineReportButton = $('offline-report') as HTMLButtonElement;
offlineVideoButton.addEventListener('click', () => {
  if (!offlineVideo) return;
  const url = URL.createObjectURL(offlineVideo), link = document.createElement('a');
  link.href = url; link.download = 'offline-experiment.ivf'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
});
offlineReportButton.addEventListener('click', () => {
  if (offlineReport) saveJson(offlineReport, 'offline-experiment.json');
});
$('offline-run').addEventListener('click', async () => {
  const button = $('offline-run') as HTMLButtonElement;
  button.disabled = true; runButton.disabled = true;
  offlineVideoButton.disabled = true; offlineReportButton.disabled = true;
  offlineVideo = null; offlineReport = null;
  const result = $('offline-result');
  try {
    result.textContent = 'Running short experiment…';
    if (activeRenderer) { activeRenderer.dispose(); activeRenderer.forceContextLoss(); activeRenderer = null; }
    const {scene, camera, renderer} = makeScene(PROFILES.A, true);
    activeRenderer = renderer;
    const gl = renderer.getContext();
    const draw = (i: number) => { placeCamera(camera, i, false); updateSceneDetail(camera.position); renderer.render(reconstructedScene, camera); };
    draw(0); gl.finish();
    const {video, report} = await runOffline(gl, draw, {renderer:rendererName(gl), userAgent:navigator.userAgent, platform:navigator.platform});
    result.textContent = JSON.stringify(report, null, 2);
    offlineVideo = video; offlineReport = report;
    offlineVideoButton.disabled = false; offlineReportButton.disabled = false;
  } catch (e) { result.textContent = String(e); }
  finally { button.disabled = false; runButton.disabled = false; showPreview(); }
});
