import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
assert.match(source, /getFloatTimeDomainData\(timeData\)/, 'baseline must read float time-domain data');
assert.match(source, /getByteFrequencyData\(frequencyData\)/, 'baseline must read byte frequency data');
assert.match(source, /updateValue\('energy'/, 'baseline must update control signal lanes');
assert.match(source, /updateStableEventValue\('kick'/, 'baseline must update event detection');
assert.match(source, /bpmNumberNode\)\?\.textContent|bpmNumberNode\.textContent/, 'baseline must update beat UI');

const start = source.indexOf('function ensureBandRanges(');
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
  bandRanges: {
    sub: [0, 0], low: [0, 0], lowMid: [0, 0], mid: [0, 0], highMid: [0, 0], high: [0, 0],
    subFlux: [0, 0], lowMidFlux: [0, 0], highMidFlux: [0, 0], vocal: [0, 0]
  },
  bandRangeSampleRate: 0,
  bandRangeLength: 0,
  spectrumFrequencyScale: null,
  document: { querySelector: () => null },
});
vm.runInContext(source.slice(start, end), context);
context.ensureBandRanges();

assert.ok(context.bandEnergy(context.bandRanges.sub) > 0, 'low band energy must detect a populated FFT bin');
assert.ok(context.bandFlux(context.bandRanges.subFlux) > 0, 'positive FFT change must produce flux');
assert.ok(context.spectralFeatures().centroid > 0, 'spectral centroid must detect a populated FFT bin');
assert.ok(context.spectralFeatures().zeroCrossingRate > 0, 'waveform zero crossing must be measurable');

// Exercise the real cache builder, including changes within the same session.
const cacheStart = source.indexOf('function rebuildSpectrumBinIndexes(');
const cacheEnd = source.indexOf('const beatMeter =', cacheStart);
assert.ok(cacheStart >= 0 && cacheEnd > cacheStart);
context.spectrumBars = new Array(32);
context.spectrumBinIndexes = [];
vm.runInContext(source.slice(cacheStart, cacheEnd), context);
const bands = {
  sub: [35, 140], low: [140, 220], lowMid: [220, 500], mid: [500, 1500],
  highMid: [1500, 8000], high: [8000, 16000], subFlux: [35, 160],
  lowMidFlux: [160, 600], highMidFlux: [1500, 9000], vocal: [300, 3000]
};
let configurations = 0;
for (const sampleRate of [44100, 48000, 96000, 32000, 48000]) {
  for (const fftSize of [2048, 4096, 8192, 2048]) {
    const length = fftSize / 2;
    context.audioContext.sampleRate = sampleRate;
    context.frequencyData = Uint8Array.from({ length }, (_, i) => (i * 73 + 19) % 256);
    context.previousSpectrum = Float32Array.from({ length }, (_, i) => (i % 17) / 17);
    context.ensureBandRanges();
    const cachedSub = context.bandRanges.sub;
    context.ensureBandRanges();
    assert.equal(context.bandRanges.sub, cachedSub, 'unchanged FFT must reuse ranges');
    context.rebuildSpectrumBinIndexes();
    for (let i = 0; i < 32; i += 1) assert.equal(context.spectrumBinIndexes[i], Math.floor(i * length / 32));
    for (const [name, [lowHz, highHz]] of Object.entries(bands)) {
      const low = Math.max(name === 'vocal' ? 1 : 0, Math.floor(lowHz / (sampleRate / 2) * length));
      const high = Math.min(length - 1, Math.ceil(highHz / (sampleRate / 2) * length));
      assert.deepEqual(Array.from(context.bandRanges[name]), [low, high]);
      let sum = 0;
      let flux = 0;
      for (let i = low; i <= high; i += 1) {
        sum += context.frequencyData[i] / 255;
        flux += Math.max(0, context.frequencyData[i] / 255 - context.previousSpectrum[i]);
      }
      assert.equal(context.bandEnergy(context.bandRanges[name]), sum / Math.max(1, high - low + 1));
      assert.equal(context.bandFlux(context.bandRanges[name]), flux / Math.max(1, high - low + 1));
    }
    const cachedCentroid = context.spectralFeatures().centroid;
    context.spectrumFrequencyScale = null;
    const referenceCentroid = context.spectralFeatures().centroid;
    assert.ok(Math.abs(cachedCentroid - referenceCentroid) < 0.001, 'cached centroid must match within 0.001 Hz');
    configurations += 1;
  }
}
console.log(`Audio FFT cache: PASS (${configurations} configurations and in-session changes).`);

console.log('Audio baseline contract: PASS (input readers, FFT bands, flux, waveform features, UI update paths).');
