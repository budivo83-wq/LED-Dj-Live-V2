import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf('function compareDetectorProfiles(');
const end = source.indexOf('function registerBeat(', start);
assert.ok(start >= 0 && end > start, 'validation helper boundary must exist');
const context = vm.createContext({ eventThresholds: { kick: 0.22, snare: 0.24, clap: 0.26, tom: 0.28, hihat: 0.25 } });
vm.runInContext(source.slice(start, end), context);

const samples = Array.from({ length: 30 }, (_, index) => ({
  t: index * 100,
  rawKick: index % 3 === 0 ? 0.9 : 0.05,
  rawSnare: index % 5 === 0 ? 0.8 : 0.04,
  rawClap: index % 7 === 0 ? 0.7 : 0.03,
  rawTom: index % 6 === 0 ? 0.65 : 0.02,
  rawHihat: index % 2 === 0 ? 0.55 : 0.02,
  kick: index % 3 === 0 ? 0.9 : 0,
  snare: index % 5 === 0 ? 0.8 : 0,
  drop: index === 15 ? 0.9 : 0,
}));
const comparison = context.compareDetectorProfiles(samples);
assert.match(comparison, /^Detector A\/B · Stable:/, 'detector comparison must return a readable report');
assert.match(comparison, /Balanced:/, 'comparison must include balanced profile');
assert.match(comparison, /Precise:/, 'comparison must include precise profile');

const recommendation = context.recommendDetectorProfile(samples);
assert.ok(['stable', 'balanced', 'precise'].includes(recommendation.mode), 'recommendation must return a known detector mode');
assert.match(recommendation.reason, /events\/s/, 'recommendation must explain event density');

const validation = context.validateReferenceMarkers(samples, [
  { type: 'kick', t: 0 },
  { type: 'snare', t: 500 },
  { type: 'drop', t: 1500 },
]);
assert.match(validation, /^Validation · recall /, 'marker validation must return recall');
assert.match(validation, /kick P\d+ R\d+ F1\d+ FP\/min \d+\.\d+/, 'marker validation must report kick metrics');
assert.match(validation, /snare P\d+ R\d+ F1\d+ FP\/min \d+\.\d+/, 'marker validation must report snare metrics');
assert.match(validation, /drop P\d+ R\d+ F1\d+ FP\/min \d+\.\d+/, 'marker validation must report drop metrics');
assert.equal(context.validateReferenceMarkers([], []), '', 'empty marker validation must be safe');

console.log('Audio validation contract: PASS (A/B comparison, detector recommendation, marker recall).');
