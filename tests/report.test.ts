import test from "node:test";
import assert from "node:assert/strict";
import { benchmarkJsonFilename, type BenchmarkReport, type ProfileId } from "../src/report.ts";

// Seam (Spec #2 §6): the downloadable JSON report and its download filename.
// The filename must identify the profile that was actually benchmarked,
// as recorded in the report itself, not whatever a UI selector currently shows.

function reportFor(id: ProfileId): BenchmarkReport {
  return {
    project: "gpx-cinematic",
    benchmark: "guangzhou-tower-procedural-v1",
    timestamp: "2026-12-18T00:00:00.000Z",
    profile: { id, width: 1920, height: 1080, highQuality: false, shadows: false, cinematic: false },
    durationSeconds: 10,
    targetFps: 30,
    frameCount: 300,
    warmupFrames: 30,
    timingMethod: "test",
    timingMs: { average: 2, median: 2, p95: 3, p99: 3, min: 1, max: 3, totalRender: 600, wallClock: 600, effectiveFps: 500 },
    runtime: { userAgent: "test", platform: "test", webglVersion: "WebGL2", renderer: "test", vendor: "test", maxTextureSize: 4096, peakJsHeapMb: null },
    scene: { drawCalls: 1, triangles: 1, geometries: 1, textures: 0 },
    frameTimingsMs: [1, 2, 3],
    notes: [],
  };
}

test("download filename uses the benchmarked profile recorded in the report", () => {
  assert.equal(benchmarkJsonFilename(reportFor("A")), "gpx-cinematic-benchmark-A.json");
  assert.equal(benchmarkJsonFilename(reportFor("C")), "gpx-cinematic-benchmark-C.json");
  assert.equal(benchmarkJsonFilename(reportFor("D")), "gpx-cinematic-benchmark-D.json");
});
