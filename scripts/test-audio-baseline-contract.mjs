import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
assert.match(source, /getFloatTimeDomainData\(timeData\)/, 'baseline must read float time-domain data');
assert.match(source, /getByteFrequencyData\(frequencyData\)/, 'baseline must read byte frequency data');
assert.match(source, /updateValue\('energy'/, 'baseline must update control signal lanes');
assert.match(source, /updateStableEventValue\('kick'/, 'baseline must update event detection');
assert.match(source, /bpmNumberNode\)\?\.textContent|bpmNumberNode\.textContent/, 'baseline must update beat UI');

const start = source.indexOf('function bandEnergy(');
const end = source.indexOf('function updateValue(', start);
assert.ok(start >= 0 && end > start, 'baseline feature function boundary must exist');

const frequencyData = new Uint8Array(1024);
const previousSpectrum = new Float32Array(1024);
const timeData = new Float32Array(2048);
timeData[0] = -0.2;
timeData[1] = 0.2;
frequencyData[4] = 180;
frequencyData[40] = 120;

const context = vm.createContext({
  audioContext: { sampleRate: 48000 },
  frequencyData,
  previousSpectrum,
  timeData,
  document: { querySelector: () => null },
});
vm.runInContext(source.slice(start, end), context);

assert.ok(context.bandEnergy(25, 90) > 0, 'low band energy must detect a populated FFT bin');
assert.ok(context.bandFlux(25, 90) > 0, 'positive FFT change must produce flux');
assert.ok(context.spectralFeatures().centroid > 0, 'spectral centroid must detect a populated FFT bin');
assert.ok(context.spectralFeatures().zeroCrossingRate > 0, 'waveform zero crossing must be measurable');

console.log('Audio baseline contract: PASS (input readers, FFT bands, flux, waveform features, UI update paths).');
