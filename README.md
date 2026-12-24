# GPX Cinematic

A route-to-cinematic-video project. The first milestone is a reproducible local rendering benchmark using a procedural Guangzhou Tower scene.

## Current milestone

**M0 — Guangzhou Tower rendering benchmark**

- A procedural, visually representative Guangzhou Tower model (not an official BIM or survey-accurate model).
- Three.js + Vite + TypeScript.
- 720p and 1080p benchmark profiles, plus a higher-quality shadow profile.
- A 10-second / 30-fps camera sequence (300 frames).
- Per-frame timing, percentile statistics, WebGL renderer details, and a downloadable JSON report.

This milestone measures the browser/WebGL rendering path. It does not yet measure FFmpeg encoding or claim real-time 30-fps performance.

## Requirements

- Node.js 24+
- npm
- A modern browser with WebGL support

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, choose a benchmark profile, and click **Run benchmark**. Keep the tab in the foreground and avoid other GPU-heavy work during a run.

## Specification and research

- [M0 Spec: Guangzhou Tower benchmark, renderer research & offline video pipeline (Issue #2)](https://github.com/qwer120158285/gpx-cinematic/issues/2)

This issue is the single source of truth for the current milestone: benchmark specification, architecture research questions, acceptance criteria, and decision gates.

## Project principles

- Measure the target machine; do not infer performance from theoretical GPU specifications.
- Keep scene parameters and benchmark profiles explicit and reproducible.
- Separate project code licensing from third-party geographic/model/data licensing.

## GPX course preview

The browser includes the supplied RetiSports Guangzhou sample in
`data/guangzhou-reti-sports.gpx`. Its metadata credits
[RetiSports](https://retisports.com). Redistribution rights were not specified
in the file; confirm permission before publishing or shipping the sample.
Import another GPX locally using the file picker. The file stays in the browser.

The sample contains 156 track points, approximately 42.31 km of summed
great-circle distances, median spacing 177 m and maximum spacing 2.76 km.
Connections over 500 m are highlighted as sparse. The preview joins points
with straight lines solely for inspection. Road alignment and bridge heights
require independent verification.

Elevations are taken directly from GPX. The sample description says the
profile was cleaned and scaled. No smoothing, terrain correction or official
ascent calculation is performed. The chart uses cumulative great-circle
distance, excluding gaps between separate track segments.

Choose the largest gap, the opening 5 km, or inclusive point indices to
reproduce an experiment range. The map thickens the selected connections.
Download the course report for coordinates, spacing, elevations, selection
indices, selection basis and limitations. Point numbers in the UI start at
one; report indices start at zero. The largest-gap preset includes up to two
neighboring points on either side for context.

Run report behavior tests with `npm test` (Node 24).
Run the browser preview with `npm run dev` and build with `npm run build`.

## Guangzhou Tower reconstruction

The default scene uses a 600 m total height, 454 m main structure, 146 m mast, 24 outer columns and a waist at 280 m. The preview selector offers two ground views, an aerial view and the original M0 model. Reference photos are loaded from Wikimedia Commons and require network access. Their viewpoints are independent of the camera presets.

The preview review form exports observations and source information as JSON. Reviews remain pending until a person records findings. Benchmark JSON includes the evidence and reviews recorded in the current session.

### Dimensions and limitations

| Dimension | Value | Source |
| --- | --- | --- |
| Total, main, mast | 600, 454, 146 m | [Guangzhou University](https://english.gzhu.edu.cn/info/1029/1721.htm) |
| Base axes | 50 × 80 m | [Structural monitoring study](https://journals.sagepub.com/doi/10.1177/1475921718794953) |
| Waist axes | 20.65 × 27.5 m | [Structural monitoring study](https://journals.sagepub.com/doi/10.1177/1475921718794953) |
| Waist height, crown axes | 280 m, 41 × 55 m | [PolyU study](https://ira.lib.polyu.edu.hk/bitstream/10397/91321/1/1-s2.0-S0888327021005276-main.pdf) |
| Outer columns, core axes | 24, 14 × 17 m | [PolyU study](https://ira.lib.polyu.edu.hk/bitstream/10397/91321/1/1-s2.0-S0888327021005276-main.pdf) |

Published dimensions are factual references from copyrighted publications. No figures are reproduced. Axis conventions and rounding differ between publications. Intermediate profiles, rotation, member thickness, braces, deck locations, mast taper and materials are visual estimates. The model uses segmented columns and simplified decks and core. It is not a structural or survey model. Manual comparison should check the waist silhouette, relative crown width and lattice density.

### Reference photographs

- [Brücke-Osteuropa, Canton Tower.JPG](https://commons.wikimedia.org/wiki/File:Canton_Tower.JPG), CC0.
- [ChinaTravelSavvy, Canton Tower.jpg](https://commons.wikimedia.org/wiki/File:Canton_Tower.jpg), CC BY-SA 3.0.
- [Tim Wu, aerial photograph](https://commons.wikimedia.org/wiki/File:Canton_Tower_20220626_%28cropped_2%29.jpg), CC BY-SA 4.0.

Images are displayed from their source without modification. Licenses and attribution are available on each file page.

### OSM street reconstruction experiment

The street preview uses the retained `data/canton-osm.osm` snapshot of the area south of Canton Tower. The sample is geographically representative and has not been verified against the race alignment. The plan and oblique views show mapped highway centerlines and building footprints. Road widths are illustrative. Building heights use numeric `height` values in metres, then `building:levels` × 3 m, then 9 m. Levels and fixed heights are estimates. Numeric height tags are mapped values and have not been independently surveyed.

To reproduce the snapshot request:

```powershell
Invoke-WebRequest 'https://api.openstreetmap.org/api/0.6/map?bbox=113.323,23.105,113.328,23.110' -OutFile data/canton-osm.osm
python scripts/export-streets.py
```

The live API changes over time. Use the committed XML for the original experiment. The exporter includes highway and building ways with at least one vertex inside the bounds, retaining their full geometry. Relations and features crossing the bounds without an interior vertex are excluded. Counts are ways, not unique buildings or road lengths. Height coverage is the number of included building ways with a positive numeric height divided by all included building ways. The sample contains 22 road ways and 22 building ways, with 0 tagged heights, 17 level-based estimates and 5 fixed estimates. Road completeness remains unknown without independent ground truth.

© OpenStreetMap contributors. Data is available under the [ODbL](https://www.openstreetmap.org/copyright). The XML and derived JSON retain source data. Review ODbL obligations before redistributing a derived database.

Manual work remains unmeasured. Check road alignment, access, widths and building footprints and heights against independent references. The preview allows reviewers to record corrections and elapsed minutes in the downloaded JSON.

### Ground and aerial scene comparison

The scene comparison uses a shared local metre coordinate system centred on the
approximate tower location (113.3245° E, 23.1065° N). Select Ground, Street detail or Aerial
in the Scene comparison section. Ground crops the tower to show the street-level
context. Aerial shows the broader arrangement. The OSM sample is not matched to
the race route.

Distance is measured from the camera to each building centre. Within 100 m,
building edges are shown. From 100 to 700 m, footprint volumes remain visible.
Beyond 700 m, volumes retain their footprint and the tower uses a simplified
silhouette. The detailed tower uses the existing reconstructed lattice.

Daylight facade textures use shared procedural patterns at metre scale. Building
types influence the selection of concrete, stone and glazed finishes. Roof
equipment, paving and road markings are illustrative. They do not represent
surveyed facade materials or verified building equipment. The Street detail
camera provides a closer view of these materials.

Record acceptance, notes and review minutes for each camera and download the
comparison JSON. Reviews begin pending and effort is unknown until entered.
Verify tower position, building heights, road widths, bridge elevations and
ground elevation against independent sources. Bridges are currently drawn at
ground level. OSM data is © OpenStreetMap contributors, ODbL 1.0.

### Fixed camera performance comparison

Use **M0 and reconstructed scene** in the preview. Enter a distinct machine
label, run both scenes and download the paired JSON. Repeat at least twice on
each machine with the same label for that machine. Import all reports together
to compare runs by machine. Mismatched protocol or configuration is rejected.
Missing machines remain unmeasured.

Reports made before the facade update lack the `facades-v1` scene revision and
cannot be compared directly with new reports. Repeat the benchmark after this
update to measure the added materials and geometry.

### Haixinsha local OSM coverage experiment

The Haixinsha map and 3D camera preview both load `data/haixinsha.json`. Ways
and relations are selected when they intersect the selection bounds
113.315–113.338°E, 23.102–23.122°N; the exporter keeps each complete source
geometry instead of clipping it. The selected geometries' actual combined
extent is 113.2190378–113.6106166°E, 22.7414957–23.2315822°N. Previews are
framed to the selection bounds, so some source geometry extends outside the
visible frame. Both previews project coordinates with the same local origin (113.3265°E, 23.112°N). The tower uses
its existing approximate position in that same projection. The OSM feature
counts are 4,882 highway ways, 303 building ways or multipolygon relations, 36
water/waterway ways or relations, 87 park/green ways or relations, and 512
bridge-tagged highway ways. Bridge counts overlap road counts.

`data/haixinsha-overpass.osm` is the raw Overpass XML snapshot. Its metadata
records the database state timestamp; the response note identifies OSM and
ODbL. It was acquired from the Overpass API with this query:

```text
[out:xml][timeout:60];(way(23.102,113.315,23.122,113.338);relation(23.102,113.315,23.122,113.338););(._;>;);out body;
```

Run `python scripts/export-haixinsha.py` to regenerate the compact GeoJSON.
The exporter keeps mapped tags and IDs, assembles multipolygon outer/inner
rings, and retains OSM source/licence on each feature. OSM content is ©
OpenStreetMap contributors, licensed under ODbL 1.0. Keep attribution with
redistributions and review ODbL obligations for derived databases.

The snapshot includes OSM `way/29167398`, tagged `place=islet`, named 海心沙亚运公园. The 2D and 3D previews distinguish and label its mapped islet/park outline; it is the mapped park geometry, not an independently surveyed shoreline. The snapshot also includes Pearl River
waterway lines, tagged water polygons, green areas, roads, bridge roads and
buildings. It contains no `natural=coastline` ways (shoreline count 0). A waterway centerline is not
a water-surface boundary, so the previews do not fill a fabricated Pearl River
surface or invent a shoreline. Untagged building heights are shown with an
explicit illustrative fallback and bridge deck elevation is unmeasured. The
downloaded report lists those gaps and leaves manual geometry and effort
unmeasured.

Supplementary sources surveyed but not used: [Tianditu Guangzhou](https://guangdong.tianditu.gov.cn/guangzhou/)
offers vector, imagery and water-system services, but its page requires
developer authorization and no offline redistribution terms were verified;
[Guangzhou Public Data Open Platform](https://data.gz.gov.cn/) applies
dataset-specific terms, and no applicable Haixinsha geometry dataset and terms
were confirmed. No other source geometry or manual tracing is included.

The protocol uses 1280 × 720, pixel ratio 1, 30 warm-up frames and 300 timed
frames per scene. Both use the same orbit camera and Three.js renderer settings.
M0 uses the original tower and grid. The reconstruction uses the shared
landmark and OSM street scene with its distance detail policy. Their lighting,
ground and content differ, so timings describe whole scenes. Each measurement
includes camera placement, scene detail updates where applicable, rendering and
WebGL finish. Browser scheduling between frames is excluded. This synchronized
measurement is not interactive FPS. Encoding, readback and disk I/O are
unmeasured.

Record browser, power mode and background load alongside each run. Reports
include frame timings, mean, nearest-rank P95, renderer, WebGL version, browser
user agent and Three.js revision. Software and recognizable hardware renderer
names are classified from the reported string. Unrecognized or masked names
remain unknown. No second-machine result is assumed.
