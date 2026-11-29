import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const readStart = source.indexOf('function readProfileFromControls()');
const readEnd = source.indexOf('function applyProfile(', readStart);
assert.ok(readStart >= 0 && readEnd > readStart, 'profile read boundary must exist');
const read = source.slice(readStart, readEnd);
for (const name of ['gain', 'gate', 'sensitivity', 'attack', 'release', 'strobeSafe', 'inputDeviceId', 'eventThresholds', 'mappingSettings']) {
  assert.match(read, new RegExp(`audioProfile\\.${name}`), `profile must persist ${name}`);
}
assert.match(read, /JSON\.parse\(JSON\.stringify\(audioProfile\)\)/, 'profile must be detached before storage/export');

const applyStart = source.indexOf('function applyProfile(');
const applyEnd = source.indexOf('const builtInAnalysisProfiles', applyStart);
assert.ok(applyStart >= 0 && applyEnd > applyStart, 'profile apply boundary must exist');
const apply = source.slice(applyStart, applyEnd);
for (const name of ['gain', 'gate', 'sensitivity', 'attack', 'release']) {
  assert.match(apply, new RegExp(`\\[?'${name}'`), `profile must restore ${name}`);
}
assert.match(apply, /profile\.strobeSafe/, 'profile must restore strobe safety');
assert.match(apply, /profile\.inputDeviceId/, 'profile must restore input device');
assert.match(apply, /profile\.mappingSettings/, 'profile must restore mapping settings');
assert.match(apply, /profile\.eventThresholds/, 'profile must restore event thresholds');
assert.match(apply, /clamp01\(value\)/, 'restored event thresholds must be bounded');

for (const name of ['Club \/ LED wall', 'Ambient \/ slow', 'Fast strobe-safe']) {
  assert.match(source, new RegExp(`'${name}'`), `${name} profile must remain available`);
}
assert.match(source, /localStorage\.setItem\(savedProfileKey, JSON\.stringify/, 'profile save must persist JSON');
assert.match(source, /JSON\.parse\(localStorage\.getItem\(savedProfileKey/, 'profile load must restore JSON');
assert.match(source, /type: 'application\/json'/, 'profile export must remain JSON');

console.log('Audio profile contract: PASS (controls, thresholds, mappings, device, presets, persistence, export).');
