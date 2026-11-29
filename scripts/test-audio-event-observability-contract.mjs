import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');

for (const name of ['kick', 'snare', 'clap', 'tom', 'hihat', 'drop']) {
  assert.match(source, new RegExp(`\\b${name}: Number\\(values\\.${name}\\.toFixed\\(4\\)\\)`), `recording must preserve ${name}`);
}
for (const name of ['rawKick', 'rawSnare', 'rawClap', 'rawTom', 'rawHihat']) {
  assert.match(source, new RegExp(`\\b${name}: Number\\(\\(values\\.${name} \\|\\| 0\\)\\.toFixed\\(4\\)\\)`), `recording must preserve ${name}`);
}

assert.match(source, /eventConfidence: values\.eventConfidence/, 'bridge must publish event confidence');
assert.match(source, /renderEventConfidence\(eventConfidence\)/, 'UI must render event confidence');
assert.match(source, /updateStableEventValue\('kick'/, 'kick lane must remain connected');
assert.match(source, /updateStableEventValue\('snare'/, 'snare lane must remain connected');
assert.match(source, /updateStableEventValue\('drop'/, 'drop lane must remain connected');
assert.match(source, /eventThresholds\.kick|eventThresholds\[name\]/, 'event thresholds must remain configurable');

console.log('Audio event observability contract: PASS (raw values, confidence, UI lanes, thresholds).');
