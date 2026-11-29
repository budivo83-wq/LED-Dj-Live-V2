import assert from 'node:assert/strict';
import { buildRegressionReport } from './audio-analysis-regression.mjs';

function makeCase(kickIndex, confidence = 0.8) {
  return {
    version: 2,
    samples: Array.from({ length: 11 }, (_, index) => ({
      t: index * 100,
      bpm: 120,
      tempoConfidence: confidence,
      beat: Math.floor(index / 2),
      energy: 0.5,
      motion: 0.4,
      kick: index === kickIndex ? 0.9 : 0,
      rawKick: index === kickIndex ? 0.9 : 0,
      snare: 0, clap: 0, tom: 0, hihat: 0, drop: 0,
    })),
    references: [{ type: 'kick', t: kickIndex * 100 }],
  };
}

const report = buildRegressionReport([
  { name: 'baseline.json', payload: makeCase(4, 0.8) },
  { name: 'candidate.json', payload: makeCase(5, 0.6) },
]);
assert.equal(report.baseline, 'baseline.json');
assert.equal(report.cases.length, 2);
assert.equal(report.comparisons[0].bpmDelta, 0);
assert.ok(Math.abs(report.comparisons[0].confidenceDelta + 0.2) < 1e-9);
assert.equal(report.comparisons[0].eventF1Delta, 0);
assert.equal(report.comparisons[0].recallDelta, 0);
assert.equal(report.comparisons[0].eventRateDelta, 0);

console.log('Audio analysis regression: PASS (multi-export baseline comparison and deltas).');
