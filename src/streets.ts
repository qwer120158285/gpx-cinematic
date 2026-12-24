import { saveJson } from './downloads';
import sample from '../data/guangzhou-reti-sports.gpx?raw';
import { analyzeGpx } from './gpx';
import { haixinshaFeatures, haixinshaBounds, haixinshaReport } from './haixinsha-data.js';
import { renderHaixinshaMap } from './haixinsha-map.js';

const svg = document.getElementById('street-map')!;
const mode = document.getElementById('street-view') as HTMLSelectElement;
const notes = document.getElementById('street-notes') as HTMLTextAreaElement;
const effort = document.getElementById('street-effort') as HTMLInputElement;
const [west, south, east, north] = haixinshaBounds;
const width = (east - west) * 111320 * Math.cos((north + south) / 2 * Math.PI / 180);
const depth = (north - south) * 111320;
const courseToggle = document.getElementById('street-course') as HTMLInputElement;
const coursePoints = analyzeGpx(sample).points.map((p, index) => ({...p, index}))
  .filter(p => p.lon >= west && p.lon <= east && p.lat >= south && p.lat <= north);
function draw() {
  svg.innerHTML = renderHaixinshaMap(haixinshaFeatures, haixinshaBounds, { oblique: mode.value === 'oblique', coursePoints: courseToggle.checked ? coursePoints : [] });
}
mode.addEventListener('change', draw);
courseToggle.addEventListener('change', draw);
const report = haixinshaReport();
document.getElementById('street-summary')!.textContent = `道路 ${report.categories.roads.count} · 建筑 ${report.categories.buildings.count} · 水域/水道 ${report.categories.water.count} · 公园/绿地 ${report.categories.green.count} · 桥 ${report.categories.bridges.count}。海岸线几何缺失；水道线不是水面边界。`;
document.getElementById('street-download')!.addEventListener('click', () => {
  const data = haixinshaReport({ notes: notes.value, minutes: effort.value === '' ? null : Number(effort.value) });
  saveJson(data, 'haixinsha-street-report.json');
});
draw();
