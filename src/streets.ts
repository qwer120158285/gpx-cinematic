import { saveJson } from './downloads';
import sample from '../data/guangzhou-reti-sports.gpx?raw';
import { analyzeGpx } from './gpx';
import { haixinshaFeatures as streetFeatures, haixinshaBounds as streetBounds, haixinshaReport } from './haixinsha-data.js';

const svg = document.getElementById('street-map')!;
const mode = document.getElementById('street-view') as HTMLSelectElement;
const notes = document.getElementById('street-notes') as HTMLTextAreaElement;
const effort = document.getElementById('street-effort') as HTMLInputElement;
const [west, south, east, north] = streetBounds;
const width = (east - west) * 111320 * Math.cos((north + south) / 2 * Math.PI / 180);
const depth = (north - south) * 111320;
const courseToggle = document.getElementById('street-course') as HTMLInputElement;
const coursePoints = analyzeGpx(sample).points.map((p, index) => ({...p, index}))
  .filter(p => p.lon >= west && p.lon <= east && p.lat >= south && p.lat <= north);
function draw() {
  const oblique = mode.value === 'oblique';
  function point(coord: number[], h = 0) {
    const x = (coord[0] - west) / (east - west) * width - width / 2;
    const y = (north - coord[1]) / (north - south) * depth - depth / 2;
    return oblique
      ? [400 + (x - y) * 0.43, 240 + (x + y) * 0.23 - h * 0.65]
      : [400 + x * 0.68, 240 + y * 0.68];
  }
  const points = (coords: number[][], h = 0) => coords.map(c => point(c, h).join(',')).join(' ');
  let content = '<rect width="800" height="480" fill="#172936"/>';
  for (const f of streetFeatures.filter(f => f.properties.category === 'water' || f.properties.category === 'green')) {
    if (f.geometry.type === 'Polygon') {
      const polygon: number[][][] = f.geometry.coordinates;
      const isWater = f.properties.category === 'water';
      const path = polygon.map(ring => `M ${points(ring).replaceAll(',', ' ')} Z`).join(' ');
      content += `<path d="${path}" fill="${isWater ? '#287391' : '#46764e'}" fill-opacity=".72" fill-rule="evenodd" stroke="${isWater ? '#65b7ce' : '#77a66c'}" stroke-width="2"><title>OSM ${isWater ? '水域' : '绿地/公园'} ${f.id}</title></path>`;
    } else if (f.properties.category === 'water') {
      content += `<polyline points="${points(f.geometry.coordinates)}" fill="none" stroke="#65b7ce" stroke-width="${oblique ? 4 : 6}"><title>OSM 水道线 ${f.id} · 非水面边界</title></polyline>`;
    }
  }
  for (const f of streetFeatures.filter(f => f.properties.category === 'road')) {
    content += `<polyline points="${points(f.geometry.coordinates)}" fill="none" stroke="${f.properties.bridge ? '#f58e52' : '#e9b56b'}" stroke-width="${oblique ? 2 : 3}" stroke-linejoin="round"><title>OSM 道路 ${f.id}${f.properties.bridge ? ' · 桥' : ''} · 宽度为示意</title></polyline>`;
  }
  const buildings = streetFeatures.filter(f => f.properties.category === 'building' && f.geometry.type === 'Polygon').sort((a,b) =>
    a.geometry.coordinates[0][0][0] + a.geometry.coordinates[0][0][1] - b.geometry.coordinates[0][0][0] - b.geometry.coordinates[0][0][1]);
  for (const f of buildings) {
    const coords = f.geometry.coordinates[0];
    const rawHeight = f.properties.tags.height;
    const levels = f.properties.tags['building:levels'];
    const h = oblique ? Number(rawHeight || (Number(levels) > 0 ? Number(levels) * 3 : 9)) : 0;
    const color = rawHeight ? '#67cbb4' : '#7697b0';
    if (oblique) for (let i = 1; i < coords.length; i++) {
      const a = coords[i-1], b = coords[i];
      content += `<polygon points="${points([a,b])} ${points([b,a], h)}" fill="#465f74" stroke="#34495a" stroke-width=".5"/>`;
    }
    content += `<polygon points="${points(coords, h)}" fill="${color}" stroke="#263e50" stroke-width=".5"><title>OSM 建筑 ${f.id} · ${rawHeight ? `标注高度 ${rawHeight} 米` : `高度示意 ${h} 米`}</title></polygon>`;
  }
  if (courseToggle.checked) {
    for (let i = 0; i < coursePoints.length; i++) {
      const p = coursePoints[i], [x,y] = point([p.lon,p.lat]);
      const prev = coursePoints[i-1];
      if (prev && prev.index + 1 === p.index && prev.trackSegment === p.trackSegment) {
        content += `<polyline points="${points([[prev.lon,prev.lat],[p.lon,p.lat]])}" stroke="#ff70cb" stroke-dasharray="4 3" stroke-width="3" fill="none"/>`;
      }
      content += `<circle cx="${x}" cy="${y}" r="4" fill="#ff70cb"><title>GPX 点位 ${p.index + 1}</title></circle>`;
    }
  }
  svg.innerHTML = content;
}
mode.addEventListener('change', draw);
courseToggle.addEventListener('change', draw);
const report = haixinshaReport();
document.getElementById('street-summary')!.textContent = `道路 ${report.categories.roads.count} · 建筑 ${report.categories.buildings.count} · 水域/水道 ${report.categories.water.count} · 公园/绿地 ${report.categories.green.count} · 桥 ${report.categories.bridges.count}。海岸线几何缺失；水道线不是水面边界。`;
document.getElementById('street-download')!.addEventListener('click', () => {
  const data = haixinshaReport({ notes: notes.value, minutes: effort.value === '' ? null : Number(effort.value) });
  saveJson(data, 'canton-street-report.json');
});
draw();
