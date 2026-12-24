import { projectCoordinate } from './scene-policy.js';

/** @param {any} feature */
export function haixinshaSceneFeaturePlan(feature) {
  const rings = feature.geometry.type === 'Polygon'
    ? feature.geometry.coordinates.map(ring => ring.map(([lon, lat]) => projectCoordinate(lon, lat)))
    : [];
  return {
    id: feature.id,
    kind: feature.geometry.type === 'Polygon' ? 'polygon' : 'line',
    category: feature.properties.category,
    rings,
    outline: feature.properties.tags.place === 'islet' ? 'place=islet' : null
  };
}
