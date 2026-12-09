import assert from 'node:assert/strict';
import { summarizeOutputBurnIn } from '../src/output/burnin_metrics.js';

const report = summarizeOutputBurnIn([
  { output: 1, ok: true, t: 0, frameId: 1 },
  { output: 2, ok: true, t: 10, frameId: 1 },
  { output: 3, ok: false, t: 20, frameId: 1 },
  { output: 4, ok: true, t: 30, frameId: 1 },
  { output: 1, ok: true, t: 40, frameId: 2 },
  { output: 1, ok: true, t: 40, frameId: 2 },
  { output: 2, ok: true, t: 35, frameId: 2 }
], { expectedDurationSec: 60, expectedMinSamples: 16 });

assert.equal(report.sampleCount, 7);
assert.equal(report.okSamples, 6);
assert.equal(report.failSamples, 1);
assert.equal(report.timestampOrderViolations, 1);
assert.equal(report.duplicateSamples, 1);
assert.equal(report.outputs[2].errors, 1);
assert.equal(report.outputCoverage, 1);
assert.equal(report.intervalMs.median, 10);
assert.equal(report.expectedDurationSec, 60);
assert.equal(report.expectedMinSamples, 16);

console.log('Output burn-in metrics: PASS (timing, coverage, errors and duplicates).');
