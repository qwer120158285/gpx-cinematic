// Pure report-shape helpers. No DOM or WebGL dependencies so the download
// filename contract (Spec #2 §6 seam) can be verified in isolation.

export type ProfileId = "A" | "B" | "C" | "D";

export type Profile = {
  id: ProfileId;
  width: number;
  height: number;
  highQuality: boolean;
  shadows: boolean;
  cinematic: boolean;
};

export type BenchmarkReport = {
  project: string;
  benchmark: string;
  timestamp: string;
  profile: Profile;
  durationSeconds: number;
  targetFps: number;
  frameCount: number;
  warmupFrames: number;
  timingMethod: string;
  timingMs: {
    average: number;
    median: number;
    p95: number;
    p99: number;
    min: number;
    max: number;
    totalRender: number;
    wallClock: number;
    effectiveFps: number;
  };
  runtime: {
    userAgent: string;
    platform: string;
    webglVersion: string;
    renderer: string;
    vendor: string;
    maxTextureSize: number;
    peakJsHeapMb: number | null;
  };
  scene: {
    drawCalls: number;
    triangles: number;
    geometries: number;
    textures: number;
  };
  frameTimingsMs: number[];
  notes: string[];
};

// The filename must reflect the profile that was actually benchmarked,
// as recorded in the report, not the current UI selector value.
export function benchmarkJsonFilename(report: { profile: { id: ProfileId } }): string {
  return `gpx-cinematic-benchmark-${report.profile.id}.json`;
}
