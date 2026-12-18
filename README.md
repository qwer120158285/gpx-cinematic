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
