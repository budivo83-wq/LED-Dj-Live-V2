import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');

const paintStart = source.indexOf('function paint(now)');
const paintEnd = source.indexOf("startButton.addEventListener('pointerdown'", paintStart);
assert.ok(paintStart >= 0 && paintEnd > paintStart, 'paint function boundary must exist');
const paint = source.slice(paintStart, paintEnd);

assert.match(paint, /requestAnimationFrame\(paint\)/, 'paint must keep the animation loop alive');
assert.match(paint, /getFloatTimeDomainData\(timeData\)/, 'paint must refresh waveform samples');
assert.match(paint, /getByteFrequencyData\(frequencyData\)/, 'paint must refresh FFT samples');
assert.match(paint, /wave\.fillRect\(0, 0, width, height\)/, 'paint must clear/redraw the waveform canvas');
assert.match(paint, /wave\.beginPath\(\)/, 'paint must draw the waveform path');
assert.match(paint, /wave\.stroke\(\)/, 'paint must commit the waveform path');
assert.match(paint, /spectrumBars|spectrum\.children/, 'paint must update frequency bars');
assert.match(paint, /updateValue\('energy'/, 'paint must keep control lanes fed');
assert.match(paint, /updateStableEventValue\('kick'/, 'paint must keep event lanes fed');

const start = source.lastIndexOf("cancelAnimationFrame(rafId);");
assert.ok(start >= 0, 'audio start must cancel stale animation frame');
assert.match(source.slice(start, start + 120), /requestAnimationFrame\(paint\)/, 'audio start must schedule graph rendering');

console.log('Audio graph render contract: PASS (waveform, FFT bars, RAF loop, signal lanes).');
