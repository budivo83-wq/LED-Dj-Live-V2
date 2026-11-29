import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const fixtureDirectory = path.resolve('tmp/audio-fixtures');
const wavPath = path.join(fixtureDirectory, 'event-pattern.wav');
const referencesPath = path.join(fixtureDirectory, 'event-pattern.references.json');
assert.ok(fs.existsSync(wavPath), 'event-pattern.wav must exist; run generate:audio-fixtures first');
assert.ok(fs.existsSync(referencesPath), 'event-pattern references must exist; run generate:audio-fixtures first');

const wav = fs.readFileSync(wavPath);
assert.equal(wav.toString('ascii', 0, 4), 'RIFF', 'fixture must use RIFF container');
assert.equal(wav.toString('ascii', 8, 12), 'WAVE', 'fixture must use WAVE format');
assert.equal(wav.toString('ascii', 36, 40), 'data', 'fixture must contain a PCM data chunk');
assert.equal(wav.readUInt16LE(20), 1, 'fixture must use PCM encoding');
assert.equal(wav.readUInt16LE(22), 1, 'fixture must be mono for deterministic analysis');
assert.equal(wav.readUInt32LE(24), 48000, 'fixture sample rate must be 48 kHz');
assert.equal(wav.readUInt16LE(34), 16, 'fixture must use 16-bit samples');
assert.ok(wav.readUInt32LE(40) > 48000, 'fixture must contain multiple seconds of audio');

const references = JSON.parse(fs.readFileSync(referencesPath, 'utf8'));
assert.equal(references.version, 2);
assert.equal(references.sampleRate, 48000);
assert.equal(references.durationSeconds, 4);
for (const type of ['kick', 'snare', 'clap', 'hihat', 'drop']) {
  assert.ok(references.references.some((marker) => marker.type === type), `${type} reference must exist`);
}
assert.ok(references.references.every((marker) => marker.t >= 0 && marker.t <= 4000), 'markers must remain inside the fixture');

console.log('Audio fixture contract: PASS (PCM WAV header, 48 kHz mono source, marker coverage and bounds).');
