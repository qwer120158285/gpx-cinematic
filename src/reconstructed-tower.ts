import * as THREE from "three";
import { towerEvidence } from "./tower-evidence.js";

export function makeReconstructedTower(highQuality: boolean): THREE.Group {
  const group = new THREE.Group();
  const d = towerEvidence.dimensions;
  const steel = new THREE.MeshStandardMaterial({ color: 0xb0bfc4, metalness: 0.7, roughness: 0.3 });
  const coreMaterial = new THREE.MeshStandardMaterial({ color: 0x435862, roughness: 0.7 });
  const up = new THREE.Vector3(0, 1, 0);
  type Member = { a: THREE.Vector3; b: THREE.Vector3; radius: number };
  const members: Member[] = [];
  const add = (a: THREE.Vector3, b: THREE.Vector3, radius: number) => members.push({ a, b, radius });
  const point = (y: number, index: number) => {
    const t = y / d.mainHeightM;
    const waist = d.waistHeightM / d.mainHeightM;
    const lower = t <= waist;
    const u = lower ? t / waist : (t - waist) / (1 - waist);
    const smooth = u * u * (3 - 2 * u);
    const start = lower ? d.baseAxesM : d.waistAxesM;
    const end = lower ? d.waistAxesM : d.topAxesM;
    const x = (start[0] + (end[0] - start[0]) * smooth) / 2;
    const z = (start[1] + (end[1] - start[1]) * smooth) / 2;
    const angle = 2 * Math.PI * index / d.outerColumns;
    const twist = t * Math.PI * 0.55;
    const px = x * Math.cos(angle), pz = z * Math.sin(angle);
    return new THREE.Vector3(px * Math.cos(twist) - pz * Math.sin(twist), y, px * Math.sin(twist) + pz * Math.cos(twist));
  };
  const rings = 46;
  for (let j = 0; j <= rings; j++) {
    const y = d.mainHeightM * j / rings;
    for (let i = 0; i < d.outerColumns; i++) {
      const p = point(y, i);
      add(p, point(y, (i + 1) % d.outerColumns), 0.34);
      if (j < rings) {
        const nextY = d.mainHeightM * (j + 1) / rings;
        add(p, point(nextY, i), 0.85);
        add(p, point(nextY, (i + 1) % d.outerColumns), 0.28);
      }
    }
  }
  const lattice = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1, 1, 1, highQuality ? 8 : 5), steel, members.length
  );
  const transform = new THREE.Object3D();
  members.forEach(({ a, b, radius }, i) => {
    const direction = b.clone().sub(a);
    transform.position.copy(a).add(b).multiplyScalar(0.5);
    transform.quaternion.setFromUnitVectors(up, direction.clone().normalize());
    transform.scale.set(radius, direction.length(), radius);
    transform.updateMatrix();
    lattice.setMatrixAt(i, transform.matrix);
  });
  lattice.castShadow = true;
  group.add(lattice);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, d.mainHeightM, 32), coreMaterial);
  core.scale.set(7, 1, 8.5);
  core.position.y = d.mainHeightM / 2;
  group.add(core);
  for (const y of [390, 418, 444, 453]) {
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 2.5, 32), coreMaterial);
    deck.scale.set(19, 1, 25);
    deck.rotation.y = y / d.mainHeightM * Math.PI * 0.55;
    deck.position.y = y;
    group.add(deck);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 4.5, d.mastHeightM, 12), steel);
  mast.position.y = d.mainHeightM + d.mastHeightM / 2;
  group.add(mast);
  return group;
}
