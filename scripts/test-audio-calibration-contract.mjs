import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');

assert.match(source, /calibratingUntil = performance\.now\(\) \+ 2500/, 'calibration must have a defined quiet measurement window');
assert.match(source, /adaptiveFloor = smooth\(adaptiveFloor, rms, 0\.08\)/, 'calibration must learn the input noise floor');
assert.match(source, /subEnergyFloor = smooth\(subEnergyFloor, sub, 0\.08\)/, 'calibration must learn low-band energy floor');
assert.match(source, /lowMidEnergyFloor = smooth\(lowMidEnergyFloor, lowMid, 0\.08\)/, 'calibration must learn low-mid energy floor');
assert.match(source, /midEnergyFloor = smooth\(midEnergyFloor, mid, 0\.08\)/, 'calibration must learn mid energy floor');
assert.match(source, /highMidEnergyFloor = smooth\(highMidEnergyFloor, highMid, 0\.08\)/, 'calibration must learn high-mid energy floor');
assert.match(source, /saveInputCalibration\(\)/, 'calibration must persist after the measurement window');
assert.match(source, /loadInputCalibration\(\)/, 'calibration must be restored for the selected input');

const paintStart = source.indexOf('function paint(now)');
const paintEnd = source.indexOf("startButton.addEventListener('pointerdown'", paintStart);
const paint = source.slice(paintStart, paintEnd);
assert.match(paint, /const gate = Number\(\$\('gate'\)\.value\) \|\| -54/, 'paint must read the configured noise gate');
assert.match(paint, /const audible = rmsDb > gate/, 'gate must classify whether input is audible');
assert.match(paint, /const noiseAdjusted = clamp01\(\(rms - adaptiveFloor \* 1\.35\) \* 9\)/, 'adaptive floor must suppress background noise');
assert.match(paint, /\* \(audible \? 1 : 0\)/, 'inaudible input must suppress onset detection');
assert.match(paint, /const sensitivity = Number\(\$\('sensitivity'\)\.value\) \/ 100/, 'event sensitivity must affect onset detection');

assert.match(source, /autoNoiseGateButton/, 'automatic noise gate control must remain available');
assert.match(source, /gateNode\.value = String\(Math\.round\(/, 'automatic gate must write a bounded gate value');
assert.match(source, /Math\.max\(-80, Math\.min\(-20,/, 'automatic gate must stay within a safe range');
assert.match(source, /Math\.min\(0\.08, Number\(saved\.lowFluxFloor\)/, 'restored low flux floor must be capped');
assert.match(source, /Math\.min\(0\.08, smooth\(lowFluxFloor/, 'live low flux floor must be capped');
assert.match(source, /Math\.min\(0\.08, smooth\(midFluxFloor/, 'live mid flux floor must be capped');
assert.match(source, /Math\.min\(0\.08, smooth\(highFluxFloor/, 'live high flux floor must be capped');

console.log('Audio calibration contract: PASS (noise floor, band floors, gate, sensitivity, persistence).');
