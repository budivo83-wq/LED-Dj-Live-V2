import assert from 'node:assert/strict';
import { setAudioReactiveSnapshot } from '../public/runtime/audio_reactive_state.js';
let start = Date.now();
function envelope(step) {
  start += 10000;
  setAudioReactiveSnapshot({ enabled: false, at: start });
  setAudioReactiveSnapshot({ enabled: true, at: start + 1, values: {} });
  let state;
  for (let t = step; t <= 400; t += step) {
    state = setAudioReactiveSnapshot({ enabled: true, at: start + 1 + t, values: { bass: 1, beatPulse: 1 } });
  }
  const attack = state.bass;
  assert.equal(state.beatPulse, 1, 'transients keep their peak amplitude');
  for (let t = step; t <= 400; t += step) {
    state = setAudioReactiveSnapshot({ enabled: true, at: start + 401 + t, values: {} });
  }
  return { attack, release: state.bass, beat: state.beatPulse };
}
const fast = envelope(20);
const slow = envelope(80);
for (const key of Object.keys(fast)) assert.ok(Math.abs(fast[key] - slow[key]) < 1e-10, `${key} must depend on elapsed time, not message rate`);
assert.ok(fast.attack > 0.99);
assert.ok(fast.release < 0.12);
assert.ok(fast.beat < 0.02);
const disabled = setAudioReactiveSnapshot({ enabled: false, at: start + 900 });
assert.equal(disabled.bass, 0);
assert.equal(disabled.beatPulse, 0);
console.log('Audio envelope: PASS (time-invariant attack/release, transient peak, disable reset).');
