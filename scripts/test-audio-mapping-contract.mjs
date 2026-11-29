import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const targets = ['None', 'Generator energy', 'Layer motion', 'Palette brightness', 'Beat pulse', 'Flash intensity', 'Scene transition', 'Master intensity'];
for (const target of targets) assert.match(source, new RegExp(`'${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`), `mapping target ${target} must remain available`);
for (const curve of ['linear', 'smoothstep', 'exponential', 'pulse']) assert.match(source, new RegExp(`'${curve}'`), `mapping curve ${curve} must remain available`);

const mappingStart = source.indexOf('function applyMappings(');
const mappingEnd = source.indexOf('function recordAnalysisSample(', mappingStart);
assert.ok(mappingStart >= 0 && mappingEnd > mappingStart, 'mapping function boundary must exist');
const mapping = source.slice(mappingStart, mappingEnd);
assert.match(mapping, /clamp01\(signals\[signal\] \|\| 0\)/, 'mapping input must be normalized');
assert.match(mapping, /source \* source \* \(3 - 2 \* source\)/, 'smoothstep curve must remain available');
assert.match(mapping, /source \*\* 2/, 'exponential curve must remain available');
assert.match(mapping, /source > 0\.55 \? 1 : 0/, 'pulse curve must remain available');
assert.match(mapping, /const min = clamp01/, 'mapping minimum must be bounded');
assert.match(mapping, /const max = clamp01/, 'mapping maximum must be bounded');
assert.match(mapping, /Math\.max\(min, max\)/, 'mapping must handle reversed min/max safely');
assert.match(mapping, /Math\.min\(audioBridgeMaxOutput,/, 'mapping must respect the bridge limiter');
assert.match(mapping, /mappedSmoothingState/, 'mapping must retain smoothing state');
assert.match(mapping, /window\.leddjMappedAudioState = Object\.freeze/, 'mapping state must be published immutably');

for (const preset of ['beat', 'ambient', 'wall', 'minimal']) assert.match(source, new RegExp(`${preset}: \\{`), `${preset} mapping preset must remain available`);
assert.match(source, /mappingPresetNode\.addEventListener\('change'/, 'mapping preset changes must be handled');
assert.match(source, /syncMappingControls\(\)/, 'mapping controls must synchronize with the selected preset');

console.log('Audio mapping contract: PASS (targets, curves, bounds, smoothing, presets, immutable state).');
