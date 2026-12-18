import * as THREE from 'three';
import { streetReport } from './street-report.js';
import { reconstructedScene as scene, buildings, roads, updateSceneDetail } from './reconstructed-scene';
import { saveJson } from './downloads';
import { detailThresholdsM, comparisonReport } from './scene-policy.js';

const presets = {
  ground: { position: [150, 3, 240], target: [0, 100, 0], label: 'Ground' },
  aerial: { position: [850, 900, 850], target: [0, 80, 0], label: 'Aerial' }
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
const reviews: Record<string, {status: string; notes: string; manualMinutes: number | null}> = {ground: {status: 'pending', notes: '', manualMinutes: null}, aerial: {status: 'pending', notes: '', manualMinutes: null}};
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
      'No independent survey, race matching, facade textures or measured visual acceptance.'],
    scene: {buildings: buildings.length, roads}, reviews
  };
  status.textContent = preset.label + ' · tower ' + towerDetail + ' · buildings ' + counts.near + ' near / ' + counts.mid + ' mid / ' + counts.far + ' far';
  if (renderer) {
    const width = host.clientWidth || 800;
    renderer.setSize(width, Math.round(width * 9 / 16));
    renderer.render(scene, camera);
  }
}
try {
  renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.replaceChildren(renderer.domElement);
} catch {
  host.textContent = 'WebGL unavailable. Camera and report controls remain available.';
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

