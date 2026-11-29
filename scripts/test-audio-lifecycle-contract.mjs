import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const stopStart = source.indexOf('async function stopAudioAnalysis()');
const stopEnd = source.indexOf('async function switchAudioInput()', stopStart);
assert.ok(stopStart >= 0 && stopEnd > stopStart, 'stop function boundary must exist');
const stop = source.slice(stopStart, stopEnd);

assert.match(stop, /cancelAnimationFrame\(rafId\)/, 'stop must cancel the active paint loop');
assert.match(stop, /rafId = 0/, 'stop must clear the animation handle');
assert.match(stop, /stream\?\.getTracks\(\)\.forEach\(\(track\) => track\.stop\(\)\)/, 'stop must release microphone tracks');
assert.match(stop, /sourceNode\?\.disconnect\(\)/, 'stop must disconnect the source node');
assert.match(stop, /audioContext\.close\(\)/, 'stop must close the audio context');
for (const name of ['analyser', 'transientAnalyser', 'timeData', 'frequencyData', 'transientFrequencyData', 'previousSpectrum', 'previousTransientSpectrum']) {
  assert.match(stop, new RegExp(`${name} = null`), `stop must clear ${name}`);
}
assert.match(stop, /energyHistory\.length = 0/, 'stop must clear structure history');
assert.match(stop, /eventHistoryValues\.length = 0/, 'stop must clear event history values');
assert.match(stop, /eventHistoryColors\.length = 0/, 'stop must clear event history colors');
assert.match(stop, /Object\.assign\(signalState, \{ energy: 0, motion: 0, brightness: 0, pulse: 0/, 'stop must zero control state');
assert.match(stop, /lowFluxFloor = 0\.002/, 'stop must reset low flux floor');
assert.match(stop, /midFluxFloor = 0\.002/, 'stop must reset mid flux floor');
assert.match(stop, /highFluxFloor = 0\.002/, 'stop must reset high flux floor');
assert.match(stop, /\['energy', 'motion', 'brightness', 'pulse', 'kick', 'snare', 'clap', 'tom', 'hihat', 'vocal', 'drop'\]\.forEach\(\(name\) => updateValue\(name, 0\)\)/, 'stop must zero control and event lanes');
assert.match(stop, /renderBeat128\(\)/, 'stop must reset beat visualization');

const start = source.lastIndexOf('analyser = audioContext.createAnalyser()');
assert.ok(start >= 0, 'start must create a fresh analyser');
const startBlock = source.slice(start, start + 1800);
assert.match(startBlock, /timeData = new Float32Array\(analyser\.fftSize\)/, 'start must allocate fresh waveform data');
assert.match(startBlock, /frequencyData = new Uint8Array\(analyser\.frequencyBinCount\)/, 'start must allocate fresh FFT data');
assert.match(startBlock, /previousSpectrum = new Float32Array\(analyser\.frequencyBinCount\)/, 'start must reset FFT history');
assert.match(source.slice(start), /requestAnimationFrame\(paint\)/, 'start must resume graph rendering');

console.log('Audio lifecycle contract: PASS (stop cleanup, state reset, fresh analyser buffers, restart loop).');
