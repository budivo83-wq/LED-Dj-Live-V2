import assert from 'node:assert/strict';
import {
  audioReactiveParams,
  getAudioReactiveState,
  registerAudioReactiveMapping,
  setAudioReactiveSnapshot
} from '../public/runtime/audio_reactive_state.js';
import { audioReactiveMaster } from '../public/runtime/audio_reactive_state.js';

setAudioReactiveSnapshot({
  enabled: true,
  at: Date.now(),
  values: { bass: 1, mid: 0.6, treble: 0.8, 'Beat pulse': 1, onset: 0.7, energy: 0.5, lowAttack: 0.9, highAttack: 0.8, spectralFlux: 0.7, motion: 0.6, brightness: 0.75, kick: 0.9, snare: 0.8, clap: 0.7, tom: 0.6, hihat: 0.85, vocal: 0.5, drop: 0.75, impact: 0.95, air: 0.8, groove: 0.7, beatPhase: 0.25, barPhase: 0.31, downbeat: 0.9 }
});

const bassParams = audioReactiveParams('Bass Pressure', [0.2, 0.2, 0.2, 0.2]);
const gpuParams = new Float32Array([0.1, 0.2, 0.3, 0.4]);
const firstGpuParams = audioReactiveParams('Bass Pressure', gpuParams);
assert.ok(firstGpuParams[0] > gpuParams[0] && firstGpuParams[0] <= 1, 'typed GPU parameters must preserve the base and add bounded audio modulation');
assert.equal(audioReactiveParams('Bass Pressure', gpuParams), firstGpuParams, 'unchanged frame reuses cached parameters');
gpuParams[0] = 0.7;
assert.ok(audioReactiveParams('Bass Pressure', gpuParams)[0] > gpuParams[0], 'slider edits invalidate cached parameters');
registerAudioReactiveMapping('Cache Probe', { 3: ['bass', 0.1] });
const beforeRemap = audioReactiveParams('Cache Probe', gpuParams);
registerAudioReactiveMapping('Cache Probe', { 3: ['bass', 0.9] });
assert.ok(audioReactiveParams('Cache Probe', gpuParams)[3] > beforeRemap[3], 'mapping edits invalidate cached results');
assert.ok(bassParams[2] > 0.2, 'beat pulse must reach the kick parameter');
assert.ok(bassParams[3] > 0.2, 'bass must reach the pressure parameter');
assert.ok(bassParams[0] > 0.2 && bassParams[1] > 0.2, 'bass animation must use shape and energy lanes');
assert.ok(bassParams[2] > bassParams[0], 'beat lane must be stronger than slow shape lane');
const complex = audioReactiveParams('Sonic Spikes', [0.1, 0.1, 0.1, 0.1]);
assert.ok(complex.every(value => value > 0.1), 'four shader lanes must react to audio');
const featureMapping = audioReactiveParams('Feature Probe', [0.1, 0.1, 0.1, 0.1]);
registerAudioReactiveMapping('Feature Probe', {
  0: ['lowAttack', 0.5], 1: ['highAttack', 0.5],
  2: ['spectralFlux', 0.5], 3: [['motion', 0.25], ['brightness', 0.25]]
});
const featureResult = audioReactiveParams('Feature Probe', [0.1, 0.1, 0.1, 0.1]);
assert.ok(featureResult.every(value => value > 0.1), 'transient and spectral features must reach shader params');
assert.ok(getAudioReactiveState().kick > 0 && getAudioReactiveState().hihat > 0, 'instrument events must reach the reactive state');
assert.ok(getAudioReactiveState().impact > 0 && getAudioReactiveState().air > 0, 'composite lanes must reach the reactive state');
assert.equal(getAudioReactiveState().beatPhase, 0.25, 'beat phase must be available for continuous modulation');
assert.ok(getAudioReactiveState().downbeat > 0, 'downbeat must reach the reactive state');
const rhythmParams = audioReactiveParams('Rhythm Matrix', [0.1, 0.1, 0.1, 0.1]);
assert.ok(rhythmParams.every(value => value > 0.1), 'rhythm mappings must use continuous phase and transient lanes');
for (const name of [
  'Neon Tidal Field', 'Rhythm Ribbons', 'Beat Fractal', 'Bass Lattice',
  'Spectral Orbit', 'Kick Comet', 'Air Shards', 'Drop Mandala',
  'Phase Tunnel', 'Groove Wormhole'
]) {
  const mapped = audioReactiveParams(name, [0.1, 0.1, 0.1, 0.1]);
  assert.ok(mapped.every(value => value > 0.1), `${name} must modulate all four params`);
}
assert.ok(audioReactiveMaster(getAudioReactiveState()) > 1, 'impact and groove must raise the output gain');
assert.equal(audioReactiveMaster({ enabled: false }), 1, 'disabled audio must leave output gain unchanged');
assert.ok(audioReactiveMaster({ enabled: true, energy: 1, bass: 1, groove: 1, beatPulse: 1, impact: 1, downbeat: 1 }) <= 1.6, 'audio gain must stay bounded');
assert.equal(audioReactiveParams('Aurora Cathedral', [0.2, 0.2, 0.2, 0.2])[3], 0.2);

registerAudioReactiveMapping('Future Shader', { 3: ['energy', 1] });
assert.ok(audioReactiveParams('Future Shader', [0.1, 0.1, 0.1, 0.1])[3] > 0.1);
assert.ok(audioReactiveParams('shader_hihat_sparks', [0.1, 0.1, 0.1, 0.1])[2] > 0.1, 'hihat shaders must infer treble mapping');
assert.ok(audioReactiveParams('shader_broken_beat_orbits', [0.1, 0.1, 0.1, 0.1])[2] > 0.1, 'beat shaders must infer beat mapping');

setAudioReactiveSnapshot({ enabled: false, at: Date.now() });
assert.equal(getAudioReactiveState().enabled, false);
assert.deepEqual(audioReactiveParams('Bass Pressure', [0.2, 0.2, 0.2, 0.2]), [0.2, 0.2, 0.2, 0.2]);

const newestAt = Date.now() + 10;
const newest = setAudioReactiveSnapshot({ enabled: true, at: newestAt, values: { bass: 1 } });
setAudioReactiveSnapshot({ enabled: false, at: newestAt - 1 });
assert.equal(getAudioReactiveState(newestAt), newest, 'older storage payload must not replace live audio');
assert.equal(getAudioReactiveState(newestAt + 1501).enabled, false, 'stale audio must fail safe');
const restarted = setAudioReactiveSnapshot({ enabled: true, at: newestAt - 100, values: { bass: 0.8 } });
assert.equal(restarted.enabled, true, 'a restarted bridge may begin a new timestamp epoch');
assert.ok(restarted.bass > 0, 'restarted bridge audio must reach the output');

console.log('Audio reactive state: PASS (canonical signals, shader mapping, registry, fallback).');
