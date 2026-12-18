import * as THREE from 'three';
import { makeReconstructedTower } from './reconstructed-tower';
import { streetFeatures, buildingHeight, streetReport } from './street-report.js';
import { projectCoordinate, detailAtDistance, detailThresholdsM, comparisonReport } from './scene-policy.js';

const presets = {
  ground: { position: [150, 3, 240], target: [0, 100, 0], label: 'Ground' },
  aerial: { position: [850, 900, 850], target: [0, 80, 0], label: 'Aerial' }
};
type View = keyof typeof presets;
export const reconstructedScene = new THREE.Scene();
const scene = reconstructedScene;
scene.background = new THREE.Color(0xabc7d6);
scene.fog = new THREE.Fog(0xabc7d6, 1600, 3400);
const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.5, 4500);
scene.add(new THREE.HemisphereLight(0xd7eaff, 0x59605a, 2.1));
const sun = new THREE.DirectionalLight(0xffe2b5, 2.5);
sun.position.set(500, 900, 350); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshStandardMaterial({color: 0x78867a}));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
const detailedTower = makeReconstructedTower(true);
const simplifiedTower = new THREE.Group();
const steel = new THREE.MeshStandardMaterial({color: 0x9cabb2, metalness: .45, roughness: .45});
const points = [];
for (let i = 0; i <= 24; i++) {
  const t = i / 24;
  const radius = t < .62 ? 35 - 23 * Math.sin(t / .62 * Math.PI / 2) : 12 + 15 * (1 - Math.cos((t - .62) / .38 * Math.PI / 2));
  points.push(new THREE.Vector2(radius, t * 454));
}
simplifiedTower.add(new THREE.Mesh(new THREE.LatheGeometry(points, 16), steel));
const mast = new THREE.Mesh(new THREE.CylinderGeometry(.6, 4.5, 146, 6), steel);
mast.position.y = 527; simplifiedTower.add(mast);
scene.add(detailedTower, simplifiedTower);
const buildings: { mesh: THREE.Mesh; edges: THREE.LineSegments; center: THREE.Vector3 }[] = [];
const wall = new THREE.MeshStandardMaterial({color: 0x8fa4b0, roughness: .85});
const edgeMaterial = new THREE.LineBasicMaterial({color: 0x637d8d, transparent: true, opacity: .55});
const roadMaterial = new THREE.MeshStandardMaterial({color: 0x525b61});
let roads = 0;
for (const feature of streetFeatures) {
  const coords = feature.coords.map((c: number[]) => projectCoordinate(c[0], c[1]));
  if (feature.kind === 'building' && coords.length >= 4) {
    const shape = new THREE.Shape(coords.map(([x,z]: number[]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: buildingHeight(feature), bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, wall);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 35), edgeMaterial);
    geo.computeBoundingSphere();
    const center = geo.boundingSphere!.center.clone();
    scene.add(mesh, edges); buildings.push({mesh, edges, center});
  } else if (feature.kind === 'road') {
    const vertices: number[] = [];
    for (let i = 1; i < coords.length; i++) {
      const [ax,az] = coords[i-1], [bx,bz] = coords[i];
      const len = Math.hypot(bx-ax, bz-az);
      if (!len) continue;
      const w = feature.tags.highway === 'footway' ? 1.2 : 3;
      const dx = -(bz-az) / len * w, dz = (bx-ax) / len * w;
      vertices.push(ax+dx,.08,az+dz, bx+dx,.08,bz+dz, ax-dx,.08,az-dz,
        ax-dx,.08,az-dz, bx+dx,.08,bz+dz, bx-dx,.08,bz-dz);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    scene.add(new THREE.Mesh(geo, roadMaterial)); roads++;
  }
}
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
export function updateSceneDetail(position: THREE.Vector3) {
  const counts = {near: 0, mid: 0, far: 0};
  for (const building of buildings) {
    const detail = detailAtDistance(position.distanceTo(building.center)) as keyof typeof counts;
    counts[detail]++;
    building.edges.visible = detail === 'near';
    building.mesh.visible = true;
  }
  const towerDetail = detailAtDistance(position.length());
  detailedTower.visible = towerDetail !== 'far';
  simplifiedTower.visible = towerDetail === 'far';
  return {counts, towerDetail};
}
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
  const blob = new Blob([JSON.stringify(report, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'canton-scene-comparison.json'; link.click(); URL.revokeObjectURL(url);
});
draw();

