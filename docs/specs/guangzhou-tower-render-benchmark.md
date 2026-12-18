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

## 11. Research questions for an independent local-model review

This section is deliberately written as a self-contained technical review request. A local model should be able to analyze it together with this specification and, once available, the benchmark JSON reports. The goal is not to obtain a generic list of rendering technologies, but to produce evidence-based recommendations for this project's actual constraints.

### Research question 1 — Is Three.js/WebGL a sound rendering foundation for this project and target machine?

#### Project context

`gpx-cinematic` is intended to turn a GPX track into a cinematic 3D journey video. It is not merely an interactive map viewer. The eventual output is a pre-rendered video, with an initial target of 1920×1080 at 30 fps. A typical sequence may last tens of minutes; the system must therefore render a large number of deterministic frames reliably.

The scene may eventually include:

- A GPX-derived route and a moving camera or route-following subject.
- Terrain, elevation, geographic context, and map/imagery layers.
- Existing 3D city assets, including photogrammetry or oblique-photography reconstructions.
- Large numbers of buildings and other scene objects.
- Cinematic camera movement, lighting, atmospheric effects, and selected shadows.
- Reusable city/region scene packages, potentially shared or distributed separately from the application.

The project should favor offline, repeatable rendering. A browser-based authoring or preview interface may still be useful, but interactive frame rate is not the same requirement as offline render throughput.

#### Known target environment

The initial development/test machine discussed so far is:

- Mac with Intel Core i7-4870HQ (Haswell).
- macOS 12.7.6.
- Chrome 150.
- Previously observed WebGL renderer: ANGLE + SwiftShader, i.e. software rendering rather than active hardware GPU acceleration.
- A different, earlier workload once measured around 375 ms/frame. This is historical context only, not a result from the current Guangzhou Tower benchmark.

The actual renderer and current performance must be verified from the new benchmark report. Do not assume the old environment description is still true without checking.

#### Questions to answer

1. Given this machine and the likely software-rendered WebGL path, is Three.js/WebGL still useful for development, scene construction, preview, or even offline frame rendering? Separate these use cases instead of giving a single yes/no answer.
2. What do profiles A–D reveal about resolution cost, geometry cost, shadow cost, and camera/update cost? Which conclusions are supported by measurements, and which remain untested?
3. Is the current use of WebGL `finish()` a valid measure for the intended offline-render workload? Explain what it measures, what it excludes, and whether a second measurement mode is needed to represent queued/asynchronous rendering or actual frame export.
4. Compare plausible alternatives for this use case, such as Three.js/WebGL, a native renderer, Blender/headless rendering, Cesium-based approaches, or a hybrid architecture. Do not assume every option is equally relevant. Consider compatibility with real-world 3D city assets, deterministic camera control, automation, licensing, deployment complexity, and performance on an older Intel Mac.
5. Should the project retain Three.js as its scene/runtime abstraction while allowing a different backend for final rendering, or would that create unacceptable duplication?
6. What measurable criteria should trigger a switch away from browser/WebGL? Avoid arbitrary FPS thresholds unsupported by the actual output-time budget.

#### Required review output

Provide:

- A concise verdict for each use case: interactive preview, scene development, offline final rendering.
- A comparison table of only the technically credible candidate approaches.
- A recommended architecture for the next milestone, not an over-engineered final architecture.
- A list of additional measurements or small proof-of-concept tests needed before committing.
- Explicit separation of facts, assumptions, unknowns, and recommendations.
- Specific references to official documentation or primary technical sources for claims about renderer capabilities and platform support.

Do not recommend buying new hardware as the default solution. The purpose is to decide what software architecture can realistically support the project, including on the current target machine.

### Research question 2 — What should the complete offline rendering and video-generation pipeline look like?

#### Required output and workload

The eventual product converts a GPX track into a cinematic video. The initial baseline output target is:

- Resolution: 1920×1080.
- Frame rate: 30 fps.
- Duration: potentially 60 minutes or longer.
- Frame count at 60 minutes: 108,000 frames.
- Rendering mode: offline batch rendering; real-time playback is not required.
- Output: encoded video, initially expected to be MP4/H.264 unless a better justified choice is proposed.

The current M0 benchmark only renders a single scene into the browser's WebGL canvas and records timing. It does not export all frames, read pixels back to the CPU, write frame files, or invoke FFmpeg. Therefore its FPS result alone cannot predict end-to-end video generation time.

#### Questions to answer

1. What is the recommended frame production path: render to a GPU framebuffer and read pixels back, render to an in-memory RGBA buffer, stream raw frames through a pipe, write image sequences, or another approach? Compare memory pressure, transfer overhead, reliability, recovery after failure, and implementation complexity.
2. Should rendering and FFmpeg encoding run in one process, separate processes, or separate stages? Define the appropriate boundary and data format between them.
3. Is streaming raw RGBA frames to FFmpeg through stdin a sound default? Specify pixel format, dimensions, row stride/packing assumptions, frame ordering, and how backpressure should be handled. Explain when temporary image sequences are preferable.
4. How should the pipeline handle long renders (60+ minutes): bounded memory, progress reporting, cancellation, pause/resume, checkpointing, retrying failed frames, and cleanup of partial outputs?
5. How should deterministic frame identity and time be represented? A frame should be reproducible from its frame index and scene inputs, rather than depending on wall-clock time or accumulated animation state.
6. How should rendering throughput and encoding throughput be measured independently, and how should the end-to-end benchmark report bottlenecks?
7. What is the right strategy for color management, alpha, pixel format, audio (if later needed), codec, quality settings, and output validation? Keep the initial milestone appropriately small.
8. How can the pipeline exploit multiple CPU cores or GPU resources without exhausting memory or causing unstable performance on the older Intel Mac?
9. Which stages should be independently replaceable so the project can later support browser/WebGL, native rendering, or another backend without rewriting GPX processing and cinematic sequencing?

#### Required review output

Provide:

- A proposed end-to-end architecture and a clear stage/data-flow diagram.
- A concrete recommendation for the renderer-to-encoder interface, including buffer ownership and backpressure.
- A failure/recovery model for long-running jobs.
- A staged benchmark plan that first measures frame rendering, then pixel readback/transfer, then FFmpeg encoding, and finally the complete pipeline.
- Quantitative formulas for estimating total render time and identifying the bottleneck. Use measured values when available; otherwise label example values as hypothetical.
- A minimal next proof-of-concept that can be implemented without building the complete product.
- Explicit separation of facts, assumptions, unknowns, and recommendations.
- Specific references to official documentation or primary technical sources for FFmpeg and relevant rendering APIs.

Do not assume that writing 108,000 PNG files is the preferred solution. Evaluate raw-frame streaming and image sequences as alternatives, and justify the trade-off.

### Instructions for the reviewer

When reviewing these questions:

- Treat the current benchmark as an intentionally narrow M0 experiment, not as a complete production benchmark.
- Do not infer end-to-end video generation speed from the current canvas render timing alone.
- Do not treat the historical 375 ms/frame result as a current benchmark result.
- If benchmark JSON reports are supplied, use their actual values and renderer metadata. If they are not supplied, state what cannot yet be concluded.
- Avoid generic technology rankings. Tie each recommendation to this project's output requirements, target machine, data types, and operational constraints.
- Prefer a small number of falsifiable experiments over speculative architecture debates.
