import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../src/benchmark-report.js';
test('reports nearest-rank P95 and mean from frame durations', () => {
  assert.deepEqual(summarize([1, 2, 3, 4]), { average: 2.5, p95: 4 });
});
import { compareReports } from '../src/benchmark-report.js';
test('compares matching runs and leaves absent machines unmeasured', () => {
  const run = { protocol:'fixed-v1', config:{width:1280}, scenes:{m0:{frameTimingsMs:[2,4]}, reconstructed:{frameTimingsMs:[4,6]}} };
  assert.equal(compareReports([run]).machines[1].status, 'unmeasured');
  assert.equal(compareReports([run]).machines[0].scenes.reconstructed.average, 5);
});
test('groups repeat runs by machine and rejects incompatible configurations', () => {
  const run = {protocol:'fixed-v1', machine:'A', config:{width:1280}, scenes:{m0:{frameTimingsMs:[2]}, reconstructed:{frameTimingsMs:[4]}}};
  const result = compareReports([run, run, {...run, machine:'B'}]);
  assert.equal(result.machines[0].runs.length, 2);
  assert.equal(result.machines[1].runs.length, 1);
  assert.throws(() => compareReports([run, {...run, config:{width:1920}}]), /Configurations differ/);
});
