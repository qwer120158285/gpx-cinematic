# M0 Guangzhou Tower benchmark — evidence archive (T2 / #5)

This directory holds the raw, auditable evidence for ticket #5. All numbers below
are computed **only** from the JSON reports archived in `reports/`. No figures
from any other workload, earlier smoke check, or hardware specification are
mixed in.

## Facts — machine and environment

Captured on 2026-12-18 immediately around the measurement session:

| Item | Value | Source |
|---|---|---|
| Model | `MacBookPro11,5` | `sysctl -n hw.model` |
| CPU | `Intel(R) Core(TM) i7-4870HQ CPU @ 2.50GHz` | `sysctl -n machdep.cpu.brand_string` |
| Memory | `17179869184` bytes (16 GB) | `sysctl -n hw.memsize` |
| OS | macOS 12.7.6, build 21H1320 | `sw_vers` |
| Browser | Google Chrome 150.0.7871.125 | `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --version` |
| Power | `Now drawing from 'AC Power'`; internal battery 100%, charged | `pmset -g batt` |
| Node / npm | v22.23.4 / 10.9.9 | `node --version`, `npm --version` |

From every archived JSON report (`runtime` block):

- WebGL version: `WebGL2`
- Renderer (all 16 reports, identical):
  `ANGLE (ATI Technologies Inc., AMD Radeon R9 M370X OpenGL Engine, OpenGL 4.1)`
  — this is a **hardware-accelerated** ANGLE/OpenGL path, not SwiftShader software
  rendering. The renderer string is taken from the report itself, not assumed.
- User agent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36`
- Max texture size: `16384`
- Platform: `MacIntel`
- Timing method: `performance.now around camera update + renderer.render + WebGLRenderingContext.finish`

**Environment fact (not a benchmark result):** Chrome was launched with
`--no-sandbox --disable-gpu-sandbox --remote-debugging-port=9223` because the
agent sandbox forbids Chrome's own sandbox. Playwright drove the browser via
CDP attach (`playwright-cli -s=t2 attach --cdp=http://127.0.0.1:9223`), not via
`playwright-cli open`. The benchmark tab was brought to the foreground for every
run. Downloads do not emit Playwright `download` events in this CDP-attached
setup, so each JSON/PNG was moved out of `~/Downloads` into its run directory
immediately after its run.

## Assumptions and unknowns (explicitly not facts)

- **Assumption:** the Mac stayed on AC power for the whole session. `pmset -g batt`
  showed AC power at capture time; it was not re-polled between individual runs.
- **Assumption / unverified:** no other GPU-heavy application was active. The
  operator cannot guarantee that all other apps and background tabs were closed;
  this was not independently verified. Browser console showed only a favicon 404
  and the known `THREE.WebGLShadowMap: PCFSoftShadowMap has been removed` warnings.
- **Unknown:** whether OS-level GPU selection or thermal state changed between
  runs. No per-run power/GPU telemetry was collected — the app cannot observe it.
- **Scope fact:** these timings cover browser rendering only (`renderer.render` +
  `gl.finish()`). Video encoding, pixel readback, disk I/O and FFmpeg are excluded,
  as specified in Spec #2 §6.

## Protocol checklist

- [x] App served from the T2 worktree via `npm run dev -- --port 5173 --strictPort`.
- [x] Profiles A/B/C/D, each with 1 warm-up + 3 valid measured runs (16 runs total).
- [x] Every report has `frameCount: 300`, `warmupFrames: 30`, 300 per-frame timings.
- [x] Correct output dimensions per profile (A 1280×720; B/C/D 1920×1080),
      device pixel ratio 1.
- [x] Tab in foreground for each run; `#status` observed to reach `Complete`.
- [x] JSON downloaded via `#download`; final-frame PNG auto-downloaded; both
      archived per run.
- [x] Median of run-level averages + P95 reported per profile; no single best run.
- [x] Warm-up runs archived but excluded from the summary.

## Results — median of run-level averages + P95

Units are milliseconds per frame. "Median avg" is the median of the three
**run-level** `timingMs.average` values. "Median run P95" is the median of the
three run-level `timingMs.p95` values. "Pooled P95" is the P95 of all 900 measured
frames across the three runs (secondary cross-check). Run-level values are shown
so the spread is auditable. Warm-up averages are listed for completeness only
and are **excluded** from the summary.

| Profile | Size | Run avg 1 / 2 / 3 (ms) | **Median avg (ms)** | Run P95 1 / 2 / 3 | **Median run P95 (ms)** | Pooled P95 (ms) | Warm-up avg (ms, excluded) | Effective FPS from median avg |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| A | 1280×720 | 0.3413 / 0.3527 / 0.3610 | **0.3527** | 0.60 / 0.60 / 0.70 | **0.60** | 0.60 | 0.2783 | 2835.5 |
| B | 1920×1080 | 0.2503 / 0.2447 / 0.2433 | **0.2447** | 0.50 / 0.50 / 0.50 | **0.50** | 0.50 | 0.3127 | 4087.2 |
| C | 1920×1080 | 0.3207 / 0.3147 / 0.2980 | **0.3147** | 0.50 / 0.60 / 0.50 | **0.50** | 0.50 | 0.3743 | 3178.0 |
| D | 1920×1080 | 0.2923 / 0.3020 / 0.2753 | **0.2923** | 0.50 / 0.50 / 0.50 | **0.50** | 0.50 | 0.3530 | 3420.8 |

Effective FPS is simply `1000 / median avg` as the app defines it; because these
are tiny synchronized render calls on a hardware GPU, it must **not** be read as
an achievable end-to-end video output rate.

Scene complexity reported in the JSONs (`scene`): profile A/B 12 draw calls,
1,016 triangles, 12 geometries, 1 texture; profile C 12 draw calls, 2,448
triangles, 12 geometries, 3 textures; profile D 11 draw calls, 1,728 triangles,
12 geometries, 3 textures.

### Source JSON paths

```
reports/A/run-warmup/warmup-report.json
reports/A/run-1/run-1-report.json
reports/A/run-2/run-2-report.json
reports/A/run-3/run-3-report.json
reports/B/run-warmup/warmup-report.json
reports/B/run-1/run-1-report.json
reports/B/run-2/run-2-report.json
reports/B/run-3/run-3-report.json
reports/C/run-warmup/warmup-report.json
reports/C/run-1/run-1-report.json
reports/C/run-2/run-2-report.json
reports/C/run-3/run-3-report.json
reports/D/run-warmup/warmup-report.json
reports/D/run-1/run-1-report.json
reports/D/run-2/run-2-report.json
reports/D/run-3/run-3-report.json
```

Each directory also contains the matching `*-final-frame.png` preview from the
same run. Measurement window: 2026-12-18T08:47:59Z – 2026-12-18T08:49:47Z
(first to last report `timestamp`).

## Reproduction note

The browser session, per-run script pattern and directory conventions used here
are recorded in `/Users/huangbo/code/gpx-cinematic-notes/t2-runbook.md`. The
handoff note with deviations is at
`/Users/huangbo/code/gpx-cinematic-notes/t2.md`.
