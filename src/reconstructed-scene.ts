import * as THREE from 'three';
import { makeReconstructedTower } from './reconstructed-tower';
import { haixinshaFeatures } from './haixinsha-data.js';
import { projectCoordinate, detailAtDistance } from './scene-policy.js';
import { haixinshaSceneFeaturePlan } from './haixinsha-scene-plan.js';
import { facadeFloorHeight, facadeStyleIndex, makeBuildingMaterials, metreWallUV } from './building-materials';

export const reconstructedScene = new THREE.Scene();
const scene = reconstructedScene;
scene.background = new THREE.Color(0xabc7d6);
scene.fog = new THREE.Fog(0xabc7d6, 4200, 8500);
scene.add(new THREE.HemisphereLight(0xd7eaff, 0x59605a, 2.1));
const sun = new THREE.DirectionalLight(0xffe2b5, 2.5);
sun.position.set(500, 900, 350); scene.add(sun);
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
const towerCoordinate = projectCoordinate(113.3245, 23.1065);
detailedTower.position.set(towerCoordinate[0], 0, towerCoordinate[1]);
simplifiedTower.position.copy(detailedTower.position);
scene.add(detailedTower, simplifiedTower);
export const buildings: { mesh: THREE.Mesh; edges: THREE.LineSegments; center: THREE.Vector3; ledges?: THREE.InstancedMesh }[] = [];
const buildingMaterials = makeBuildingMaterials();
const edgeMaterial = new THREE.LineBasicMaterial({color: 0x66777c, transparent: true, opacity: .25});
const roadMaterial = new THREE.MeshStandardMaterial({color: 0x454d52, roughness: .96});
const pavementMaterial = new THREE.MeshStandardMaterial({color: 0xa6a499, roughness: .92});
const ledgeGeometry = new THREE.BoxGeometry(1, 1, 1);
const ledgeMaterial = new THREE.MeshStandardMaterial({color: 0xa59c8b, roughness: .85});
const markingMaterial = new THREE.LineBasicMaterial({color: 0xc4b994, transparent: true, opacity: .8});
const waterMaterial = new THREE.MeshStandardMaterial({color: 0x287391, roughness: .48, metalness: .08, side: THREE.DoubleSide, transparent: true, opacity: .88});
const greenMaterial = new THREE.MeshStandardMaterial({color: 0x46764e, roughness: .95, side: THREE.DoubleSide});
const isletMaterial = new THREE.MeshStandardMaterial({color: 0x7e8848, roughness: .95, side: THREE.DoubleSide});
const isletOutlineMaterial = new THREE.LineBasicMaterial({color: 0xf3d36b});
const waterwayMaterial = new THREE.LineBasicMaterial({color: 0x66c4df});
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
for (const feature of haixinshaFeatures) {
  const sceneFeaturePlan = haixinshaSceneFeaturePlan(feature);
  const polygonRings: number[][][] = feature.geometry.type === 'Polygon' ? feature.geometry.coordinates : [];
  const rawCoords: number[][] = polygonRings.length ? polygonRings[0] : feature.geometry.coordinates;
  const coords = rawCoords.map((c: number[]) => projectCoordinate(c[0], c[1]));
  const tags = feature.properties.tags;
  if ((feature.properties.category === 'green' || feature.properties.category === 'water') && feature.geometry.type === 'Polygon' && coords.length >= 4) {
    const shape = new THREE.Shape(sceneFeaturePlan.rings[0].map(([x,z]: number[]) => new THREE.Vector2(x, -z)));
    for (const hole of sceneFeaturePlan.rings.slice(1)) shape.holes.push(new THREE.Path(hole.map(([x,z]: number[]) => new THREE.Vector2(x, -z))));
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const islet = tags.place === 'islet';
    const mesh = new THREE.Mesh(geo, feature.properties.category === 'water' ? waterMaterial : islet ? isletMaterial : greenMaterial);
    if (islet) {
      mesh.name = `OSM place=islet ${tags.name || feature.id} · mapped park geometry, not surveyed shoreline`;
      const outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(sceneFeaturePlan.rings[0].map(([x,z]: number[]) => new THREE.Vector3(x, .25, z))), isletOutlineMaterial);
      outline.name = `OSM place=islet outline ${feature.id}`;
      scene.add(outline);
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 1024; labelCanvas.height = 128;
      const labelContext = labelCanvas.getContext('2d')!;
      labelContext.font = 'bold 54px sans-serif'; labelContext.textAlign = 'center'; labelContext.textBaseline = 'middle';
      labelContext.fillStyle = '#fff0b0'; labelContext.strokeStyle = '#263e50'; labelContext.lineWidth = 8;
      labelContext.strokeText('海心沙亚运公园 · OSM place=islet', 512, 64);
      labelContext.fillText('海心沙亚运公园 · OSM place=islet', 512, 64);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(labelCanvas), depthTest: false}));
      const labelPosition = projectCoordinate(113.3203, 23.1141);
      label.position.set(labelPosition[0], 25, labelPosition[1]); label.scale.set(300, 38, 1);
      label.name = 'OSM place=islet label · mapped park geometry, not surveyed shoreline';
      scene.add(label);
    }
    scene.add(mesh);
  } else if (feature.properties.category === 'water' && feature.geometry.type === 'LineString' && coords.length >= 2) {
    const lineGeo = new THREE.BufferGeometry().setFromPoints(coords.map(([x,z]: number[]) => new THREE.Vector3(x, .15, z)));
    scene.add(new THREE.Line(lineGeo, waterwayMaterial));
  } else if (feature.properties.category === 'building' && coords.length >= 4) {
    const shape = new THREE.Shape(coords.map(([x,z]: number[]) => new THREE.Vector2(x, -z)));
    for (const hole of polygonRings.slice(1)) shape.holes.push(new THREE.Path(hole.map(([lon,lat]) => {
      const [x,z] = projectCoordinate(lon, lat); return new THREE.Vector2(x, -z);
    })));
    const rawHeight = tags.height;
    const levels = Number(tags['building:levels']);
    const height = Number(rawHeight) > 0 ? Number(rawHeight) : levels > 0 ? levels * 3 : 9;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, UVGenerator: metreWallUV });
    geo.rotateX(-Math.PI / 2);
    const styleIndex = facadeStyleIndex(feature.id, tags.building);
    const style = buildingMaterials[styleIndex];
    const mesh = new THREE.Mesh(geo, [style.roof, style.facade]);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 35), edgeMaterial);
    geo.computeBoundingSphere();
    const center = geo.boundingSphere!.center.clone();
    let ledges: THREE.InstancedMesh | undefined;
    if (tags.building === 'apartments' || tags.building === 'residential') {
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
  } else if (feature.properties.category === 'road') {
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
      const w = tags.highway === 'footway' ? 1.2 : 3;
      ribbon(pavement, ax, az, bx, bz, w + 1.4, .04);
      ribbon(vertices, ax, az, bx, bz, w, .10);
      if (tags.highway !== 'footway') {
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
