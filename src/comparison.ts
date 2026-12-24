import * as THREE from 'three';
import { streetReport } from './street-report.js';
import { reconstructedScene as scene, buildings, roads, updateSceneDetail } from './reconstructed-scene';
import { saveJson } from './downloads';
import { detailThresholdsM, comparisonReport } from './scene-policy.js';
import { detailNames } from './ui-zh';

const presets = {
  ground: { position: [150, 3, 240], target: [0, 100, 0], label: '地面' },
  street: { position: [70, 2.2, 70], target: [40, 12, 20], label: '街道近景' },
  aerial: { position: [850, 900, 850], target: [0, 80, 0], label: '鸟瞰' }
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
    ...comparisonReport(view.value, counts, towerDetail, {streets: streetReport(), tower: 'See tower evidence and photo review above'}, null), camera: preset, units: 'metres', origin: [113.3245, 23.1065],
    detail: {tower: towerDetail, buildings: counts, thresholdsM: detailThresholdsM,
      strategy: 'Near buildings show edges; mid and far buildings retain footprints and estimated heights. Far tower uses a simplified silhouette.'},
    evidence: {streets: streetReport(), tower: 'See tower evidence and photo review above'},
    limitations: ['Tower origin is approximate. OSM ways may extend beyond sample bounds.',
      'Road widths, ground elevation and building heights without height tags are estimates. Bridges are displayed at ground level.',
      'Facade textures and rooftop equipment are illustrative, not surveyed. No independent survey, race matching or measured visual acceptance.'],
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
