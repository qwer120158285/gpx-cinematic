# M0 benchmark — acceptance validation (T1, ticket #3)

Scope: static inspection of the shipped app plus `npm test` / `npm run build`.
Per workflow, **no timed browser run was performed here** — repeated A–D runs are T2's
job (#5). Items marked `runtime` below are code-verified but await T2's measured evidence.

说明：由 `report.profile.id` 生成 JSON 下载文件名（验收项 9）是既有 Spec #2 §6 可下载报告接缝的实现细节，不是新增需求。

## Ticket #3 / Spec §8 checklist

| # | Criterion | Status | Evidence |
|---|-----------|--------|----------|
| 1 | App starts via documented npm commands | verified | `README.md:23-30` documents `npm install` + `npm run dev`; `package.json:7` defines `dev` (Vite). `npm run build` passes (`tsc -b && vite build`). |
| 2 | Four profiles render at declared dimensions | verified | `src/main.ts:5-10` defines A=1280×720, B/C/D=1920×1080. `src/main.ts:130-131` sets device pixel ratio 1 and `renderer.setSize(profile.width, profile.height, false)`; camera aspect uses the same dimensions (`src/main.ts:122-127`). |
| 3 | Each profile: 30 warm-up + 300 measured frames | verified | `src/main.ts:11-14` (`FPS=30`, `DURATION_SECONDS=10`, `FRAME_COUNT=300`, `WARMUP_FRAMES=30`). Warm-up loop `src/main.ts:221-227`, measured loop `src/main.ts:229-243`; warm-up timings are not pushed to `timings`. |
| 4 | Downloadable JSON: per-frame timings + statistics | verified | `src/main.ts:270` `frameTimingsMs` holds all 300 samples; `src/main.ts:257-260` reports average, median, p95, p99, min, max, totalRender, wallClock, effectiveFps. Download via `src/main.ts:311` + `saveJson` (`src/main.ts:194-199`). Seam test: `tests/report.test.ts`. |
| 5 | Runtime + scene metadata in report | verified | `src/main.ts:262-267`: userAgent, platform, WebGL version, renderer/vendor (`WEBGL_debug_renderer_info`, `src/main.ts:186-188`), max texture size, peak JS heap (null when unavailable). `src/main.ts:269`: draw calls, triangles, geometries, textures from `renderer.info`. |
| 6 | Final-frame PNG preview produced | verified | `src/main.ts:294-300`: `renderer.domElement.toBlob(..., "image/png")` after the measured loop, downloaded as `guangzhou-tower-<profile>-preview.png`. |
| 7 | Report distinguishes rendering from encoding/disk I/O | verified | `src/main.ts:273` states "Browser/WebGL render time only. Video encoding, disk I/O, and FFmpeg are not included." `src/main.ts:256` limits timing to camera update + `render` + `finish`. `timingMethod` and note are in the JSON. |
| 8 | No external model / geographic data download | verified | Scene is fully procedural (`makeTower`, `src/main.ts:36-120`); no fetch, loader, tile, model or texture URL in `src/main.ts` / `index.html`. The only `http(s)` string is the repository hyperlink in `index.html:17`. |
| 9 | Download filename uses the benchmarked profile | verified (fixed) | Was `profileSelect.value` at click time (could mislabel after a selector change). Now derived from the report's own `profile.id` via `benchmarkJsonFilename` (`src/report.ts:57-59`, called at `src/main.ts:311`). Red→green test in `tests/report.test.ts`. |

## Verification performed

- `npm test` → 1 passing (`node --test tests/*.test.ts`, Node v22.23.4 native TS stripping).
- `npm run build` → success: `tsc -b && vite build`, 7 modules transformed. (Only the standard
  >500 kB bundle-size advisory for Three.js; not an acceptance failure.)
- Static file review of `src/main.ts`, `index.html`, `src/style.css`, `README.md`, `package.json`.

## Facts / unknowns / not applied here

- **Facts:** items 1–9 are satisfied in code. Build and seam test pass.
- **Unknowns (T2):** actual measured frame times, effective FPS, renderer string, and
  A–D repeatability require real browser runs. No numbers are claimed in this document.
- **Not applied:** no browser was launched and no benchmark was run, to avoid contaminating
  T2's measurements. Per CONTEXT.md, OS power/GPU metadata collection is T2's scope.
