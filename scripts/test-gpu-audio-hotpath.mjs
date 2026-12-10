import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createAudioBridgePeaks } from '../public/runtime/audio_bridge_peaks.js';
import { createSceneBankKeyCache } from '../public/runtime/scene_bank_key.js';

const peaks = createAudioBridgePeaks();
peaks.observe({ beatPulse: 0.9, onset: 0.7 }, true);
peaks.observe({ beatPulse: 0, onset: 0 }, true);
assert.deepEqual(peaks.consume(), { beatPulse: 0.9, onset: 0.7 }, 'a short transient survives a skipped publish');
assert.deepEqual(peaks.consume(), { beatPulse: 0, onset: 0 }, 'a delivered transient is not replayed');
peaks.observe({ kick: 1, onset: 1 }, true);
peaks.observe({}, false);
assert.deepEqual(peaks.consume(), { beatPulse: 0, onset: 0 }, 'disable discards pending peaks');
peaks.observe({ pulse: 0.6, onset: -1 }, true);
assert.deepEqual(peaks.consume(), { beatPulse: 0.6, onset: 0 });

const key = createSceneBankKeyCache();
const source = readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const messages = [];
let storageWrites = 0;
const context = vm.createContext({
  createAudioBridgePeaks, audioBridgeEnabled: true, mappingPresetNode: { value: 'beat' },
  clamp01: value => Math.max(0, Math.min(1, Number(value) || 0)),
  window: {}, audioBridgeChannel: { postMessage: value => messages.push(value) },
  localStorage: { setItem: () => storageWrites++ }
});
vm.runInContext(source.slice(source.indexOf('const mappedSmoothingState ='), source.indexOf('function publishAudioBpm(')), context);
vm.runInContext(`
  publishAudioBridge(0, {}, false, {}, {});
  publishAudioBridge(10, {}, false, {}, { beatPulse: 1, onset: 0.8 });
  publishAudioBridge(40, {}, false, {}, { beatPulse: 0, onset: 0 });
  publishAudioBridge(80, {}, false, {}, { beatPulse: 0, onset: 0 });
`, context);
assert.equal(messages.length, 3);
assert.equal(messages[1].values.beatPulse, 1, 'publisher retains the pulse between messages');
assert.equal(messages[1].values.onset, 0.8);
assert.equal(messages[2].values.beatPulse, 0);
assert.equal(storageWrites, 1, 'faster live transport must not increase storage writes');
for (let a = -1; a < 10; a++) {
  for (let b = -1; b < 10; b++) {
    for (let c = -1; c < 10; c++) {
      for (let d = -1; d < 10; d++) {
        const expected = 'scene-bank|' + [...new Set([a,b,c,d].filter(v => v >= 0))].sort((x,y) => x-y).join(',');
        assert.equal(key(a,b,c,d), expected);
        assert.equal(key(a,b,c,d), expected);
        assert.equal(key(d,c,b,a), expected, 'layer order must not create another program');
      }
    }
  }
}
assert.equal(key(0, 0, 9, -1), 'scene-bank|0,9');
assert.equal(key(0, 0, -1, -1), 'scene-bank|0', 'ending a transition removes its bank');
console.log('GPU/audio hotpath: PASS (transient retention/reset and bank-key equivalence).');
