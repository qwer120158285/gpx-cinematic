import data from '../data/canton-streets.json' with { type: 'json' };
export const streetFeatures = data.features;
export const streetBounds = data.bounds;
export function streetReport() {
  const buildings = streetFeatures.filter(f => f.kind === 'building');
  const positive = v => typeof v === 'string' && /^\d+(\.\d+)?$/.test(v) && Number(v) > 0;
  const heightFromTags = buildings.filter(f => positive(f.tags.height)).length;
  const levelsFromTags = buildings.filter(f => !positive(f.tags.height) && positive(f.tags['building:levels'])).length;
  return {
    roads: streetFeatures.filter(f => f.kind === 'road').length,
    buildings: buildings.length, heightFromTags, levelsFromTags,
    estimatedHeight: buildings.length - heightFromTags,
    defaultHeight: buildings.length - heightFromTags - levelsFromTags,
    attribution: '© OpenStreetMap contributors · https://www.openstreetmap.org/copyright',
    coverageBasis: 'Count of included building ways with a positive numeric height in metres / all included building ways. Levels and fixed defaults are estimates. Road completeness requires independent ground truth.',
    source: 'https://api.openstreetmap.org/api/0.6/map?bbox=113.323,23.105,113.328,23.110',
    license: 'ODbL 1.0',
    defaults: { metresPerLevel: 3, buildingHeightM: 9, roadWidthM: 6 },
    manualCorrections: [
      { item: 'Verify building heights and footprints against independent survey', effort: 'Unmeasured' },
      { item: 'Verify road widths, access and alignment against imagery or survey', effort: 'Unmeasured' }
    ]
  };
}
export function buildingHeight(f) {
  const positive = v => typeof v === 'string' && /^\d+(\.\d+)?$/.test(v) && Number(v) > 0;
  if (positive(f.tags.height)) return Number(f.tags.height);
  if (positive(f.tags['building:levels'])) return Number(f.tags['building:levels']) * 3;
  return 9;
}
