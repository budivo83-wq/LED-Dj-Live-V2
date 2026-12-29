import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  audioReactiveParams,
  setAudioReactiveSnapshot
} from '../public/runtime/audio_reactive_state.js';

const iterations = Math.max(1000, Number(process.argv[2] || 20000));
globalThis.leddjAudioControlConfig = {
  profile: 'beat',
  audioReactiveEnabled: true,
  globalGain: 0.9,
  allowSpeed: true,
  allowMaster: true
};
setAudioReactiveSnapshot({
  enabled: true,
  at: Date.now(),
  values: {
    bass: 0.72, mid: 0.58, treble: 0.64, energy: 0.68,
    beatPulse: 0.82, onset: 0.56, impact: 0.74, groove: 0.61,
    beatPhase: 0.25, barPhase: 0.5, downbeat: 0.4
  }
});

const params = new Float32Array([0.3, 0.4, 0.5, 0.6]);
const samples = [];
for (let index = 0; index < iterations; index += 1) {
  params[0] = (index % 1000) / 1000;
  const started = performance.now();
  const result = audioReactiveParams(index % 2 ? 'Bass Pressure' : 'Rhythm Ribbons', params);
  samples.push(performance.now() - started);
  assert.equal(result.length, 4);
}

samples.sort((a, b) => a - b);
const percentile = (value) => samples[Math.min(samples.length - 1, Math.floor(samples.length * value))];
const totalMs = samples.reduce((sum, value) => sum + value, 0);
const report = {
  iterations,
  averageMs: totalMs / samples.length,
  p50Ms: percentile(0.5),
  p95Ms: percentile(0.95),
  maxMs: samples.at(-1),
  scope: 'audioReactiveParams only; no browser, GPU driver, microphone or LED transport'
};
assert.ok(Number.isFinite(report.averageMs));
assert.ok(Number.isFinite(report.p95Ms));
console.log(JSON.stringify(report, null, 2));
