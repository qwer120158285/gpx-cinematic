export function estimate(stages, frames, targetFrames) {
  if (!(frames > 0) || !(targetFrames > 0)) throw new Error('Invalid frame count');
  const values = ['render','readback','encoding','disk'].map(k => stages[k]);
  const known = values.every(v => Number.isFinite(v) && v >= 0);
  return { totalMs: known ? values.reduce((a,b) => a+b, 0) * targetFrames / frames : null,
    measuredStagesMs: Object.fromEntries(['render','readback','encoding','disk'].map(k => [k, stages[k] ?? null])),
    targetFrames, sampleFrames: frames, assumption: 'Linear serial scaling; excludes setup and overlap' };
}
