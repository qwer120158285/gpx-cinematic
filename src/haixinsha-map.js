/** @param {any[]} features @param {number[]} selectionBounds @param {{oblique?: boolean, coursePoints?: any[]}} [options] */
export function renderHaixinshaMap(features, selectionBounds, { oblique = false, coursePoints = [] } = {}) {
  const [west, south, east, north] = selectionBounds;
  const point = ([lon, lat]) => {
    const meanLatitude = (south + north) / 2 * Math.PI / 180;
    const widthM = (east - west) * 111320 * Math.cos(meanLatitude);
    const heightM = (north - south) * 111320;
    const scale = Math.min(760 / widthM, 440 / heightM);
    const x = 400 + ((lon - west) * 111320 * Math.cos(meanLatitude) - widthM / 2) * scale;
    const y = 240 + (heightM / 2 - (lat - south) * 111320) * scale;
    return oblique ? `${400 + ((x - 400) - (y - 240)) * .55},${240 + ((x - 400) + (y - 240)) * .28}` : `${x},${y}`;
  };
  const polygonPoints = ring => ring.map(point).join(' ');
  let content = '<rect width="800" height="480" fill="#172936"/>';
  for (const feature of features) {
    const { category, tags } = feature.properties;
    const islet = tags.place === 'islet' && feature.geometry.type === 'Polygon';
    if (feature.geometry.type === 'Polygon' && (category === 'water' || category === 'green')) {
      const rings = feature.geometry.coordinates;
      const path = rings.map(ring => `M ${polygonPoints(ring).replaceAll(',', ' ')} Z`).join(' ');
      const fill = islet ? '#7e8848' : category === 'water' ? '#287391' : '#46764e';
      const stroke = islet ? '#f3d36b' : category === 'water' ? '#65b7ce' : '#77a66c';
      content += `<path data-feature-id="${feature.id}" d="${path}" fill="${fill}" fill-opacity=".72" fill-rule="evenodd" stroke="${stroke}" stroke-width="${islet ? 4 : 2}"><title>${islet ? `OSM place=islet · ${tags.name || feature.id} · 地图标注的岛屿/公园范围，非独立测绘岸线` : `OSM ${category === 'water' ? '水域' : '绿地/公园'} ${feature.id}`}</title></path>`;
      if (islet) {
        const labelPoint = point([113.3203, 23.1141]);
        const [x, y] = labelPoint.split(',');
        content += `<text x="${x}" y="${y}" fill="#fff0b0" font-size="12" text-anchor="middle">海心沙亚运公园 · 地图标注岛屿</text>`;
      }
    } else if (category === 'water' && feature.geometry.type === 'LineString') {
      content += `<polyline points="${polygonPoints(feature.geometry.coordinates)}" fill="none" stroke="#65b7ce" stroke-width="${oblique ? 4 : 6}"><title>OSM 水道线 ${feature.id} · 非水面边界</title></polyline>`;
    } else if (category === 'road') {
      content += `<polyline points="${polygonPoints(feature.geometry.coordinates)}" fill="none" stroke="${feature.properties.bridge ? '#f58e52' : '#e9b56b'}" stroke-width="${oblique ? 2 : 3}" stroke-linejoin="round"><title>OSM 道路 ${feature.id}${feature.properties.bridge ? ' · 桥' : ''}</title></polyline>`;
    } else if (category === 'building' && feature.geometry.type === 'Polygon') {
      content += `<polygon points="${polygonPoints(feature.geometry.coordinates[0])}" fill="#7697b0" stroke="#263e50" stroke-width=".5"><title>OSM 建筑 ${feature.id}</title></polygon>`;
    }
  }
  for (let i = 0; i < coursePoints.length; i++) {
    const current = coursePoints[i], [x, y] = point([current.lon, current.lat]);
    const previous = coursePoints[i - 1];
    if (previous && previous.index + 1 === current.index && previous.trackSegment === current.trackSegment) {
      content += `<polyline points="${point([previous.lon, previous.lat])} ${x},${y}" stroke="#ff70cb" stroke-dasharray="4 3" stroke-width="3" fill="none"/>`;
    }
    content += `<circle cx="${x}" cy="${y}" r="4" fill="#ff70cb"><title>GPX 点位 ${current.index + 1}</title></circle>`;
  }
  return content;
}
