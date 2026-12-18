"""Refresh sample terrain evidence from Open-Meteo. Review terms before use."""
import json
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from datetime import datetime, timezone

root = Path(__file__).resolve().parent.parent
tree = ET.parse(root / "data/guangzhou-reti-sports.gpx")
points = [(p.attrib["lat"], p.attrib["lon"]) for p in tree.findall(".//{*}trkpt")]
values = []
for i in range(0, len(points), 50):
    batch = points[i:i+50]
    query = urllib.parse.urlencode({"latitude": ",".join(p[0] for p in batch), "longitude": ",".join(p[1] for p in batch)})
    with urllib.request.urlopen("https://api.open-meteo.com/v1/elevation?" + query, timeout=30) as response:
        values.extend(json.load(response)["elevation"])
assert len(values) == len(points)
data = {"source": "Open-Meteo Elevation API / Copernicus DEM GLO-90", "sourceUrl": "https://open-meteo.com/en/docs/elevation-api", "verticalDatum": "EGM2008 (Copernicus source; API processing not independently verified)", "retrievedUtc": datetime.now(timezone.utc).isoformat(), "samples": [{"lat": float(lat), "lon": float(lon), "elevationM": v} for (lat,lon),v in zip(points, values)]}
(root / "data/guangzhou-terrain.json").write_text(json.dumps(data, indent=2), encoding="utf-8")
