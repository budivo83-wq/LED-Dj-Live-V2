import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
assert.match(source, /const calibrationStoragePrefix = 'leddj\.audioCalibration\.v1:'/, 'calibration storage must use a versioned namespace');
assert.match(source, /return `\$\{calibrationStoragePrefix\}\$\{selectedDeviceId \|\| 'default'\}`/, 'calibration must be scoped to the selected device');

const saveStart = source.indexOf('function saveInputCalibration()');
const loadEnd = source.indexOf('const recordAnalysisButton', saveStart);
assert.ok(saveStart >= 0 && loadEnd > saveStart, 'calibration storage boundary must exist');
const storage = source.slice(saveStart, loadEnd);
for (const name of ['adaptiveFloor', 'subEnergyFloor', 'lowMidEnergyFloor', 'midEnergyFloor', 'highMidEnergyFloor', 'lowFluxFloor', 'midFluxFloor', 'highFluxFloor']) {
  assert.match(storage, new RegExp(name), `calibration must persist ${name}`);
}
assert.match(storage, /localStorage\.setItem\(calibrationStorageKey\(\)/, 'calibration must save under the device key');
assert.match(storage, /JSON\.parse\(localStorage\.getItem\(calibrationStorageKey\(\)/, 'calibration must load under the device key');
assert.match(storage, /try \{[\s\S]*catch \{ return false; \}/, 'corrupt calibration must fail safely');

const resetStart = source.indexOf("resetCalibrationButton.addEventListener('click'");
const resetEnd = source.indexOf("calibrateButton.addEventListener", resetStart);
const reset = source.slice(resetStart, resetEnd);
assert.match(reset, /localStorage\.removeItem\(calibrationStorageKey\(\)\)/, 'reset must remove only the selected device calibration');
assert.match(reset, /adaptiveFloor = 0\.04/, 'reset must restore adaptive floor default');
assert.match(reset, /lowFluxFloor = 0\.002/, 'reset must restore flux floor default');
assert.match(reset, /Calibration reset/, 'reset must provide visible feedback');

console.log('Audio calibration storage contract: PASS (versioned per-device key, persisted floors, safe load, reset).');
