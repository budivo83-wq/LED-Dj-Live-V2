import fs from 'node:fs';
import path from 'node:path';

const outputDirectory = process.argv[2] || path.resolve('tmp/audio-fixtures');
const sampleRate = 48000;
const durationSeconds = 4;
const samples = sampleRate * durationSeconds;
const data = new Float32Array(samples);
const markers = [];

function addTone(timeMs, frequency, amplitude, durationMs, type) {
  const start = Math.floor(timeMs / 1000 * sampleRate);
  const length = Math.floor(durationMs / 1000 * sampleRate);
  for (let i = 0; i < length && start + i < data.length; i += 1) {
    const progress = i / Math.max(1, length);
    const envelope = Math.exp(-progress * 8);
    data[start + i] += Math.sin(2 * Math.PI * frequency * i / sampleRate) * amplitude * envelope;
  }
  markers.push({ type, t: timeMs });
}

function addNoise(timeMs, amplitude, durationMs, type, seed = 1) {
  const start = Math.floor(timeMs / 1000 * sampleRate);
  const length = Math.floor(durationMs / 1000 * sampleRate);
  let state = seed >>> 0;
  for (let i = 0; i < length && start + i < data.length; i += 1) {
    state = (1664525 * state + 1013904223) >>> 0;
    const random = (state / 0xffffffff) * 2 - 1;
    const progress = i / Math.max(1, length);
    data[start + i] += random * amplitude * Math.exp(-progress * 12);
  }
  markers.push({ type, t: timeMs });
}

for (const timeMs of [500, 1000, 1500, 2000, 2500, 3000]) addTone(timeMs, 65, 0.82, 130, 'kick');
for (const timeMs of [750, 1250, 1750, 2250, 2750, 3250]) addNoise(timeMs, 0.55, 100, 'snare', timeMs);
for (const timeMs of [1250, 3250]) addNoise(timeMs, 0.45, 70, 'clap', timeMs + 7);
for (const timeMs of [250, 750, 1250, 1750, 2250, 2750, 3250, 3750]) addNoise(timeMs, 0.2, 35, 'hihat', timeMs + 13);
markers.push({ type: 'drop', t: 2000 });

for (let i = 0; i < data.length; i += 1) data[i] = Math.max(-1, Math.min(1, data[i]));
const bytes = Buffer.alloc(44 + data.length * 2);
bytes.write('RIFF', 0); bytes.writeUInt32LE(36 + data.length * 2, 4); bytes.write('WAVE', 8);
bytes.write('fmt ', 12); bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
bytes.writeUInt32LE(sampleRate, 24); bytes.writeUInt32LE(sampleRate * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
bytes.write('data', 36); bytes.writeUInt32LE(data.length * 2, 40);
for (let i = 0; i < data.length; i += 1) bytes.writeInt16LE(Math.round(data[i] * 32767), 44 + i * 2);

fs.mkdirSync(outputDirectory, { recursive: true });
fs.writeFileSync(path.join(outputDirectory, 'event-pattern.wav'), bytes);
fs.writeFileSync(path.join(outputDirectory, 'event-pattern.references.json'), JSON.stringify({ version: 2, fixture: 'event-pattern', sampleRate, durationSeconds, references: markers }, null, 2));
console.log(`Generated ${path.join(outputDirectory, 'event-pattern.wav')}`);
console.log(`Generated ${path.join(outputDirectory, 'event-pattern.references.json')}`);
