import assert from 'node:assert/strict';
import { scoreReferenceEvents, summarizeAnalysisSamples } from './audio-analysis-benchmark.mjs';

const samples = Array.from({ length: 11 }, (_, index) => ({
  t: index * 100,
  bpm: 120 + (index % 2 ? 0.4 : -0.4),
  tempoConfidence: 0.8,
  beat: Math.floor(index / 2),
  energy: index / 10,
  motion: 0.5,
  kick: index === 4 ? 0.9 : 0.1,
  drop: index === 8 ? 0.8 : 0
}));
const report = summarizeAnalysisSamples({ version: 2, samples, references: [{ type: 'kick', t: 400 }, { type: 'drop', t: 800 }, { type: 'snare', t: 700 }] });
assert.equal(report.samples, 11);
assert.equal(report.durationMs, 1000);
assert.equal(report.sampleRateHz, 10);
assert.equal(report.intervalMs.median, 100);
assert.equal(report.bpm.median, 119.6);
assert.equal(report.eventHits.kick, 1);
assert.equal(report.eventHits.drop, 1);
assert.equal(report.beatChanges, 5);
assert.equal(report.recommendedDetector, 'precise');
assert.equal(report.eventRateHz, 2);
assert.equal(report.references.matched, 2);
assert.equal(report.references.total, 3);
assert.equal(report.references.byType.kick.recall, 1);
assert.equal(report.eventQuality.byEvent.kick.tp, 1);
assert.equal(report.eventQuality.byEvent.kick.fp, 0);
assert.equal(report.eventQuality.byEvent.kick.fn, 0);
assert.equal(report.eventQuality.byEvent.drop.f1, 1);
assert.equal(report.eventQuality.totals.tp, 2);

const score = scoreReferenceEvents(
  [{ t: 100, kick: 0.9 }, { t: 200, kick: 0.8 }, { t: 900, kick: 0.9 }],
  [{ type: 'kick', t: 100 }, { type: 'kick', t: 210 }],
  { toleranceMs: 20 }
);
assert.deepEqual(score.byEvent.kick, { tp: 2, fp: 1, fn: 0, precision: 2 / 3, recall: 1, f1: 0.8 });
console.log('Audio analysis benchmark: PASS (sample rate, interval, BPM, confidence, beats, events).');
