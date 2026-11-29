import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const qualityStart = source.indexOf("qualityControl.innerHTML");
const calibrationStart = source.indexOf('const calibrationStoragePrefix', qualityStart);
assert.ok(qualityStart >= 0 && calibrationStart > qualityStart, 'FFT quality control boundary must exist');
const quality = source.slice(qualityStart, calibrationStart);
for (const size of [2048, 4096, 8192]) assert.match(quality, new RegExp(`value="${size}"`), `FFT quality ${size} must remain selectable`);
assert.match(quality, /let analysisFftSize = 4096/, 'balanced FFT must remain the default');
assert.match(quality, /analysisFftSize = Number\(analysisQualityNode\.value\) \|\| 4096/, 'FFT selection must be numeric with a safe default');
assert.match(quality, /analyser\.fftSize = analysisFftSize/, 'quality changes must update the analyser');
assert.match(quality, /timeData = new Float32Array\(analyser\.fftSize\)/, 'quality changes must rebuild waveform buffer');
assert.match(quality, /frequencyData = new Uint8Array\(analyser\.frequencyBinCount\)/, 'quality changes must rebuild FFT buffer');
assert.match(quality, /previousSpectrum = new Float32Array\(analyser\.frequencyBinCount\)/, 'quality changes must reset spectrum history');

const start = source.indexOf('analyser = audioContext.createAnalyser()');
const end = source.indexOf('sourceNode = replayElement', start);
const graph = source.slice(start, end);
assert.match(graph, /analyser\.fftSize = analysisFftSize/, 'main analyser must use selected FFT size');
assert.match(graph, /analyser\.smoothingTimeConstant = 0\.28/, 'main analyser smoothing must remain stable');
assert.match(graph, /transientAnalyser\.fftSize = 1024/, 'transient analyser must use a fast FFT');
assert.match(graph, /transientAnalyser\.smoothingTimeConstant = 0\.08/, 'transient analyser must stay responsive');

const paintStart = source.indexOf('function paint(now)');
const paintEnd = source.indexOf("startButton.addEventListener('pointerdown'", paintStart);
const paint = source.slice(paintStart, paintEnd);
for (const range of ['25, 90', '90, 180', '160, 420', '420, 2200', '2200, 6000', '6000, 16000']) {
  assert.match(paint, new RegExp(`bandEnergy\\(${range.replace(', ', ', \\s*')}\\)`), `band ${range} must remain analyzed`);
}
assert.match(paint, /bandFlux\(25, 140\)/, 'sub transient flux range must remain analyzed');
assert.match(paint, /bandFlux\(140, 500\)/, 'low-mid transient flux range must remain analyzed');
assert.match(paint, /bandFlux\(1800, 7000\)/, 'high-mid transient flux range must remain analyzed');

console.log('Audio FFT config contract: PASS (quality modes, buffer rebuild, dual analysers, analysis ranges).');
