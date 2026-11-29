import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const directory = path.resolve('tmp/audio-fixtures');
const wav = fs.readFileSync(path.join(directory, 'event-pattern.wav'));
const sampleRate = wav.readUInt32LE(24);
const dataOffset = 44;
const sampleCount = wav.readUInt32LE(40) / 2;
const sampleAt = (index) => wav.readInt16LE(dataOffset + index * 2) / 32768;

function windowStats(timeMs, widthMs = 80) {
  const start = Math.max(0, Math.floor((timeMs - widthMs / 2) / 1000 * sampleRate));
  const end = Math.min(sampleCount, Math.ceil((timeMs + widthMs / 2) / 1000 * sampleRate));
  let sum = 0;
  let peak = 0;
  for (let index = start; index < end; index += 1) {
    const value = sampleAt(index);
    sum += value * value;
    peak = Math.max(peak, Math.abs(value));
  }
  return { rms: Math.sqrt(sum / Math.max(1, end - start)), peak };
}

const quiet = windowStats(100);
const kick = windowStats(500);
const snare = windowStats(750);
const drop = windowStats(2000);
assert.ok(quiet.rms < 0.01, `quiet section must stay quiet, got ${quiet.rms}`);
assert.ok(kick.rms > quiet.rms * 8 && kick.peak > 0.3, 'kick window must contain measurable low-frequency energy');
assert.ok(snare.rms > quiet.rms * 8 && snare.peak > 0.2, 'snare window must contain measurable transient energy');
assert.ok(drop.rms > quiet.rms * 8, 'drop marker window must contain measurable signal');
assert.ok(kick.peak <= 1 && snare.peak <= 1 && drop.peak <= 1, 'fixture must not clip');

console.log('Audio fixture signal contract: PASS (quiet floor, kick/snare/drop energy, peak safety).');
