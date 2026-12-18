# ADR 0001 — Renderer and video-pipeline roadmap (M0 decision gate)

> `bench/README.md` is the canonical source for all measurement numbers; repeated figures below are citations for self-containment and must not override it.

- Status: **Accepted — this document is the single decision gate for the next milestone**
- Date: 2026-12-18
- Owner: T5 / ticket #7, part of Spec #2; orchestrator posts the summary comment to #2 (this file is not posted by the implementer)
- Scope: decide the next milestone's renderer route, LOD/quality policy, whether to run a second benchmark, and exactly one minimal falsifiable PoC
- Upstream evidence: T1 `docs/validation/m0-acceptance.md`, T2 `bench/README.md` + 16 archived JSON reports, T3 `docs/research/renderer-architecture.md`, T4 `docs/research/offline-pipeline.md`, Spec #2 / ticket #7

> Conventions enforced throughout: **Facts / Assumptions / Unknowns / Recommendations are separated and labelled.** All performance numbers come only from the archived M0 reports. The historical ~375 ms/frame figure (a different workload) and the orchestrator's smoke numbers are **not** used anywhere in this ADR. No new hardware is recommended; no full city/terrain stack and no production render queue are introduced.

---

## 1. Context — the evidence baseline

### 1.1 Measured facts (from the 16 archived reports; warm-ups excluded)

| Profile | Output / config | Median of 3 run-level averages — `t_render` (ms/frame) | Median run P95 (ms) | draw calls / triangles |
|---|---|---:|---:|---|
| A | 1280×720 / Base / shadows off / stable orbit | **0.3527** | 0.60 | 12 / 1,016 |
| B | 1920×1080 / Base / shadows off / stable orbit | **0.2447** | 0.50 | 12 / 1,016 |
| C | 1920×1080 / High / shadows on / stable orbit | **0.3147** | 0.50 | 12 / 2,448 |
| D | 1920×1080 / High / shadows on / cinematic orbit | **0.2923** | 0.50 | 11 / 1,728 |

- Hardware path, identical in all 16 reports: `ANGLE (ATI Technologies Inc., AMD Radeon R9 M370X OpenGL Engine, OpenGL 4.1)` — **hardware-accelerated WebGL2, not SwiftShader**. This falsifies the historical "software WebGL" assumption (T3 §0).
- Machine: MacBookPro11,5 / i7-4870HQ @ 2.50 GHz / 16 GB / macOS 12.7.6 / Chrome 150 (T2 `bench/README.md`).
- Timing seam (`Spec #2 §6`, T1 item 7): `performance.now()` around `placeCamera()` + `renderer.render()` + `gl.finish()`. It covers camera update, JS submission and synchronized GPU completion — and **excludes** pixel readback, browser compositing, cross-process transfer, FFmpeg encoding and disk I/O.
- The tower shell is a `wireframe: true` material; the scene is ~1k–2.4k triangles. Frame timings sit at a ~0.1 ms quantization floor where the per-run minimum is 0 or 0.1 ms (A runs are all 0.1 ms; B is 0; C/D are mixed). The A/B/C/D profile deltas span 0.022–0.108 ms — at or below that floor and non-monotone (720p A is *slower* than 1080p B; cinematic D is *faster* than stable C). They therefore **cannot** attribute cost to resolution, geometry, shadows or camera form (T3 §2.1).
- `1000 / avg` (thousands of "FPS") is the inverse of a synchronized micro-benchmark, **not** achievable video output throughput (T3 §2.3).

### 1.2 What the baseline does and does not cover

- Covered: "can a frame be rendered on this machine's hardware WebGL2 path" — yes, all four profiles completed 30 warm-up + 300 measured frames with no failures.
- Not covered (explicit unknowns): `t_rb` (readback), `t_x` (browser→Node transfer/enqueue), `t_e` (FFmpeg encoding), `T_setup/T_teardown`, filled/shadow-heavy/M SAA/overdraw cost, real city/photogrammetry assets, long-run (108,000-frame) thermal/memory/context-loss behaviour, cross-backend bit-exactness, and the user-acceptable total wall-clock budget `B_total`.

---

## 2. Decisions (the gate)

| # | Decision question | Decision |
|---|---|---|
| D1 | Three.js/WebGL viability on the target machine, by use case | **Interactive preview: viable — keep.** **Scene development: viable — keep as the sole scene abstraction.** **Offline final rendering: provisionally viable for the *render* sub-step only**; the full 108,000-frame production chain is **not yet proven** because `t_rb/t_x/t_e` are unknown. No backend migration now. |
| D2 | Do high-detail geometry / shadows need explicit LOD or quality tiers? | **No decision to add them in the next milestone — defer, with a quantified trigger.** M0 used a wireframe, ~1k–2.4k-triangle, timer-clamped scene and therefore **could not test** fill rate, overdraw, real shadow pressure or asset LOD; its sub-ms deltas are noise, not evidence for or against tiers. Keep the existing Base/High presets as benchmark configurations only, not as a shipped LOD system. Introduce quality tiers only if a filled/real-asset scene trips §5 trigger T2. |
| D3 | Browser-driven vs native/offline vs hybrid production renderer **for the next milestone** | **Browser-driven Three.js/WebGL — keep the single renderer.** Do **not** migrate to native/Metal, Blender/headless, Cesium or a hybrid backend this milestone; the migration triggers in §5 are not met and `T_pipe` cannot even be computed today. Preserve T4's `FrameSpec(i)+frameId` pure-data contract (T4 §7–§8) so a later backend swap rewrites only the Stage-2 adapter. |
| D4 | Enter a second benchmark with deterministic frame export + FFmpeg encoding? | **Yes.** Run the staged benchmark §4 (Stage 1 render-only is already the M0 baseline; next do Stage 2 readback/transfer, Stage 3 FFmpeg-only, Stage 4 end-to-end), beginning with the single PoC in §6. This is the only way to convert `t_rb/t_x/t_e` from unknowns into measured values and put a number on `T_pipe`. |

These four decisions are the gate: unless a §5 trigger fires on new measurements, the next milestone executes D1–D4 as written and does not re-open the backend/LOD debate.

---

## 3. Total render-time estimation model (variables defined)

### 3.1 Variables

| Symbol | Meaning | Status / source |
|---|---|---|
| `N` | total frames; 60 min × 30 fps = 108,000 | Fact — Spec #2 |
| `W, H` | output dimensions, 1920 × 1080 | Fact — Spec #2 |
| `B` | bytes per RGBA8 frame = `W×H×4 = 8,294,400` (~7.91 MiB) | Derived — T4 D1 |
| `t_r` | per-frame render time incl. `gl.finish()` sync | **Measured (render-only, M0 proxy scene):** A 0.3527 / B 0.2447 / C 0.3147 / D 0.2923 ms (median run averages). See caveat below. |
| `t_rb` | per-frame pixel readback (incl. fence wait, sync or async) | **STILL UNKNOWN** — T4 U2, Stage 2 |
| `t_x` | per-frame browser→Node transfer / enqueue overhead | **STILL UNKNOWN** — T4 U5, Stage 2 |
| `t_e` | per-frame FFmpeg encode time (CPU) | **STILL UNKNOWN** — T4 U3, Stage 3 |
| `t_p` | producer time per frame = `t_r + t_rb + t_x` | Derived from the above |
| `K` | bounded frame-queue depth (buffer-pool slots) | Assumption — initial 4 (T4 §6/§9); pinned memory `K×B` |
| `C` | checkpoint interval in frames | Assumption — initial 300 (T4 §9.5) |
| `T_fill`, `T_drain` | pipeline fill/drain constants, order `K×max(t_p,t_e)` | Derived |
| `T_setup`, `T_teardown` | browser/FFmpeg startup, finalization, ffprobe validation | **STILL UNKNOWN** — T4 U3 |
| `D` | video duration = `N/30 = 3,600 s` (60 min) | Fact — Spec #2 |
| `B_total` | allowed wall-clock time to produce the video | **UNKNOWN** — must be confirmed by product/user (T3 A1/U7) |
| `R`, `b` | slowdown factor `B_total/D`; per-frame end-to-end budget `b = B_total/N = R×33.33 ms` | Depends on `B_total` (unknown) |

**Caveat on `t_r`:** the measured values are a *render-only lower bound for the narrow M0 wireframe proxy*, at a timer floor where A–D are indistinguishable. They are **not** the `t_r` of a real GPX/cinematic/real-asset scene. Using them as "the" render cost would be a category error; they are the Stage-1 baseline to be re-measured with real content.

### 3.2 Formulas

```
Producer:        t_p = t_r + t_rb + t_x
Strict serial:   T_serial = N×(t_p + t_e) + T_setup + T_teardown
Stream pipeline: T_pipe   ≈ N×max(t_p, t_e) + T_fill + T_drain + T_setup + T_teardown
Effective rate:  fps_eff = 1 / max(t_p, t_e);   per-frame wall = T_pipe/N = 1/fps_eff
Memory ceiling:  M ≤ M_browser + M_ffmpeg + K×B + M_rt
Image-seq alt:   + N×P + directory/inode cost   (P = average PNG bytes, UNKNOWN — T4 U6)
```

With only two stages, the Amdahl speed-up ceiling is `T_serial / T_pipe ≤ 2`. Balancing `t_p` and `t_e` is the only intra-pipeline lever; larger gains require changing a stage (backend, encoder, or readback path).

Because `t_rb`, `t_x`, `t_e`, `T_setup/T_teardown` are **STILL UNKNOWN**, `T_pipe` **cannot be computed today**. No hypothetical numbers are substituted here (the illustrative `t_r=100 ms …` example in T4 §12.3 is explicitly not a result and is not reused as one).

### 3.3 Bottleneck-identification method

1. Measure each stage independently (§4): `t_r` (Stage 1, real scene), `t_rb` and `t_x` (Stage 2, sync vs async), `t_e` (Stage 3, CRF/preset matrix). Record median **and P95** over ≥3,000 steady-state frames plus machine metadata/renderer string for each.
2. Compare steady-state **P95(t_p)** against **P95(t_e)**:
   - `P95(t_e) > P95(t_p)` → **encoder-bound**; queue stays full and backpressure throttles rendering. Tune preset/CRF/threads (T4 §10). **Do not migrate the renderer.**
   - `P95(t_p) > P95(t_e)` → **producer-bound**; decompose `t_p` into `t_r : t_rb : t_x`:
     - `t_r` dominant (and, with real assets, `P95(t_r) > 0.5 b`) → render backend is the bottleneck → evaluate §5 T2 (native/Blender).
     - `P95(t_rb + t_x) > 0.5 b` → browser readback/transfer is the bottleneck → test the async path, an alternative transfer mechanism, or a backend that writes frames without browser readback (§5 T3).
   - `t_p ≈ t_e` → balanced; no stage change warranted.
3. Cross-check: predicted `T_pipe` vs observed end-to-end wall time; a large gap points to `T_setup/T_teardown`, stalls, context loss or unbounded memory (track RSS vs frame count).
4. Judge every trigger against `b = B_total/N`, never against a fixed FPS or the historical 375 ms/frame. Until `B_total` is confirmed, triggers can be *measured* but **cannot be declared passed or failed** (§5).

---

## 4. Staged benchmark plan (render-only → readback/transfer → FFmpeg-only → end-to-end)

Each stage is measured separately with its own machine metadata and renderer string; stages stay independently replaceable (T4 §11).

1. **Stage 1 — render-only.** Reuse the M0 A–D protocol (30 warm-up + 300 measured, `finish()` sync, `performance.now()`) on the existing proxy; re-run with a filled/real scene for a realistic `t_r`. Explicitly excludes readback/encoding/disk. Fills the `t_r` column.
2. **Stage 2 — readback/transfer.** Render to `WebGLRenderTarget`; measure sync `readRenderTargetPixels` vs `readRenderTargetPixelsAsync` (`PIXEL_PACK_BUFFER` + fence, WebGL2) for `t_rb`; measure browser→Node transfer `t_x` (mechanism in T4 U5); run ≥3,000 frames and track RSS to verify boundedness. No FFmpeg. Fills `t_rb/t_x` and U2/U5/U8. (This is the technical core of the §6 PoC.)
3. **Stage 3 — FFmpeg-only.** Feed program-generated synthetic RGBA frames (not from the browser) via `ffmpeg -f rawvideo -pixel_format rgba -video_size 1920x1080 -framerate 30 -i pipe:0 -an -c:v libx264 -preset medium -crf 23 -pix_fmt yuv420p …`. Measure `t_e`, CPU, output size, CRF/preset matrix, disk write throughput; confirm ffprobe validation. Fills `t_e` and U3.
4. **Stage 4 — end-to-end.** Chain Stage 1→3, first 300 frames then scale; record `t_r/t_rb/t_x/t_e`, queue depth and RSS; apply §3.3 and verify stages are independently measurable. Replaces U5/U6 with measured values.

**Decision rule for the chain:** do not default to 108,000 PNG files (T4 D3 ≈ 834 GiB raw RGBA). Keep T4's default — offscreen RT → bounded RGBA8 pool → rawvideo pipe → FFmpeg — and switch to temporary image sequences only under T4 §5.2 conditions (random access / manual review / time-decoupled re-encoding / proven-unreliable pipe / single-frame patch).

---

## 5. Quantitative migration triggers (guard against premature re-architecture)

Anchored to the output-time budget `b = B_total/N`, not to arbitrary FPS. `B_total` is currently **unknown**, so none can be declared today.

| Trigger | Condition (steady-state P95, ≥3,000 frames) | Action |
|---|---|---|
| T1 total budget | `P95(max(t_p, t_e)) > b` sustained | Enter bottleneck handling via §3.3. |
| T2 render-bound | `t_e ≤ t_p` **and**, with real assets, `P95(t_r) > 0.5 b` | Re-open D2 (quality tiers) and D3 (native/Blender final backend) with measured evidence. |
| T3 readback-bound / unreliable | `P95(t_rb + t_x) > 0.5 b`, or 108,000-frame run shows unbounded RSS / context loss | Evaluate a backend that avoids browser readback (native/Blender direct frame write); keep Stage 0/1 untouched. |
| T4 asset hard constraint | product must ingest real photogrammetry / 3D Tiles and Three.js cannot stream LOD within `b` | Evaluate Cesium only as an asset source or a hybrid, backed by a measured `t_r`. |
| None fired | triggers unmeasurable or below line | Keep D1–D4 as decided; no backend/hardware change, no full city stack. |

---

## 6. The single minimal falsifiable PoC

**Exactly one PoC** is selected for the next milestone. It is the first slice of the Stage-2/4 work and is deliberately not a product implementation.

### 6.1 What it is

A **deterministic 300-frame (10 s) RGBA8 frame-export → FFmpeg-encode micro-pipeline on the existing M0 scene**, in one short script, on the target machine:

- Keep the M0 wireframe scene and a deterministic camera (`t = i/30`, `frameId = sceneInputsHash + "/" + i` — T4 §7; no wall-clock, no accumulated state).
- Render each frame to an offscreen `WebGLRenderTarget` at 1920×1080 (`preserveDrawingBuffer` lifecycle avoided per T4 F6/U8), read back with `readRenderTargetPixels` **and** `readRenderTargetPixelsAsync` (A/B comparison), into a small bounded RGBA8 pool (`K=4`, row stride 7,680 B, top-down row order fixed).
- Stream the frames to one FFmpeg child process via `pipe:0` rawvideo → libx264/yuv420p → `out.mp4.part`; validate with ffprobe (`frameCount == 300`, `duration ≈ 10 s`, `pix_fmt == yuv420p`).
- Record per-frame `t_r/t_rb/t_x/t_e`, queue depth, RSS-vs-frame curve, and the renderer string; write a compact JSON result beside the mp4.
- Out of scope: GPX ingest, real/city assets, LOD tiers, checkpoints/retry/pause/resume infrastructure, UI, MP4 as a deliverable, multiple backends, render queue, 108,000 frames.

### 6.2 Falsifiable success / failure criteria

The PoC is a **measurement + viability gate**, so it must pass *all* of the following; `B_total` is unknown, so the criteria are about chain correctness, determinism, boundedness and obtaining usable numbers — not a fabricated time budget.

**PASS — all must hold:**
1. **Correct output:** ffprobe reports `frameCount == 300`, `duration ≈ 10 s` (± one frame), `pix_fmt == yuv420p`, and a full decode with no errors; the first/last frames are non-blank (visible tower).
2. **Determinism:** rendering frame `i` twice (same `frameId`, two independent passes) yields identical pixel bytes (`sha256(buffer_i)` equal) for at least 20 sampled indices — establishes D4's "deterministic frame export" premise within one backend.
3. **Bounded memory:** peak RSS after the pool is warm grows by **< 10%** from frame 100 to frame 300 (with `K=4`); no context loss.
4. **Usable measurements:** the run produces a finite `t_rb`, `t_x`, `t_e` per mode (sync and async) with the renderer string attached — i.e. the previously-unknown variables in §3 become numbers.

**FAIL — any one is decisive (falsifies the current plan; triggers the matching §5 action):**
- F1 output missing/short/undecodable, or blank frames → the rawvideo pipe/row-order/pixel-format contract is broken → fix the Stage 2→3 interface (T4 §6) before any further decision; do **not** blame the renderer.
- F2 any sampled frame's two passes differ → determinism premise fails → resolve frame identity/state before any backend work (blocks D4's second benchmark).
- F3 RSS grows ≥10% or context loss occurs → browser readback path is not bounded/safe at 300 frames → escalate toward §5 T3 (re-evaluate browser frame export).
- F4 a required timing cannot be obtained (e.g. `readRenderTargetPixelsAsync` unsupported on WebGL2 here, or FFmpeg pipe stalls) → record the concrete failure; switch sync/async or transfer mechanism and re-run once. If still failing, treat that stage as the bottleneck.

The PoC's result is written back into this ADR as measured values before any migration decision; it does **not** by itself authorize a backend change.

---

## 7. Facts / Assumptions / Unknowns / Recommendations

### Facts
- The 16 reports and `bench/README.md` give the §1.1 numbers on a hardware ANGLE/Radeon R9 M370X path; warm-ups excluded; A–D deltas are at a sub-ms timer floor on a wireframe, ~1k–2.4k-triangle scene.
- `finish()` timing excludes readback, transfer, encoding and disk I/O (Spec #2 §6 / T1 item 7).
- T4's chain (offscreen RT → bounded RGBA8 pool → rawvideo pipe → FFmpeg) and the `FrameSpec(i)+frameId` contract are defined architecture, not yet measured.

### Assumptions
- `B_total` (acceptable wall-clock budget) will be supplied later; the §5 R table is a tool, not a target.
- The next real scene adds GPX/cinematic content and possibly real assets; the M0 proxy is a performance stand-in, not the final scene.
- `K=4`, `C=300` and the initial FFmpeg settings (CRF 23 / preset medium / yuv420p / bt709 / no audio) are starting values to be confirmed by the staged benchmark.
- The machine remains AC-powered and thermally comparable across runs (T2 flagged this as unverified).

### Unknowns
- `t_rb`, `t_x`, `t_e`, `T_setup/T_teardown`; therefore `T_pipe` and all §5 triggers are currently uncomputable/undecided.
- Real filled/shadow-heavy/asset `t_r`; long-run (108,000-frame) stability; cross-backend bit-exactness; `preserveDrawingBuffer`/async-readback behaviour on this runtime (T4 U8); `B_total`.

### Recommendations
- **R1** Adopt D1–D4 (§2) as the gate; keep Three.js/WebGL as the single renderer and scene abstraction for the next milestone.
- **R2** Do not add LOD/quality tiers, do not migrate backend, do not upgrade hardware, and do not start a full city/terrain stack or production render queue based on M0 data. Revisit only via §5 triggers on new measurements.
- **R3** Run the §4 staged benchmark, starting with the §6 PoC, to convert `t_rb/t_x/t_e` into measured values; fill §3 formulas and apply §3.3 before any backend decision.
- **R4** Keep `FrameSpec(i)+frameId` (T4 §7–§8) as the only scene contract; if a backend change is ever triggered, rewrite only the Stage-2 adapter and keep GPX/sequencing/encoder stages stable.
- **R5** Enforce the reporting rule in every future benchmark: cite the report path + renderer string; never use the historical 375 ms/frame, smoke numbers, or `1000/avg` as end-to-end throughput.

---

## 8. TDD / test-seam note

This ADR changes no runtime behaviour and introduces no runtime interface, so **no runtime test seam applies** (same conclusion as T4 §14; consistent with TDD's "test only at pre-agreed seams"). The project's only pre-agreed seam remains the Spec #2 §6 downloadable JSON report — this decision gate does not modify or extend it. The §6 PoC's determinism/validity/boundedness checks are **measurement criteria**, not a new committed test seam. If the renderer→encoder contract is later implemented, that contract must be confirmed as a new pre-agreed seam before tests are written at it.

## 9. Ready-to-post comment for issue #2

The decision summary for #2 is maintained as a separate, ready-to-post file: `docs/adr/0001-decision-comment.md`. **The implementer does not post it** — the orchestrator posts it to #2 as the single decision entry.
