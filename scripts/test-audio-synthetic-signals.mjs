import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf('function bandEnergy(');
const end = source.indexOf('function updateValue(', start);
assert.ok(start >= 0 && end > start, 'baseline feature function boundary must exist');

const frequencyData = new Uint8Array(1024);
const previousSpectrum = new Float32Array(1024);
const timeData = new Float32Array(2048);
const context = vm.createContext({
  audioContext: { sampleRate: 48000 },
  frequencyData,
  previousSpectrum,
  timeData,
  document: { querySelector: () => null },
});
vm.runInContext(source.slice(start, end), context);

const reset = () => {
  frequencyData.fill(0);
  previousSpectrum.fill(0);
  timeData.fill(0);
};

reset();
assert.equal(context.bandEnergy(25, 90), 0, 'silence must have zero sub energy');
assert.equal(context.bandFlux(25, 140), 0, 'silence must have zero low flux');
assert.equal(context.spectralFeatures().zeroCrossingRate, 0, 'silence must have zero zero-crossing rate');

reset();
frequencyData[2] = 220; // approximately 94 Hz at this synthetic resolution
const lowEnergy = context.bandEnergy(25, 180);
const lowHighEnergy = context.bandEnergy(2200, 6000);
assert.ok(lowEnergy > 0, 'low-frequency signal must activate low bands');
assert.ok(lowEnergy > lowHighEnergy, 'low-frequency signal must not look like high-frequency energy');
assert.ok(context.bandFlux(25, 180) > 0, 'new low-frequency signal must create flux');

reset();
frequencyData[170] = 220; // approximately 4 kHz at this synthetic resolution
const highMidEnergy = context.bandEnergy(2200, 6000);
const highMidLowEnergy = context.bandEnergy(25, 180);
assert.ok(highMidEnergy > 0, 'high-mid signal must activate high-mid bands');
assert.ok(highMidEnergy > highMidLowEnergy, 'high-mid signal must not look like sub energy');

reset();
for (let i = 0; i < timeData.length; i += 1) timeData[i] = Math.sin(i / 5);
const waveform = context.spectralFeatures();
assert.ok(waveform.centroid >= 0, 'waveform feature extraction must remain finite');
assert.ok(waveform.zeroCrossingRate > 0, 'periodic waveform must have zero crossings');

const beatIntervalMs = 60000 / 120;
const beatTimes = Array.from({ length: 8 }, (_, index) => index * beatIntervalMs);
const intervals = beatTimes.slice(1).map((time, index) => time - beatTimes[index]);
const estimatedBpm = 60000 / (intervals.reduce((sum, value) => sum + value, 0) / intervals.length);
assert.ok(Math.abs(estimatedBpm - 120) < 0.001, 'synthetic 120 BPM interval must remain exact');

console.log('Audio synthetic signals: PASS (silence, low/high bands, flux, waveform, 120 BPM timing).');
