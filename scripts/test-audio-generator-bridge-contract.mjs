import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');

assert.match(source, /window\.leddjAudioAnalysisState\s*=\s*Object\.freeze/, 'audio state must remain published for Generator consumers');
for (const name of ['energy', 'motion', 'brightness', 'pulse']) {
  assert.match(source, new RegExp(`\\b${name}: signalState\\.${name}`), `bridge must preserve ${name}`);
}
for (const name of ['kick', 'snare', 'clap', 'tom', 'hihat', 'vocal', 'drop']) {
  assert.match(source, new RegExp(`\\b${name}: values\\.${name}`), `bridge must preserve ${name}`);
}
assert.match(source, /function applyMappings\(/, 'audio mapping must remain available');
assert.match(source, /audioBridgeChannel/, 'audio bridge must remain available');
assert.match(source, /type: 'audio-analysis-bridge'/, 'bridge payload type must remain stable');
assert.match(source, /mappingPreset/, 'bridge must preserve mapping preset');
assert.match(source, /audioBridgeMaxOutput/, 'bridge must preserve master output limit');
assert.match(source, /strobeSafe/, 'profiles must retain the strobe-safety setting');
assert.match(source, /'Fast strobe-safe'/, 'fast strobe-safe profile must remain available');
assert.match(source, /Math\.min\(audioBridgeMaxOutput,/, 'mapped bridge output must remain capped');
assert.match(source, /publishAudioBridge\(now, mapped(?:,|\))/, 'mapped values must be published');

console.log('Audio Generator bridge contract: PASS (legacy state, mappings, bridge, preset, output safety).');
