import sample from '../data/guangzhou-reti-sports.gpx?raw';
import { analyzeGpx } from './gpx';
import { streetFeatures, streetBounds, streetReport, buildingHeight } from './street-report.js';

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
  for (const f of streetFeatures.filter(f => f.kind === 'road')) {
    content += `<polyline points="${points(f.coords)}" fill="none" stroke="#e9b56b" stroke-width="${oblique ? 3 : 5}" stroke-linejoin="round"><title>OSM way ${f.id} · width estimated</title></polyline>`;
  }
  const buildings = streetFeatures.filter(f => f.kind === 'building').sort((a,b) =>
    a.coords[0][0] + a.coords[0][1] - b.coords[0][0] - b.coords[0][1]);
  for (const f of buildings) {
    const h = oblique ? buildingHeight(f) : 0;
    const color = ('height' in f.tags && f.tags.height) ? '#67cbb4' : '#7697b0';
    if (oblique) for (let i = 1; i < f.coords.length; i++) {
      const a = f.coords[i-1], b = f.coords[i];
      content += `<polygon points="${points([a,b])} ${points([b,a], h)}" fill="#465f74" stroke="#34495a" stroke-width=".5"/>`;
    }
    content += `<polygon points="${points(f.coords, h)}" fill="${color}" stroke="#263e50" stroke-width="1"><title>OSM way ${f.id} · displayed height ${buildingHeight(f)} m</title></polygon>`;
  }
  if (courseToggle.checked) {
    for (let i = 0; i < coursePoints.length; i++) {
      const p = coursePoints[i], [x,y] = point([p.lon,p.lat]);
      const prev = coursePoints[i-1];
      if (prev && prev.index + 1 === p.index && prev.trackSegment === p.trackSegment) {
        content += `<polyline points="${points([[prev.lon,prev.lat],[p.lon,p.lat]])}" stroke="#ff70cb" stroke-dasharray="4 3" stroke-width="3" fill="none"/>`;
      }
      content += `<circle cx="${x}" cy="${y}" r="4" fill="#ff70cb"><title>GPX point ${p.index + 1}</title></circle>`;
    }
  }
  svg.innerHTML = content;
}
mode.addEventListener('change', draw);
courseToggle.addEventListener('change', draw);
const report = streetReport();
document.getElementById('street-summary')!.textContent = `${report.roads} road ways · ${report.buildings} building ways · ${report.heightFromTags} tagged heights · ${report.levelsFromTags} level-based estimates · ${report.defaultHeight} fixed estimates. Height coverage ${(100 * report.heightFromTags / report.buildings).toFixed(1)}%.`;
document.getElementById('street-download')!.addEventListener('click', () => {
  const data = { ...report, bounds: streetBounds, courseOverlay: { source: 'guangzhou-reti-sports.gpx', pointNumbers: coursePoints.map(p => p.index + 1), basis: 'Points inside sample bounds; straight links, road matching unverified' }, manualReview: { notes: notes.value, minutes: effort.value === '' ? null : Number(effort.value) } };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}));
  const link = document.createElement('a'); link.href = url; link.download = 'canton-street-report.json'; link.click(); URL.revokeObjectURL(url);
});
draw();

