import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../public/audio-analysis.html', import.meta.url), 'utf8');
const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');

for (const id of ['waveCanvas', 'spectrum', 'beatMeter', 'bpm', 'beatProgress', 'beatConfidence', 'phrase', 'rms', 'peak', 'lufs', 'clip', 'gain', 'gate', 'sensitivity', 'adaptive', 'attack', 'release', 'strobeSafe', 'analyzerStatus']) {
  assert.match(html, new RegExp(`id=["']${id}["']`), `audio UI must contain #${id}`);
}
for (const name of ['kick', 'snare', 'vocal', 'drop', 'energy', 'motion', 'brightness', 'pulse']) {
  assert.match(html, new RegExp(`data-signal=["']${name}["']`), `audio UI must contain ${name} lane`);
  assert.match(html, new RegExp(`data-value=["']${name}["']`), `audio UI must contain ${name} output`);
}
assert.match(html, /<canvas id="waveCanvas"/, 'waveform must be a canvas target');
assert.match(html, /id="spectrum" class="spectrum"/, 'FFT must have a spectrum target');
assert.match(html, /src="audio_analysis\.js"/, 'audio analysis module must be loaded by the page');

for (const selector of ['waveCanvas', 'spectrum', 'beatMeter', 'beatProgress', 'beatConfidence', 'phrase', 'rms', 'peak', 'lufs', 'clip']) {
  assert.match(source, new RegExp(`\\$\\('${selector}'\\)`), `runtime must resolve #${selector}`);
}
assert.match(source, /document\.querySelector\('\[data-signal="kick"\]'\)/, 'runtime must anchor event panel to the DOM');
assert.match(source, /function updateValue\(name, value\)/, 'runtime must update lane UI');
assert.match(source, /function resizeCanvas\(\)/, 'runtime must size the waveform canvas');
assert.match(source, /window\.addEventListener\('resize', resizeCanvas\)/, 'waveform must respond to layout resize');

console.log('Audio UI integrity contract: PASS (canvas, FFT, beat, lanes, controls, runtime selectors).');
