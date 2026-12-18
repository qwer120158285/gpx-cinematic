export type TrackPoint = { lat: number; lon: number; elevationM: number | null; trackSegment: number; distanceM: number };
export type TrackSegment = { from: number; to: number; distanceM: number; sparse: boolean };
export type GpxReport = {
  source: { creator: string; description: string; elevationNote: string };
  points: TrackPoint[];
  segments: TrackSegment[];
  totalDistanceM: number;
  spacing: { medianM: number; maxM: number; sparseThresholdM: number };
};

const threshold = 500;
function distance(a: {lat: number; lon: number}, b: {lat: number; lon: number}): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
function tagText(xml: string, tag: string): string {
  return new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>').exec(xml)?.[1].trim() ?? '';
}
export function analyzeGpx(xml: string): GpxReport {
  const creator = /<gpx\b[^>]*\bcreator=["']([^"']*)["']/.exec(xml)?.[1] ?? '';
  const points: TrackPoint[] = [], segments: TrackSegment[] = [];
  let totalDistanceM = 0;
  const trackSegments = [...xml.matchAll(/<trkseg\b[^>]*>([\s\S]*?)<\/trkseg>/g)];
  for (const [trackSegment, match] of trackSegments.entries()) {
    for (const point of match[1].matchAll(/<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/g)) {
      const attr = (name: string) => new RegExp('\\b' + name + '=["\\\']([^"\\\']+)["\\\']').exec(point[1])?.[1];
      const lat = Number(attr('lat')), lon = Number(attr('lon'));
      if (!attr('lat') || !attr('lon') || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('Invalid GPX coordinates');
      const rawElevation = tagText(point[2] ?? '', 'ele');
      const elevationM = rawElevation !== '' && Number.isFinite(Number(rawElevation)) ? Number(rawElevation) : null;
      const current = { lat, lon, elevationM, trackSegment, distanceM: totalDistanceM };
      const previous = points.at(-1);
      if (previous && previous.trackSegment === trackSegment) {
        const distanceM = distance(previous, current);
        segments.push({ from: points.length - 1, to: points.length, distanceM, sparse: distanceM > threshold });
        totalDistanceM += distanceM;
        current.distanceM = totalDistanceM;
      }
      points.push(current);
    }
  }
  if (points.length < 2 || !segments.length) throw new Error('GPX must contain at least two connected track points');
  const sorted = segments.map(s => s.distanceM).sort((a,b) => a-b);
  const mid = Math.floor(sorted.length / 2);
  const medianM = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return {
    source: { creator, description: tagText(xml, 'desc'), elevationNote: 'GPX elevations are supplied values. RetiSports describes the sample as cleaned and scaled; no terrain correction or smoothing is applied here.' },
    points, segments, totalDistanceM, spacing: { medianM, maxM: sorted.at(-1)!, sparseThresholdM: threshold }
  };
}

export function selectRange(report: GpxReport, startIndex: number, endIndex: number) {
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) || startIndex < 0 || endIndex >= report.points.length || startIndex >= endIndex) throw new Error('Choose two ordered track points');
  const segments = report.segments.filter(s => s.from >= startIndex && s.to <= endIndex);
  const elevations = report.points.slice(startIndex, endIndex + 1).flatMap(p => p.elevationM === null ? [] : [p.elevationM]);
  const sparseCount = segments.filter(s => s.sparse).length;
  return {
    startIndex, endIndex, pointCount: endIndex - startIndex + 1,
    distanceM: segments.reduce((sum, s) => sum + s.distanceM, 0),
    maxSpacingM: Math.max(0, ...segments.map(s => s.distanceM)), sparseCount,
    elevationRangeM: elevations.length ? [Math.min(...elevations), Math.max(...elevations)] : null,
    basis: `Selected inclusive point range; ${sparseCount} sparse segments exceed ${report.spacing.sparseThresholdM} m. Compare spacing and elevation before choosing a representative range.`
  };
}
