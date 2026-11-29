import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const levelStart = source.indexOf('let lastRmsDb = -60;');
const levelEnd = source.indexOf('let analysisRecordingUntil', levelStart);
assert.ok(levelStart >= 0 && levelEnd > levelStart, 'automatic level control boundary must exist');
const block = source.slice(levelStart, levelEnd);

assert.match(block, /autoInputLevelButton\.addEventListener\('click'/, 'auto input level must have a user action');
assert.match(block, /Number\.isFinite\(lastRmsDb\)/, 'auto input level must require a valid RMS');
assert.match(block, /\(-18 - lastRmsDb\) \* 0\.65/, 'auto input level must target a usable RMS range');
assert.match(block, /Math\.max\(-12, Math\.min\(12,/, 'auto input correction must be bounded');
assert.match(block, /gainNode\.value = String\(/, 'auto input level must update the gain control');
assert.match(block, /gainNode\.dispatchEvent\(new Event\('input'/, 'auto input level must use the normal gain update path');
assert.match(block, /Gain \$\{gainNode\.value\} dB/, 'auto input level must report the new gain');

assert.match(block, /autoNoiseGateButton\.addEventListener\('click'/, 'auto noise gate must have a user action');
assert.match(block, /Number\.isFinite\(adaptiveFloor\) \|\| adaptiveFloor <= 0/, 'auto noise gate must require a calibrated floor');
assert.match(block, /20 \* Math\.log10\(adaptiveFloor\)/, 'auto noise gate must convert floor to dB');
assert.match(block, /Math\.max\(-80, Math\.min\(-20, floorDb \+ 6\)\)/, 'auto noise gate must stay in a safe dB range');
assert.match(block, /gateNode\.value = String\(/, 'auto noise gate must update the gate control');
assert.match(block, /gateNode\.dispatchEvent\(new Event\('input'/, 'auto noise gate must use the normal gate update path');
assert.match(block, /Gate \$\{gateNode\.value\} dB/, 'auto noise gate must report the new gate');

console.log('Audio auto-level contract: PASS (bounded gain correction, calibrated gate, normal UI updates).');
