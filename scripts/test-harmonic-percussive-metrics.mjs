import assert from 'node:assert/strict';
import { harmonicityFromFlatness, percussiveActivity, vocalPresence } from './harmonic-percussive-metrics.mjs';

assert.ok(harmonicityFromFlatness(0.05) > harmonicityFromFlatness(0.8), 'harmonic signals must score above noisy signals');
assert.ok(harmonicityFromFlatness(0) <= 1 && harmonicityFromFlatness(1) >= 0, 'harmonicity must stay normalized');

assert.ok(percussiveActivity(0.8, 0.2) > percussiveActivity(0.05, 0.2), 'spectral flux must increase percussive activity');
assert.ok(percussiveActivity(0.1, 0.12) > percussiveActivity(0.1, 0.01), 'zero crossing rate must contribute noise/percussion activity');
assert.ok(percussiveActivity(2, 2) <= 1, 'percussive activity must stay normalized');

assert.ok(vocalPresence(0.7, 0.9, 0.05) > vocalPresence(0.7, 0.2, 0.05), 'harmonic mid energy must increase vocal presence');
assert.ok(vocalPresence(0.7, 0.9, 0.8) < vocalPresence(0.7, 0.9, 0.05), 'high flux must suppress sustained vocal presence');
assert.equal(vocalPresence(0, 1, 0), 0, 'empty mid band must produce no vocal presence');

console.log('Harmonic/percussive metrics: PASS (harmonicity, transient activity, vocal presence).');
