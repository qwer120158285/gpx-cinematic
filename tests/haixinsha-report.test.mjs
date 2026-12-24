import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { haixinshaReport, haixinshaData } from '../src/haixinsha-data.js';

test('download report describes observed local map data and explicit gaps', () => {
  const report = haixinshaReport();
  assert.deepEqual(report.bounds, [113.315, 23.102, 113.338, 23.122]);
  assert.ok(report.categories.roads.count > 0);
  assert.ok(report.categories.buildings.count > 0);
  assert.ok(report.categories.water.count > 0);
  assert.ok(report.categories.green.count > 0);
  assert.ok(report.categories.bridges.count > 0);
  assert.deepEqual(Object.fromEntries(Object.entries(report.categories).map(([key, value]) => [key, value.count])), {
    roads: 4882, buildings: 303, water: 36, green: 87, bridges: 512, shoreline: 0
  });
  assert.equal(report.categories.water.source, 'OpenStreetMap');
  assert.equal(report.categories.shoreline.count, 0);
  assert.equal(report.categories.shoreline.status, 'missing');
  assert.match(report.license, /ODbL/);
  assert.ok(report.gaps.length > 0);
  assert.equal(report.manualWork.minutes, null);
  assert.ok(report.supplementalSources.some(source => source.name === 'Tianditu Guangzhou' && source.status === 'surveyed-not-used'));
  assert.match(report.snapshot.acquiredAt, /^2026-12-24T/);
});

test('map and 3D preview inputs share the OSM snapshot and geographic origin', () => {
  const bounds = haixinshaData.bounds;
  assert.deepEqual(bounds, haixinshaReport().bounds);
  assert.deepEqual(haixinshaData.origin, haixinshaReport().origin);
  assert.ok(haixinshaData.features.some(f => f.properties.category === 'water'));
  assert.ok(haixinshaData.features.some(f => f.properties.category === 'road' && f.properties.bridge));
  assert.ok(haixinshaData.features.some(f => f.id === 'way/1024168459' && f.properties.tags.name === '海心桥'));
  assert.ok(haixinshaData.features.some(f => f.id.startsWith('relation/') && f.geometry.type === 'Polygon'));
  assert.ok(haixinshaData.features.every(f => f.geometry.type !== 'MultiPolygon'));
  assert.ok(haixinshaData.features.every(f => f.properties.source === 'OpenStreetMap'));
});

test('the checked in local snapshot has the declared coverage and includes OSM attribution', () => {
  const xml = readFileSync('data/haixinsha-overpass.osm', 'utf8');
  assert.match(xml, /from www\.openstreetmap\.org/);
  assert.match(xml, /ODbL/);
  assert.match(xml, /<way id="29167398">/);
});
