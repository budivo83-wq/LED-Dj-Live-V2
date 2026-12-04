import assert from 'node:assert/strict';
import {
  audioReactiveParams,
  getAudioReactiveState,
  registerAudioReactiveMapping,
  setAudioReactiveSnapshot
} from '../public/runtime/audio_reactive_state.js';

setAudioReactiveSnapshot({
  enabled: true,
  at: Date.now(),
  values: { bass: 1, 'Beat pulse': 1, energy: 0.5 }
});

const bassParams = audioReactiveParams('Bass Pressure', [0.2, 0.2, 0.2, 0.2]);
assert.ok(bassParams[2] > 0.2, 'beat pulse must reach the kick parameter');
assert.ok(bassParams[3] > 0.2, 'bass must reach the pressure parameter');
assert.equal(audioReactiveParams('Aurora Cathedral', [0.2, 0.2, 0.2, 0.2])[3], 0.2);

registerAudioReactiveMapping('Future Shader', { 3: ['energy', 1] });
assert.ok(audioReactiveParams('Future Shader', [0.1, 0.1, 0.1, 0.1])[3] > 0.1);

setAudioReactiveSnapshot({ enabled: false, at: Date.now() });
assert.equal(getAudioReactiveState().enabled, false);
assert.deepEqual(audioReactiveParams('Bass Pressure', [0.2, 0.2, 0.2, 0.2]), [0.2, 0.2, 0.2, 0.2]);

setAudioReactiveSnapshot({ enabled: true, at: 1000, values: { bass: 1 } });
assert.equal(getAudioReactiveState(3000).enabled, false, 'stale audio must fail safe');

console.log('Audio reactive state: PASS (canonical signals, shader mapping, registry, fallback).');
