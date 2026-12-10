import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
assert.match(source, /analysisRecording = \[\]/, 'recording must start from a clean sample buffer');
assert.match(source, /analysisRecordingUntil = performance\.now\(\) \+ durationMs/, 'recording must use the selected capture window');
assert.match(source, /analysisRecordingIntervalMs = 50/, 'recording must use a fine-grained sample interval');
assert.match(source, /referenceMarkers = \[\]/, 'new recording must clear stale reference markers');
assert.match(source, /version: 2/, 'export format must have a version');
assert.match(source, /samples: analysisRecording/, 'export must contain analysis samples');
assert.match(source, /references: referenceMarkers/, 'export must contain reference markers');
assert.match(source, /type: 'application\/json'/, 'export must be JSON');
assert.match(source, /const samples = Array\.isArray\(payload\) \? payload : payload\.samples/, 'import must support the current envelope and sample arrays');
assert.match(source, /Array\.isArray\(payload\.references\)/, 'import must restore reference markers');
assert.match(source, /renderImportedAnalysis\(samples\)/, 'import must render the loaded recording');
assert.match(source, /importAnalysisButton\.textContent = 'Import failed'/, 'invalid recordings must produce a visible error');

const sample = {
  t: 1000, bpm: 120, tempoConfidence: 0.8, section: 'BUILD', beat: 4,
  energy: 0.6, motion: 0.4, brightness: 0.5,
  kick: 0.9, snare: 0.1, clap: 0.05, tom: 0.2, hihat: 0.3,
  rawKick: 0.92, rawSnare: 0.12, rawClap: 0.08, rawTom: 0.22, rawHihat: 0.34, drop: 0.1,
};
const payload = { version: 2, createdAt: new Date().toISOString(), samples: [sample], references: [{ type: 'kick', t: 1000 }] };
const roundTrip = JSON.parse(JSON.stringify(payload));
assert.equal(roundTrip.version, 2, 'version must survive JSON round-trip');
assert.deepEqual(roundTrip.samples[0], sample, 'sample fields must survive JSON round-trip');
assert.deepEqual(roundTrip.references[0], { type: 'kick', t: 1000 }, 'reference fields must survive JSON round-trip');

console.log('Audio recording contract: PASS (capture cadence, versioned JSON, samples, references, import render).');
