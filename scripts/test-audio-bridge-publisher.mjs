import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createAudioBridgePeaks } from '../public/runtime/audio_bridge_peaks.js';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf('let lastAudioBridgeAt =');
const end = source.indexOf('function applyMappings(', start);
assert.ok(start >= 0 && end > start);
function createPublisher(enabled = false) {
  const messages = [], writes = [];
  const context = vm.createContext({
    audioBridgePeaks: createAudioBridgePeaks(),
    audioBridgeEnabled: enabled,
    mappingPresetNode: { value: 'beat' },
    clamp01: value => Math.max(0, Math.min(1, Number(value) || 0)),
    audioBridgeChannel: { postMessage: payload => messages.push(payload) },
    localStorage: { setItem: (_key, value) => writes.push(JSON.parse(value)) },
  });
  vm.runInContext(source.slice(start, end), context);
  return { context, messages, writes, publish: context.publishAudioBridge };
}
const mapped = { 'Generator energy': 0.8 };
const idle = createPublisher();
for (let time = 0; time < 10000; time += 10) idle.publish(time, mapped);
assert.equal(idle.messages.length, 10, 'Idle bridge must send one status per second');
assert.equal(idle.writes.length, 10);
assert.deepEqual(Object.keys(idle.messages[0].values), []);
assert.equal(idle.messages[0].mappingPreset, 'beat');
idle.context.audioBridgeEnabled = true;
idle.publish(10001, mapped);
assert.equal(idle.messages.at(-1).enabled, true);
assert.equal(idle.messages.at(-1).values['Generator energy'], 0.8);
idle.context.audioBridgeEnabled = false;
idle.publish(10002, mapped);
assert.equal(idle.messages.at(-1).enabled, false, 'Disable must bypass throttling');
idle.context.mappingPresetNode.value = 'ambient';
idle.publish(10003, mapped);
assert.equal(idle.messages.at(-1).mappingPreset, 'ambient', 'Preset changes must reach disabled generator UI');
const count = idle.messages.length;
idle.publish(10004, mapped, true);
assert.equal(idle.messages.length, count + 1, 'Explicit commands must publish immediately');

const active = createPublisher(true);
for (let time = 0; time < 10000; time += 10) active.publish(time, mapped);
assert.equal(active.messages.length, 300, 'Active bridge follows 30 Hz without callback drift');
assert.equal(active.writes.length, 18, 'Active localStorage snapshots must be throttled independently from the bridge cadence');
assert.ok(active.messages.at(-1).values.bass >= 0 && active.messages.at(-1).values.bass <= 1, 'canonical bass stays normalized');
active.context.localStorage.setItem = () => { throw new Error('Storage unavailable'); };
assert.doesNotThrow(() => active.publish(10001, mapped, true));
assert.equal(active.messages.length, 301);
active.context.audioBridgeChannel.postMessage = () => { throw new Error('Channel unavailable'); };
active.context.localStorage.setItem = (_key, value) => active.writes.push(JSON.parse(value));
assert.doesNotThrow(() => active.publish(10002, mapped, true));
assert.equal(active.writes.length, 19);
console.log('Audio bridge publisher: PASS (idle 1000→10 writes / 10 s at 100 Hz; active cadence, immediate state changes, transport fallback).');

const jittered = createPublisher(true);
for (let frame = 0; frame < 300; frame++) jittered.publish(frame * 1000 / 30 + (frame % 2 ? 0.4 : 0), mapped);
assert.equal(jittered.messages.length, 300, 'timer jitter must not drop alternating analysis samples');
const beforeStall = jittered.messages.length;
jittered.publish(20000, mapped);
jittered.publish(20001, mapped);
assert.equal(jittered.messages.length, beforeStall + 1, 'a long stall must not trigger catch-up messages');
