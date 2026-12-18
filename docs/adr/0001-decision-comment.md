## Decision gate (T5 / #7) — renderer & video-pipeline roadmap

Full ADR: `docs/adr/0001-renderer-and-video-pipeline-roadmap.md`. Evidence: T1 `docs/validation/m0-acceptance.md`, T2 `bench/README.md` + 16 JSON reports, T3 `docs/research/renderer-architecture.md`, T4 `docs/research/offline-pipeline.md`. Historical 375 ms/frame and smoke numbers are **not** used.

### Evidence in one line
Hardware WebGL2 on all 16 reports — `ANGLE (ATI Technologies Inc., AMD Radeon R9 M370X OpenGL Engine, OpenGL 4.1)` (not SwiftShader). Median of 3 run-level averages (ms/frame): **A 0.3527 / B 0.2447 / C 0.3147 / D 0.2923**, P95 ≈ 0.5–0.6 ms. Wireframe, ~1k–2.4k triangles, ~0.1 ms timer floor → A–D deltas are noise, not resolution/geometry/shadow/camera cost. `finish()` timing excludes readback, transfer and encoding.

### Decisions (single gate)
- **D1 Three.js/WebGL viability:** interactive preview = viable, keep; scene development = viable, keep as sole scene abstraction; offline final render = provisionally viable for the *render* sub-step only — full 108,000-frame chain unproven until `t_rb/t_x/t_e` are measured.
- **D2 LOD / quality tiers:** do **not** add in the next milestone. M0's wireframe, ~1k–2.4k-triangle, timer-clamped scene could not test fill rate, shadows or real assets. Defer with a quantified trigger (`P95(t_r) > 0.5 b` on a filled/real scene).
- **D3 Production renderer for the next milestone:** **browser-driven Three.js/WebGL**, single backend. No native/Blender/Cesium/hybrid migration; no hardware upgrade, no full city/terrain stack, no render queue. Keep `FrameSpec(i)+frameId` as the only scene contract so a future swap rewrites only the Stage-2 adapter.
- **D4 Second benchmark with deterministic frame export + FFmpeg encoding:** **yes**. Run the staged plan render-only → readback/transfer → FFmpeg-only → end-to-end; start with the PoC below.

### Time model (variables defined in ADR §3)
`t_p = t_r + t_rb + t_x`; `T_pipe ≈ N·max(t_p,t_e) + T_fill + T_drain + T_setup + T_teardown`; budget per frame `b = B_total/N`. **Measured:** `t_r` = A 0.3527 / B 0.2447 / C 0.3147 / D 0.2923 ms (render-only proxy, lower bound). **STILL UNKNOWN:** `t_rb`, `t_x`, `t_e`, `B_total` → `T_pipe` not computable today. Bottleneck method: compare steady-state `P95(t_p)` vs `P95(t_e)` (≥3,000 frames); encoder-bound → tune FFmpeg, do not migrate; producer-bound → split `t_r : t_rb : t_x`, then apply the §5 triggers. No hypothetical numbers substituted.

### Exactly one minimal falsifiable PoC
A 300-frame (10 s) deterministic RGBA8 export → FFmpeg-encode micro-pipeline on the existing M0 scene: render to `WebGLRenderTarget` at 1080p, read back sync vs `readRenderTargetPixelsAsync`, stream raw RGBA through a `K=4` bounded pool to one FFmpeg `pipe:0` → libx264/yuv420p, validate with ffprobe; record `t_r/t_rb/t_x/t_e`, RSS-vs-frame, renderer string. No GPX, real assets, LOD, checkpoints, UI, render queue or 108,000 frames.

- **PASS (all):** ffprobe `frameCount==300`, `duration≈10 s`, `pix_fmt==yuv420p`, full decode, non-blank frames; ≥20 sampled frames are byte-identical across two passes (determinism); RSS grows <10% from frame 100→300 with no context loss; finite `t_rb/t_x/t_e` captured for both readback modes.
- **FAIL (any):** bad/short/undecodable/blank output → fix Stage 2→3 contract, not the renderer; any sampled frame differs → fix frame identity before any backend work; RSS ≥10% growth or context loss → re-evaluate browser frame export (trigger T3); a required timing unobtainable → switch sync/async or transfer mechanism once, then treat that stage as the bottleneck.

The PoC result feeds measured values back into the ADR before any backend decision; it does not itself authorize migration.
