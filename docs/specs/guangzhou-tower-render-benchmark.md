# Guangzhou Tower Render Benchmark — Specification

- Status: **M0 implementation baseline**
- Project: `gpx-cinematic`
- Date: 2026-12-18
- Scope: local rendering benchmark, not the full route-to-video product

## 1. Purpose

Measure how the user's actual Mac/browser environment renders a moderately detailed, procedural 3D landmark scene at 720p and 1080p. The result is evidence for subsequent architecture decisions: browser/WebGL versus a native/offline renderer, scene complexity, level-of-detail strategy, and whether a 30-fps output target is practical.

The benchmark must report measurements rather than infer performance from hardware model names or theoretical GPU specifications.

## 2. Non-goals

This milestone does not implement:

- GPX import, route matching, terrain, geographic coordinate systems, or map tiles.
- A complete city, surrounding building assets, photogrammetry, or Cesium/MapLibre.
- A survey-accurate, BIM, or official Guangzhou Tower model.
- Multi-scene editing, cinematic authoring UI, or a production render queue.
- FFmpeg encoding throughput or disk-write throughput. Those are separate pipeline stages and must be measured independently.

## 3. Scene definition

Use a deterministic procedural approximation of Guangzhou Tower:

- Main tower body: approximately 450 scene units high, with a narrow-waist hyperboloid silhouette.
- Antenna: extends the total scene height to approximately 600 units.
- Structural expression: horizontal belts and crossing diagonal lattice members.
- Observation/platform bands at fixed heights.
- Ground plane, restrained grid, atmospheric background, directional and hemisphere lighting.
- No external model, texture, map, or network asset is required.

Scene units are visual benchmark units, not a claim of geodetic scale accuracy. The model is intended to exercise geometry, draw calls, depth, lighting, and shadow costs in a reproducible way.

### Geometry quality

- Base: 32 angular divisions × 28 vertical divisions.
- High: 64 angular divisions × 56 vertical divisions, higher segment platform geometry, and higher-resolution shadow map.

## 4. Camera sequence

A deterministic 10-second camera sequence at 30 frames per second:

- 300 measured frames, indexed 0–299.
- A complete orbit around the tower.
- Base profile: stable orbit and fixed look-at target.
- Cinematic profile: orbit with a varying camera radius, elevation, and look-at target.

The benchmark performs a 30-frame warm-up before collecting measurements. Warm-up frames are excluded from reported frame timings.

## 5. Benchmark profiles

| Profile | Output size | Geometry/material | Shadows | Camera |
|---|---:|---|---|---|
| A | 1280×720 | Base | Off | Stable orbit |
| B | 1920×1080 | Base | Off | Stable orbit |
| C | 1920×1080 | High | On | Stable orbit |
| D | 1920×1080 | High | On | Cinematic orbit |

All profiles use device pixel ratio 1 so the requested output dimensions are explicit and reproducible.

## 6. Measurement method

For each measured frame:

1. Update the camera for the frame index.
2. Call `renderer.render(scene, camera)`.
3. Call WebGL `finish()` to wait for submitted GPU work.
4. Record elapsed wall-clock time using `performance.now()`.

The reported frame time includes camera update, Three.js render submission, and synchronized completion of WebGL work. It excludes video encoding and persistent frame-file output.

Report:

- Average, median (P50), P95, P99, minimum, and maximum frame time.
- Effective FPS calculated as 1000 / average frame time.
- Total measured render duration.
- Browser user agent, platform, WebGL version, renderer/vendor strings, maximum texture size.
- JS heap measurement when the browser exposes it; otherwise report unavailable.
- Three.js draw calls, triangle count, geometry count, and texture count.
- All 300 per-frame timings in the downloadable JSON report.

A synchronized `finish()` measurement is deliberately conservative and may be slower than an interactive pipeline with queued GPU work. It is appropriate for comparing completed-frame cost, not for claiming user-interface responsiveness.

## 7. Reproducibility protocol

For each run:

1. Use the same browser version and power mode.
2. Connect the Mac to power; avoid Low Power Mode if applicable and record the power mode.
3. Close GPU-heavy applications and unnecessary browser tabs.
4. Keep the benchmark tab in the foreground.
5. Run each profile at least three times after one initial warm-up run.
6. Preserve each JSON report; compare median run-level averages and P95 values, not a single best run.
7. Record machine model, CPU, memory, macOS version, browser version, and whether WebGL is hardware-accelerated or software-rendered alongside the report.

The app records browser/WebGL metadata but cannot reliably identify every OS-level power or GPU setting. Those must be noted by the operator.

### Known target-machine context (historical, verify before each run)

The previously discussed target environment was a Mac with Intel Core i7-4870HQ (Haswell), macOS 12.7.6, Chrome 150, and WebGL ANGLE + SwiftShader software rendering (hardware GPU acceleration not active). An earlier, different rendering workload measured roughly 375 ms/frame; that figure is context only and is **not** a Guangzhou Tower benchmark result. Confirm the renderer string from the new report before interpreting results, because browser settings or runtime changes may alter the active renderer.

## 8. Acceptance criteria

- [ ] The app starts locally using the documented npm commands.
- [ ] All four profiles render at their declared dimensions.
- [ ] Every profile completes 30 warm-up + 300 measured frames.
- [ ] Per-frame timings and summary statistics are present in a downloadable JSON report.
- [ ] A final-frame PNG preview is produced.
- [ ] The report clearly distinguishes browser rendering from encoding and disk I/O.
- [ ] No external model or geographic data download is required.

No minimum FPS is imposed at this stage. The purpose is to establish the actual performance baseline before deciding on optimization or renderer changes.

## 9. Known limitations

- The tower is a procedural visual approximation, not an official model.
- The initial scene deliberately excludes surrounding Guangzhou buildings and real-world geographic context.
- The current benchmark does not export all 300 frames or encode an MP4. A later pipeline benchmark must separately measure RGBA/frame transfer, FFmpeg encoding, output size, and end-to-end throughput.
- Browser heap reporting is browser-dependent.
- Software-rendered WebGL results are not representative of a hardware-accelerated deployment.

## 10. Next decision gate

After collecting repeated A–D measurements on the target Mac, decide:

1. Whether Three.js/WebGL is viable as the scene renderer on the target machine.
2. Whether high-detail geometry and shadows need explicit LOD/quality tiers.
3. Whether the production renderer should be browser-driven, native/offline, or hybrid.
4. Whether to proceed to a second benchmark that includes deterministic frame export and FFmpeg encoding.

Do not commit to a full city/terrain stack before this decision gate.
