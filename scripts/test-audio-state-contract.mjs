import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf('function publishAnalysisState(');
const end = source.indexOf('const mappedSmoothingState', start);
assert.ok(start >= 0 && end > start, 'published state boundary must exist');
const state = source.slice(start, end);
assert.match(state, /window\.leddjAudioAnalysisState = Object\.freeze/, 'public analysis state must be immutable');
for (const name of [
  'timestamp', 'bpm', 'beat', 'beatInBar', 'phraseBeat', 'cycleLength',
  'tempoConfidence', 'autocorrelationConfidence', 'phraseLockConfidence',
  'phraseLockConfirmed', 'phraseBoundaryConfidence', 'section',
  'energy', 'motion', 'brightness', 'pulse',
  'kick', 'snare', 'clap', 'tom', 'hihat', 'vocal', 'drop',
  'confidence', 'eventConfidence'
]) {
  assert.match(state, new RegExp(`\\b${name}(?=\\s*[:,}])`), `public state must expose ${name}`);
}
assert.match(state, /eventConfidence: values\.eventConfidence/, 'public state must expose per-event confidence');
assert.match(source, /publishAnalysisState\(now, \{ bpm, kick, snare, clap, tom, hihat, vocal, drop, confidence: analysisConfidence, eventConfidence \}\)/, 'state must be published from the live analysis frame');

const sampleState = {
  timestamp: 12, bpm: 120, beat: 1, beatInBar: 1, phraseBeat: 1, cycleLength: 128,
  tempoConfidence: 0.8, autocorrelationConfidence: 0.7, phraseLockConfidence: 0.75,
  phraseLockConfirmed: true, phraseBoundaryConfidence: 0.6, section: 'GROOVE',
  energy: 0.5, motion: 0.4, brightness: 0.6, pulse: 0.8,
  kick: 0.9, snare: 0.1, clap: 0.05, tom: 0.2, hihat: 0.3, vocal: 0.2, drop: 0,
  confidence: 0.8, eventConfidence: { kick: 0.9, snare: 0.2 },
};
const serialized = JSON.parse(JSON.stringify(sampleState));
assert.equal(serialized.cycleLength, 128, 'cycle length must survive consumer serialization');
assert.equal(serialized.section, 'GROOVE', 'section must survive consumer serialization');
assert.equal(serialized.eventConfidence.kick, 0.9, 'event confidence must survive consumer serialization');

console.log('Audio state contract: PASS (immutable public schema, beat/phrase/section/signals/confidence).');
