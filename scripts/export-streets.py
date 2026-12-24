"""Convert the retained OSM XML snapshot to browser features in the requested bounds."""
import json
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parent.parent
tree = ET.parse(root / "data/canton-osm.osm").getroot()
nodes = {n.attrib["id"]: [float(n.attrib["lon"]), float(n.attrib["lat"])] for n in tree.findall("node")}
bounds = [113.323, 23.105, 113.328, 23.110]
features = []
for way in tree.findall("way"):
    tags = {t.attrib["k"]: t.attrib["v"] for t in way.findall("tag")}
    kind = "building" if "building" in tags and tags["building"] != "no" else "road" if "highway" in tags else None
    if not kind:
        continue
    coords = [nodes[n.attrib["ref"]] for n in way.findall("nd") if n.attrib["ref"] in nodes]
    if len(coords) < 2 or not any(bounds[0] <= x <= bounds[2] and bounds[1] <= y <= bounds[3] for x,y in coords):
        continue
    features.append({"id": way.attrib["id"], "kind": kind, "tags": tags, "coords": coords})
features.sort(key=lambda f: int(f["id"]))
(root / "data/canton-streets.json").write_text(json.dumps({"bounds": bounds, "features": features}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
