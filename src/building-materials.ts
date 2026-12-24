import * as THREE from 'three';

// Shared daylight facade textures keep the street scene inexpensive to render.
function randomFor(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const palettes = [
  { wall: '#a59d90', trim: '#c1b8a7', glass: [73, 101, 115], bay: 3.2, floor: 3.2, inset: 0.19 },
  { wall: '#667e88', trim: '#9aabb0', glass: [69, 108, 126], bay: 2.1, floor: 3.8, inset: 0.055 },
  { wall: '#a88f7c', trim: '#c2aa94', glass: [76, 99, 108], bay: 3.5, floor: 3.1, inset: 0.23 },
  { wall: '#8f9996', trim: '#aeb7ad', glass: [72, 100, 108], bay: 2.8, floor: 3.4, inset: 0.15 }
];

export function facadeFloorHeight(style: number) { return palettes[style].floor; }

export function facadeStyleIndex(id: string, buildingType = '') {
  let hash = 0;
  for (const character of id) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
  if (/office|commercial|retail/.test(buildingType)) return 1;
  if (/apartments|residential/.test(buildingType)) return hash % 2 === 0 ? 0 : 2;
  return hash % palettes.length;
}

function facadeTexture(style: number) {
  const p = palettes[style], random = randomFor(481 + style * 97);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = p.wall; ctx.fillRect(0, 0, 512, 512);
  const cell = 64;
  for (let floor = 0; floor < 8; floor++) for (let bay = 0; bay < 8; bay++) {
    const x = bay * cell, y = floor * cell;
    ctx.fillStyle = p.trim; ctx.fillRect(x, y, cell, style === 1 ? 3 : 5);
    const left = Math.round(cell * p.inset), top = style === 1 ? 5 : 12;
    const w = cell - left * 2, h = style === 1 ? 55 : 37;
    ctx.fillStyle = '#465158'; ctx.fillRect(x + left - 2, y + top - 2, w + 4, h + 4);
    const variation = Math.round((random() - 0.5) * 23);
    const rgb = p.glass.map(v => Math.max(0, Math.min(255, v + variation)));
    const glass = ctx.createLinearGradient(0, y + top, 0, y + top + h);
    glass.addColorStop(0, `rgb(${rgb[0]+25},${rgb[1]+25},${rgb[2]+23})`);
    glass.addColorStop(0.52, `rgb(${rgb.join(',')})`);
    glass.addColorStop(1, `rgb(${rgb[0]-13},${rgb[1]-13},${rgb[2]-12})`);
    ctx.fillStyle = glass; ctx.fillRect(x + left, y + top, w, h);
    // Occasional blinds break up the repetition without suggesting night lighting.
    if (random() < 0.22) {
      ctx.fillStyle = 'rgba(185,178,157,.45)';
      ctx.fillRect(x + left + 1, y + top + 1, w - 2, h * (0.18 + random() * 0.4));
    }
    if (random() < 0.08) {
      ctx.fillStyle = 'rgba(174,155,121,.38)';
      ctx.fillRect(x + left + 2, y + top + 2, w - 4, h - 4);
    }
    ctx.fillStyle = style === 1 ? '#748990' : '#777e7c';
    ctx.fillRect(x + left + Math.floor(w / 2), y + top, 2, h);
    if (style !== 1) {
      ctx.fillStyle = p.trim; ctx.fillRect(x + left - 3, y + top + h + 2, w + 6, 3);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.repeat.set(1 / (p.bay * 8), 1 / (p.floor * 8));
  return texture;
}

export function makeBuildingMaterials() {
  return palettes.map((_, i) => ({
    roof: new THREE.MeshStandardMaterial({color: [0x777971, 0x66757a, 0x857b6f, 0x727c76][i], roughness: .92}),
    facade: new THREE.MeshStandardMaterial({map: facadeTexture(i), roughness: i === 1 ? .38 : .65, metalness: i === 1 ? .28 : .12})
  }));
}

// UV distances are measured along each wall in metres, including diagonal walls.
export const metreWallUV: THREE.UVGenerator = {
  generateTopUV: (_geometry, vertices, a, b, c) => [a, b, c].map(i => new THREE.Vector2(vertices[i * 3], vertices[i * 3 + 1])),
  generateSideWallUV: (_geometry, vertices, a, b, c, d) => {
    const ax = vertices[a * 3], ay = vertices[a * 3 + 1];
    const bx = vertices[b * 3], by = vertices[b * 3 + 1];
    const length = Math.hypot(bx - ax, by - ay);
    // ExtrudeGeometry supplies the lower and upper vertices of each edge.
    const along = (i: number) => length ? ((vertices[i * 3] - ax) * (bx - ax) + (vertices[i * 3 + 1] - ay) * (by - ay)) / length : 0;
    const vertical = (i: number) => vertices[i * 3 + 2];
    return [a, b, c, d].map(i => new THREE.Vector2(along(i), vertical(i)));
  }
};
