import assert from 'node:assert/strict';
import { applyAudioModulations, legacyMappingToModulations } from '../public/runtime/audio_modulation_engine.js';

const audio = { bass: 0.8, kick: 0.9, groove: 0.6, beatPulse: 0.75, barPhase: 0.02 };
const base = [0.5, 0.4, 0.3, 0.2];
const result = applyAudioModulations(base, audio, [
  { target: 'scale', source: 'bass', mode: 'add', amount: 0.25 },
  { target: 'speed', source: 'groove', mode: 'multiply', amount: 0.5 },
  { target: 'shape', source: 'kick', mode: 'replace', amount: 0.8 },
  { target: 'intensity', source: 'kick', mode: 'pulse', amount: 0.7 }
]);
assert.ok(result.params[0] > base[0], 'add raises the target');
assert.ok(result.params[1] > base[1], 'multiply raises the target');
assert.ok(result.params[2] > base[2], 'replace moves toward the source');
assert.ok(result.params[3] > base[3], 'pulse creates an event contribution');
assert.equal(result.trace.length, 4);
assert.equal(legacyMappingToModulations({ 0: ['bass', 0.3] })[0].target, 'scale');
console.log('Audio modulation engine: PASS (semantic targets, modes, trace, legacy compatibility).');
