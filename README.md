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

- Node.js 20+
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

Run report behavior tests with `node --test tests/gpx.test.mjs` (Node 24).
Run the browser preview with `npm run dev` and build with `npm run build`.
