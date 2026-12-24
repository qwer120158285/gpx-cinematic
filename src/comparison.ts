import * as THREE from 'three';
import { haixinshaReport, haixinshaOrigin } from './haixinsha-data.js';
import { reconstructedScene as scene, buildings, roads, updateSceneDetail } from './reconstructed-scene';
import { saveJson } from './downloads';
import { detailThresholdsM, comparisonReport } from './scene-policy.js';
import { detailNames } from './ui-zh';

const presets = {
  ground: { position: [150, 3, 240], target: [0, 100, 0], label: '地面' },
  street: { position: [70, 2.2, 70], target: [40, 12, 20], label: '街道近景' },
  aerial: { position: [0, 2600, 800], target: [0, 0, 0], label: '鸟瞰' }
};
type View = keyof typeof presets;
const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.5, 4500);
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const host = byId('comparison-viewport');
const view = byId<HTMLSelectElement>('comparison-view');
const notes = byId<HTMLTextAreaElement>('comparison-notes');
const status = byId('comparison-status');
let renderer: THREE.WebGLRenderer | undefined;
let report: object = {};
const reviews: Record<string, {status: string; notes: string; manualMinutes: number | null}> = Object.fromEntries(
  Object.keys(presets).map(key => [key, {status: 'pending', notes: '', manualMinutes: null}])
);
const acceptance = byId<HTMLSelectElement>('comparison-acceptance');
const minutes = byId<HTMLInputElement>('comparison-minutes');
function draw() {
  const preset = presets[view.value as View];
  camera.position.fromArray(preset.position); camera.lookAt(new THREE.Vector3().fromArray(preset.target));
  const {counts, towerDetail} = updateSceneDetail(camera.position);
  report = {
    ...comparisonReport(view.value, counts, towerDetail, {streets: haixinshaReport(), tower: 'See tower evidence and photo review above'}, null), camera: preset, units: 'metres', origin: haixinshaOrigin,
    detail: {tower: towerDetail, buildings: counts, thresholdsM: detailThresholdsM,
      strategy: 'Near buildings show edges; mid and far buildings retain footprints and estimated heights. Far tower uses a simplified silhouette.'},
    evidence: {streets: haixinshaReport(), tower: 'See tower evidence and photo review above'},
    limitations: ['Tower origin is approximate. OSM ways may extend beyond sample bounds.',
      'Coastline geometry and a continuous Pearl River water surface are missing; waterway centerlines are shown as lines only.',
      'Road widths, bridge deck elevation and building heights without height tags are estimates. Facade textures are illustrative, not surveyed.'],
    scene: {buildings: buildings.length, roads}, reviews
  };
  status.textContent = `${preset.label} · 广州塔${detailNames[towerDetail]} · 建筑近景 ${counts.near} / 中景 ${counts.mid} / 远景 ${counts.far}`;
  if (renderer) {
    const width = host.clientWidth || 800;
    renderer.setSize(width, Math.round(width * 9 / 16));
    renderer.render(scene, camera);
  }
}
try {
  renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
} catch {
  host.textContent = 'WebGL 不可用，仍可操作镜头和报告控件。';
}
let currentView = view.value;
function saveReview() {
  reviews[currentView] = {status: acceptance.value, notes: notes.value, manualMinutes: minutes.value === '' ? null : Number(minutes.value)};
}
view.addEventListener('change', () => {
  saveReview(); currentView = view.value;
  const review = reviews[currentView];
  acceptance.value = review.status; notes.value = review.notes;
  minutes.value = review.manualMinutes === null ? '' : String(review.manualMinutes);
  draw();
});
new ResizeObserver(draw).observe(host);
byId('comparison-download').addEventListener('click', () => {
  saveReview(); draw();
  saveJson(report, 'canton-scene-comparison.json');
});
draw();
