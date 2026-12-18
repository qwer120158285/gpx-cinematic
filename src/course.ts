/// <reference types="vite/client" />
import sample from '../data/guangzhou-reti-sports.gpx?raw';
import { analyzeGpx, selectRange } from './gpx';
import { renderElevation, sampleElevationReport } from './elevation-view';
import type { GpxReport } from './gpx';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const start = el<HTMLInputElement>('range-start');
const end = el<HTMLInputElement>('range-end');
const preset = el<HTMLSelectElement>('range-preset');
const download = el<HTMLButtonElement>('course-download');
let report: GpxReport = analyzeGpx(sample);
let filename = 'guangzhou-reti-sports.gpx';
let selection: ReturnType<typeof selectRange> | null = null;
const km = (m: number) => (m / 1000).toFixed(2) + ' km';
const meters = (m: number) => Math.round(m) + ' m';

function render(): void {
  renderElevation(report);
  const p = report.points;
  const metrics = el('course-metrics');
  metrics.replaceChildren();
  for (const [label, value] of [
    ['Track points', String(p.length)], ['Straight-line distance', km(report.totalDistanceM)],
    ['Median spacing', meters(report.spacing.medianM)], ['Maximum spacing', meters(report.spacing.maxM)]
  ]) {
    const card = document.createElement('article');
    const title = document.createElement('span'); title.textContent = label;
    const number = document.createElement('strong'); number.textContent = value;
    card.append(title, number); metrics.append(card);
  }
  const cos = Math.cos(p.reduce((sum, q) => sum + q.lat, 0) / p.length * Math.PI / 180);
  const xs = p.map(q => q.lon * cos), ys = p.map(q => q.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min(720 / (maxX - minX || 1), 300 / (maxY - minY || 1));
  const x = (i: number) => 400 + (xs[i] - (minX + maxX) / 2) * scale;
  const y = (i: number) => 180 - (ys[i] - (minY + maxY) / 2) * scale;
  document.getElementById('course-map')!.innerHTML = report.segments.map(s =>
    `<line data-from="${s.from}" x1="${x(s.from)}" y1="${y(s.from)}" x2="${x(s.to)}" y2="${y(s.to)}" stroke="${s.sparse ? '#efb65d' : '#65c9b2'}" stroke-width="${s.sparse ? 3 : 2}"/>`
  ).join('') + p.map((_, i) => `<circle cx="${x(i)}" cy="${y(i)}" r="2" fill="#cce8e4"/>`).join('');
  const chartX = (d: number) => 54 + d / (report.totalDistanceM || 1) * 720;
  const elevations = p.flatMap(q => q.elevationM === null ? [] : [q.elevationM]);
  const low = Math.min(...elevations), high = Math.max(...elevations);
  const chartY = (e: number) => 237 - (e - low) / (high - low || 1) * 82;
  let chart = '<text x="8" y="18" fill="#aab8c5" font-size="12">Spacing</text><text x="8" y="145" fill="#aab8c5" font-size="12">Elevation</text>';
  chart += `<text x="54" y="32" fill="#aab8c5" font-size="11">0–${meters(report.spacing.maxM)}</text>`;
  for (const s of report.segments) {
    const h = s.distanceM / (report.spacing.maxM || 1) * 72;
    chart += `<line x1="${chartX(p[s.to].distanceM)}" x2="${chartX(p[s.to].distanceM)}" y1="112" y2="${112-h}" stroke="${s.sparse ? '#efb65d' : '#65c9b2'}" stroke-width="2"/>`;
    const a = p[s.from].elevationM, b = p[s.to].elevationM;
    if (a !== null && b !== null) chart += `<line x1="${chartX(p[s.from].distanceM)}" y1="${chartY(a)}" x2="${chartX(p[s.to].distanceM)}" y2="${chartY(b)}" stroke="#65c9b2" stroke-width="2"/>`;
  }
  if (elevations.length) chart += `<text x="54" y="157" fill="#aab8c5" font-size="11">${low}–${high} m</text>`;
  chart += `<text x="54" y="255" fill="#aab8c5" font-size="11">0 km</text><text x="774" y="255" text-anchor="end" fill="#aab8c5" font-size="11">${km(report.totalDistanceM)}</text>`;
  document.getElementById('course-chart')!.innerHTML = chart;
  el('course-status').textContent = filename + ' · ' + report.segments.filter(s => s.sparse).length + ' sparse connections above 500 m';
  el('course-source').textContent = 'Source: ' + (report.source.creator || 'Unspecified') + '. ' + report.source.description + ' ' + report.source.elevationNote;
  start.max = end.max = String(p.length);
  applyPreset();
}

function applyPreset(): void {
  if (preset.value === 'gap') {
    const largest = report.segments.reduce((a,b) => a.distanceM > b.distanceM ? a : b);
    start.value = String(Math.max(0, largest.from - 2) + 1);
    end.value = String(Math.min(report.points.length - 1, largest.to + 2) + 1);
  } else if (preset.value === 'start') {
    start.value = '1';
    const index = report.points.findIndex(p => p.distanceM >= 5000);
    end.value = String(index < 0 ? report.points.length : index + 1);
  }
  updateSelection();
}
function updateSelection(): void {
  try {
    selection = selectRange(report, Number(start.value) - 1, Number(end.value) - 1);
    for (const line of document.querySelectorAll<SVGLineElement>('#course-map line[data-from]')) {
      const index = Number(line.dataset.from);
      line.classList.toggle('selected-segment', index >= selection.startIndex && index < selection.endIndex);
    }
    el('range-summary').textContent = `Points ${start.value}–${end.value} · ${km(selection.distanceM)} · ${selection.pointCount} points · maximum spacing ${meters(selection.maxSpacingM)}. ` + selection.basis;
    download.disabled = false;
  } catch (error) {
    selection = null; download.disabled = true;
    el('range-summary').textContent = error instanceof Error ? error.message : String(error);
  }
}
preset.addEventListener('change', applyPreset);
for (const input of [start, end]) input.addEventListener('input', () => { preset.value = 'custom'; updateSelection(); });
el<HTMLInputElement>('gpx-file').addEventListener('change', async event => {
  const file = (event.currentTarget as HTMLInputElement).files?.[0];
  if (!file) return;
  try {
    const next = analyzeGpx(await file.text());
    report = next; filename = file.name; preset.value = 'gap'; render();
  } catch (error) {
    el('course-status').textContent = 'Import failed: ' + (error instanceof Error ? error.message : String(error));
  }
});
el('reset-course').addEventListener('click', () => {
  report = analyzeGpx(sample); filename = 'guangzhou-reti-sports.gpx'; preset.value = 'gap';
  el<HTMLInputElement>('gpx-file').value = ''; render();
});
download.addEventListener('click', () => {
  if (!selection) return;
  const data = { sourceFile: filename, ...report, elevation: sampleElevationReport(report), selectionPreset: preset.value, selection,
    limitations: ['Straight connections do not establish road alignment.', 'Spacing above 500 m is flagged for inspection.', 'Elevation is uncorrected and cannot establish official ascent.'] };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'gpx-course-report.json'; link.click();
  URL.revokeObjectURL(url);
});
render();

