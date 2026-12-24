#!/usr/bin/env python3
"""Export a compact, attributed GeoJSON subset from the checked in Overpass XML."""
import json
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BOUNDS = [113.315, 23.102, 113.338, 23.122]
source = ROOT / "data/haixinsha-overpass.osm"
tree = ET.parse(source).getroot()
ACQUIRED = tree.find("meta").get("osm_base") if tree.find("meta") is not None else "unknown"
nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in tree.findall("node")}
ways_by_id = {way.get("id"): way for way in tree.findall("way")}
features = []
counts = {"roads": 0, "buildings": 0, "water": 0, "green": 0, "bridges": 0, "shoreline": 0}
green_landuse = {"grass", "forest", "meadow", "village_green", "recreation_ground", "orchard"}

def tags_of(element):
    return {tag.get("k"): tag.get("v") for tag in element.findall("tag")}

def categories_of(tags):
    categories = []
    if "highway" in tags: categories.append("road")
    if "building" in tags: categories.append("building")
    if "waterway" in tags or tags.get("natural") in {"water", "coastline"}: categories.append("water")
    if tags.get("leisure") == "park" or tags.get("landuse") in green_landuse or tags.get("natural") in {"wood", "grassland"}: categories.append("green")
    return categories

def joined_rings(members, role):
    chains = [[nodes[nd.get("ref")] for nd in ways_by_id.get(member.get("ref"), ET.Element("way")).findall("nd") if nd.get("ref") in nodes]
              for member in members if member.get("role") == role and member.get("type") == "way"]
    chains = [chain for chain in chains if len(chain) >= 2]
    rings = []
    while chains:
        ring = chains.pop(0)
        changed = True
        while changed and ring[0] != ring[-1]:
            changed = False
            for index, chain in enumerate(chains):
                if ring[-1] == chain[0]: ring.extend(chain[1:])
                elif ring[-1] == chain[-1]: ring.extend(reversed(chain[:-1]))
                elif ring[0] == chain[-1]: ring = chain[:-1] + ring
                elif ring[0] == chain[0]: ring = list(reversed(chain[1:])) + ring
                else: continue
                chains.pop(index); changed = True; break
        if len(ring) > 3 and ring[0] == ring[-1]: rings.append(ring)
    return rings

relation_members_by_category = {name: set() for name in ("building", "water", "green")}
relation_features = []
for relation in tree.findall("relation"):
    tags = tags_of(relation)
    if tags.get("type") != "multipolygon": continue
    categories = [c for c in categories_of(tags) if c in relation_members_by_category]
    if not categories: continue
    outer, inner = joined_rings(relation.findall("member"), "outer"), joined_rings(relation.findall("member"), "inner")
    if not outer: continue
    for member in relation.findall("member"):
        if member.get("type") == "way":
            for category in categories: relation_members_by_category[category].add(member.get("ref"))
    polygons = [[ring] for ring in outer]
    for hole in inner:
        containing = next((polygon for polygon in polygons if min(x for x, y in polygon[0]) <= min(x for x, y in hole) and max(x for x, y in polygon[0]) >= max(x for x, y in hole) and min(y for x, y in polygon[0]) <= min(y for x, y in hole) and max(y for x, y in polygon[0]) >= max(y for x, y in hole)), None)
        if containing: containing.append(hole)
    for part, polygon in enumerate(polygons, 1):
        relation_features.append({"type": "Feature", "id": f"relation/{relation.get('id')}#{part}",
            "geometry": {"type": "Polygon", "coordinates": polygon},
            "properties": {"category": categories[0], "categories": categories, "tags": tags, "bridge": False,
            "relation": relation.get("id"), "source": "OpenStreetMap", "license": "ODbL 1.0"}})
    for category in categories: counts["buildings" if category == "building" else category] += 1
    if tags.get("natural") == "coastline": counts["shoreline"] += 1

for way in tree.findall("way"):
    tags = tags_of(way)
    coords = [nodes[nd.get("ref")] for nd in way.findall("nd") if nd.get("ref") in nodes]
    if len(coords) < 2:
        continue
    categories = [category for category in categories_of(tags)
                  if way.get("id") not in relation_members_by_category.get(category, set())]
    if tags.get("natural") == "coastline" and way.get("id") not in relation_members_by_category["water"]:
        counts["shoreline"] += 1
    if "road" in categories: counts["roads"] += 1
    if "building" in categories: counts["buildings"] += 1
    if "water" in categories: counts["water"] += 1
    if "green" in categories: counts["green"] += 1
    if "road" in categories and tags.get("bridge") and tags.get("bridge") not in ("no", "false"):
        counts["bridges"] += 1
    if not categories:
        continue
    closed = len(coords) > 3 and coords[0] == coords[-1]
    geometry = {"type": "Polygon", "coordinates": [coords]} if closed else {"type": "LineString", "coordinates": coords}
    features.append({"type": "Feature", "id": f"way/{way.get('id')}", "geometry": geometry,
        "properties": {"category": categories[0], "categories": categories, "tags": tags,
        "bridge": bool(tags.get("bridge") and tags.get("bridge") not in ("no", "false")),
        "source": "OpenStreetMap", "license": "ODbL 1.0"}})
features.extend(relation_features)

data = {"type": "FeatureCollection", "bounds": BOUNDS, "origin": [113.3265, 23.112],
    "snapshot": {"acquiredAt": ACQUIRED, "query": "way/relation intersecting bbox(23.102,113.315,23.122,113.338), then recursive member nodes", "source": "https://overpass-api.de/api/interpreter", "raw": "data/haixinsha-overpass.osm", "license": "ODbL 1.0", "attribution": "© OpenStreetMap contributors"},
    "counts": counts, "features": features}
geometry_bounds = [float("inf"), float("inf"), float("-inf"), float("-inf")]
def visit_coordinates(value):
    if isinstance(value, (list, tuple)) and len(value) >= 2 and all(isinstance(v, (int, float)) for v in value[:2]):
        geometry_bounds[0] = min(geometry_bounds[0], value[0])
        geometry_bounds[1] = min(geometry_bounds[1], value[1])
        geometry_bounds[2] = max(geometry_bounds[2], value[0])
        geometry_bounds[3] = max(geometry_bounds[3], value[1])
    elif isinstance(value, (list, tuple)):
        for child in value: visit_coordinates(child)
for feature in features: visit_coordinates(feature["geometry"]["coordinates"])
data["geometryBounds"] = geometry_bounds
(ROOT / "data/haixinsha.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(json.dumps({"counts": counts, "features": len(features)}, ensure_ascii=False))
