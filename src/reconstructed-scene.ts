import * as THREE from 'three';
import { makeReconstructedTower } from './reconstructed-tower';
import { streetFeatures, buildingHeight } from './street-report.js';
import { projectCoordinate, detailAtDistance } from './scene-policy.js';
import { facadeFloorHeight, facadeStyleIndex, makeBuildingMaterials, metreWallUV } from './building-materials';

export const reconstructedScene = new THREE.Scene();
const scene = reconstructedScene;
scene.background = new THREE.Color(0xabc7d6);
scene.fog = new THREE.Fog(0xabc7d6, 1600, 3400);
scene.add(new THREE.HemisphereLight(0xd7eaff, 0x59605a, 2.1));
const sun = new THREE.DirectionalLight(0xffe2b5, 2.5);
sun.position.set(500, 900, 350); scene.add(sun);
const groundCanvas = document.createElement('canvas');
groundCanvas.width = groundCanvas.height = 128;
const groundContext = groundCanvas.getContext('2d')!;
groundContext.fillStyle = '#929389'; groundContext.fillRect(0, 0, 128, 128);
groundContext.strokeStyle = '#85877e'; groundContext.lineWidth = 1;
for (let i = 0; i <= 128; i += 16) {
  groundContext.beginPath(); groundContext.moveTo(i, 0); groundContext.lineTo(i, 128); groundContext.stroke();
  groundContext.beginPath(); groundContext.moveTo(0, i); groundContext.lineTo(128, i); groundContext.stroke();
}
const groundTexture = new THREE.CanvasTexture(groundCanvas);
groundTexture.colorSpace = THREE.SRGBColorSpace;
groundTexture.wrapS = groundTexture.wrapT = THREE.RepeatWrapping;
groundTexture.repeat.set(1000, 1000); groundTexture.anisotropy = 4;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshStandardMaterial({map: groundTexture, roughness: .95}));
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
export const buildings: { mesh: THREE.Mesh; edges: THREE.LineSegments; center: THREE.Vector3; ledges?: THREE.InstancedMesh }[] = [];
const buildingMaterials = makeBuildingMaterials();
const edgeMaterial = new THREE.LineBasicMaterial({color: 0x66777c, transparent: true, opacity: .25});
const roadMaterial = new THREE.MeshStandardMaterial({color: 0x454d52, roughness: .96});
const pavementMaterial = new THREE.MeshStandardMaterial({color: 0xa6a499, roughness: .92});
const ledgeGeometry = new THREE.BoxGeometry(1, 1, 1);
const ledgeMaterial = new THREE.MeshStandardMaterial({color: 0xa59c8b, roughness: .85});
const markingMaterial = new THREE.LineBasicMaterial({color: 0xc4b994, transparent: true, opacity: .8});
const roofDetails: THREE.Matrix4[] = [];
function insidePolygon(x: number, z: number, points: number[][]) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, zi] = points[i], [xj, zj] = points[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export let roads = 0;
for (const feature of streetFeatures) {
  const coords = feature.coords.map((c: number[]) => projectCoordinate(c[0], c[1]));
  if (feature.kind === 'building' && coords.length >= 4) {
    const shape = new THREE.Shape(coords.map(([x,z]: number[]) => new THREE.Vector2(x, -z)));
    const height = buildingHeight(feature);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, UVGenerator: metreWallUV });
    geo.rotateX(-Math.PI / 2);
    const styleIndex = facadeStyleIndex(feature.id, feature.tags.building);
    const style = buildingMaterials[styleIndex];
    const mesh = new THREE.Mesh(geo, [style.roof, style.facade]);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 35), edgeMaterial);
    geo.computeBoundingSphere();
    const center = geo.boundingSphere!.center.clone();
    let ledges: THREE.InstancedMesh | undefined;
    if (feature.tags.building === 'apartments' || feature.tags.building === 'residential') {
      const ring = coords.slice(0, -1), matrices: THREE.Matrix4[] = [];
      let area = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length]; area += a[0] * b[1] - b[0] * a[1];
      }
      const floorHeight = facadeFloorHeight(styleIndex);
      for (let i = 0; i < ring.length; i++) {
        const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
        const length = Math.hypot(bx - ax, bz - az);
        if (length < 6) continue;
        const sign = area > 0 ? 1 : -1;
        const nx = sign * (bz - az) / length, nz = -sign * (bx - ax) / length;
        for (let y = floorHeight; y < height - .5; y += floorHeight) {
          const transform = new THREE.Object3D();
          transform.position.set((ax + bx) / 2 + nx * .22, y, (az + bz) / 2 + nz * .22);
          transform.rotation.y = -Math.atan2(bz - az, bx - ax);
          transform.scale.set(length - .3, .16, .7); transform.updateMatrix(); matrices.push(transform.matrix.clone());
        }
      }
      if (matrices.length) {
        ledges = new THREE.InstancedMesh(ledgeGeometry, ledgeMaterial, matrices.length);
        matrices.forEach((matrix, index) => ledges!.setMatrixAt(index, matrix));
        ledges.visible = false; scene.add(ledges);
      }
    }
    scene.add(mesh, edges); buildings.push({mesh, edges, center, ledges});
    // Small illustrative rooftop service blocks, only where their corners fit.
    const ring = coords.slice(0, -1);
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    if (ring.length >= 3 && [-1, 1].every(dx => [-1, 1].every(dz => insidePolygon(cx + dx * 1.8, cz + dz * 1.3, ring)))) {
      const transform = new THREE.Matrix4().makeScale(3.6, 1.6, 2.6);
      transform.setPosition(cx, height + .8, cz); roofDetails.push(transform);
    }
  } else if (feature.kind === 'road') {
    const vertices: number[] = [], pavement: number[] = [], markings: number[] = [];
    function ribbon(target: number[], ax: number, az: number, bx: number, bz: number, w: number, y: number) {
      const len = Math.hypot(bx - ax, bz - az);
      if (!len) return;
      const dx = -(bz - az) / len * w, dz = (bx - ax) / len * w;
      target.push(ax+dx,y,az+dz, bx+dx,y,bz+dz, ax-dx,y,az-dz,
        ax-dx,y,az-dz, bx+dx,y,bz+dz, bx-dx,y,bz-dz);
    }
    for (let i = 1; i < coords.length; i++) {
      const [ax,az] = coords[i-1], [bx,bz] = coords[i];
      const len = Math.hypot(bx-ax, bz-az);
      if (!len) continue;
      const w = feature.tags.highway === 'footway' ? 1.2 : 3;
      ribbon(pavement, ax, az, bx, bz, w + 1.4, .04);
      ribbon(vertices, ax, az, bx, bz, w, .10);
      if (feature.tags.highway !== 'footway') {
        for (let d = 0; d + 2 < len; d += 8) {
          const t = d / len, u = (d + 2) / len;
          markings.push(ax+(bx-ax)*t,.16,az+(bz-az)*t, ax+(bx-ax)*u,.16,az+(bz-az)*u);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    scene.add(new THREE.Mesh(geo, roadMaterial)); roads++;
    const pavementGeo = new THREE.BufferGeometry();
    pavementGeo.setAttribute('position', new THREE.Float32BufferAttribute(pavement, 3)); pavementGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(pavementGeo, pavementMaterial));
    if (markings.length) {
      const lines = new THREE.BufferGeometry(); lines.setAttribute('position', new THREE.Float32BufferAttribute(markings, 3));
      scene.add(new THREE.LineSegments(lines, markingMaterial));
    }
  }
}
if (roofDetails.length) {
  const equipment = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({color: 0x858880, roughness: .9}), roofDetails.length);
  roofDetails.forEach((matrix, i) => equipment.setMatrixAt(i, matrix));
  scene.add(equipment);
}
export function updateSceneDetail(position: THREE.Vector3) {
  const counts = {near: 0, mid: 0, far: 0};
  for (const building of buildings) {
    const detail = detailAtDistance(position.distanceTo(building.center)) as keyof typeof counts;
    counts[detail]++;
    building.edges.visible = detail === 'near';
    if (building.ledges) building.ledges.visible = detail === 'near';
    building.mesh.visible = true;
  }
  const towerDetail = detailAtDistance(position.length());
  detailedTower.visible = towerDetail !== 'far';
  simplifiedTower.visible = towerDetail === 'far';
  return {counts, towerDetail};
}
