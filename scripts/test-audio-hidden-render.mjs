import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}
let hiddenByButton = false;
const document = { hidden: false, body: { classList: { contains: () => hiddenByButton } } };
const calls = [];
const context = vm.createContext({ document,
  waveCanvas: { clientWidth: 100, clientHeight: 40 },
  wave: Object.fromEntries(['fillRect', 'beginPath', 'moveTo', 'lineTo', 'stroke'].map(name => [name, (...args) => calls.push([name, ...args])])),
  timeData: new Float32Array([0, 0.5, -0.5, 1]),
  waveformWidth: 0, waveformSampleCount: 0, waveformXScale: 0,
  tempoConfidence: 0.8, downbeatConfidence: 0.5, phraseLockConfidence: 0,
  clamp01: value => Math.max(0, Math.min(1, value))
});
vm.runInContext(section('function isAudioUiVisible()', 'const bpmNode'), context);
vm.runInContext(section('function renderAudioWaveform()', "startButton.addEventListener('pointerdown'"), context);
vm.runInContext(section('function renderAudioMeters(', 'function renderAudioWaveform()'), context);
vm.runInContext(section('function renderBeat128(', 'function updateStructure('), context);
context.renderAudioWaveform();
assert.equal(calls.filter(([name]) => name === 'lineTo').length, 3);
assert.equal(calls.at(-1)[0], 'stroke');
const samples = Array.from(context.timeData);
for (const reason of ['button', 'document']) {
  hiddenByButton = reason === 'button';
  document.hidden = reason === 'document';
  calls.length = 0;
  // Missing meter DOM dependencies intentionally throw if a hidden renderer
  // reaches its body. Waveform must not even read layout while hidden.
  const canvas = context.waveCanvas;
  context.waveCanvas = new Proxy({}, { get() { throw Error('hidden layout read'); } });
  context.renderAudioWaveform();
  context.renderAudioMeters();
  context.renderBeat128();
  assert.equal(calls.length, 0);
  assert.equal(context.phraseLockConfidence, 0.8 * 0.58 + 0.5 * 0.42);
  assert.deepEqual(Array.from(context.timeData), samples);
  context.waveCanvas = canvas;
}
hiddenByButton = false;
document.hidden = false;
context.timeData[0] = 0.75;
context.renderAudioWaveform();
assert.deepEqual(calls.find(([name]) => name === 'moveTo'), ['moveTo', 0, 20 - 0.75 * 40 * 0.42]);

// Hidden mapping must still smooth and publish while leaving UI untouched.
hiddenByButton = true;
const published = [];
Object.assign(context, {
  mappingSignals: ['energy'], audioProfile: { mappings: { energy: 'Energy' } },
  mappingSettings: { energy: { curve: { value: 'linear' }, min: { value: 0 }, max: { value: 1 }, smoothing: { value: 0 },
    output: { set textContent(value) { throw Error('hidden mapping DOM write'); } } } },
  mappedSmoothingState: {}, audioBridgeMaxOutput: 1, window: {},
  smooth: (a, b, t) => a + (b - a) * t,
  publishAudioBridge: (...args) => published.push(args)
});
vm.runInContext(section('function applyMappings(', 'function recordAnalysisSample('), context);
context.applyMappings(100, { energy: 0.7 }, { bpm: 128 });
assert.equal(context.window.leddjMappedAudioState.Energy, 0.7);
assert.equal(published.length, 1);
assert.equal(published[0][3].bpm, 128);
console.log('Audio hidden render: PASS (no waveform/layout/meter writes, phrase state and mapping continue, current waveform on show).');
