import data from '../data/haixinsha.json' with { type: 'json' };

export const haixinshaData = data;
export const haixinshaFeatures = data.features;
export const haixinshaBounds = data.bounds;
export const haixinshaOrigin = data.origin;

/** @param {{minutes: number | null, notes: string}} [manual] */
export function haixinshaReport(manual = { minutes: null, notes: '' }) {
  const counts = data.counts;
  const category = (count, unit, status = 'available') => ({ count, unit, status, source: 'OpenStreetMap', license: 'ODbL 1.0' });
  return {
    area: 'Haixinsha, connecting bridges, Canton Tower and nearby blocks',
    bounds: data.bounds,
    selectionBounds: data.bounds,
    geometryBounds: data.geometryBounds,
    selectionSemantics: 'Ways and relations are selected by intersection with selectionBounds; complete source geometries are retained. Previews are framed to selectionBounds, so exported geometry can extend beyond the visible frame.',
    coordinateSystem: 'WGS84 longitude/latitude; local scene metres use the shared origin and 111320 m/degree equirectangular projection',
    origin: data.origin,
    snapshot: data.snapshot,
    license: 'ODbL 1.0; © OpenStreetMap contributors',
    categories: {
      roads: category(counts.roads, 'OSM highway ways'),
      buildings: category(counts.buildings, 'OSM building ways or multipolygon relations'),
      water: category(counts.water, 'OSM water/waterway ways or multipolygon relations'),
      green: category(counts.green, 'OSM park/green ways or multipolygon relations'),
      bridges: category(counts.bridges, 'bridge-tagged highway ways'),
      shoreline: category(counts.shoreline, 'natural=coastline ways', counts.shoreline > 0 ? 'available' : 'missing'),
      islet: { ...category(data.features.filter(f => f.properties.tags.place === 'islet').length, 'OSM place=islet features'), evidence: 'Mapped islet/park geometry; not an independently surveyed shoreline.' }
    },
    supplementalSources: [
      { name: 'Tianditu Guangzhou', url: 'https://guangdong.tianditu.gov.cn/guangzhou/', status: 'surveyed-not-used', license: 'Not verified for offline geometry redistribution; API/service use requires developer authorization.', reason: 'No authorized downloadable local geometry was obtained.' },
      { name: 'Guangzhou Public Data Open Platform', url: 'https://data.gz.gov.cn/', status: 'surveyed-not-used', license: 'Dataset-specific reuse terms apply; no applicable Haixinsha geometry dataset and terms were verified.', reason: 'No confirmed local shoreline/building dataset was available to add.' }
    ],
    gaps: [
      { item: 'Mapped shoreline / continuous land-water boundary', status: counts.shoreline > 0 ? 'available' : 'missing', evidence: counts.shoreline > 0 ? 'natural=coastline ways are present; their positional accuracy has not been independently verified.' : 'No natural=coastline ways returned. Haixinsha has a mapped park/islet polygon; Pearl River is mapped as a waterway centerline, not a water-surface boundary.' },
      { item: 'Water surface polygons for the Pearl River', status: 'incomplete', evidence: 'Continuous Pearl River water surface geometry is missing. Only tagged natural=water polygons and waterway lines are exported; no unverified fill is generated.' },
      { item: 'Bridge deck elevation, road width and building height accuracy', status: 'unverified', evidence: 'OSM tags and local metre projection do not provide survey-grade accuracy.' },
      { item: 'Supplemental public imagery/vector sources', status: 'not-used', evidence: 'No supplementary source with verified reuse terms was added. Manual geometry and time remain unmeasured.' }
    ],
    manualWork: { minutes: manual.minutes, notes: manual.notes, geometryAdded: false },
    previews: { map: 'Uses haixinsha.json features in WGS84 bounds.', scene3d: 'Uses haixinsha.json features and the same shared local-metre origin.' }
  };
}
