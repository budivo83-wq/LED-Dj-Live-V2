import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf('function publishAudioBpm(');
const end = source.indexOf('function applyMappings(', start);
assert.ok(start >= 0 && end > start);
function harness(channelMode = 'working', storageThrows = false) {
  const messages = [];
  const snapshots = [];
  let now = 0;
  const context = vm.createContext({
    lastAudioBpmAt: -Infinity, lastAudioBpmSnapshotAt: -Infinity,
    Date: { now: () => 100000 + now },
    audioBridgeChannel: channelMode === 'absent' ? null : { postMessage(payload) {
      if (channelMode === 'throwing') throw new Error('closed channel');
      messages.push({ ...payload, tick: now });
    } },
    localStorage: { setItem(key, value) {
      if (storageThrows) throw new Error('storage unavailable');
      assert.equal(key, 'leddj.audioAnalysis.bpm.v1');
      snapshots.push({ ...JSON.parse(value), tick: now });
    } }
  });
  vm.runInContext(source.slice(start, end), context);
  return { context, messages, snapshots, tick(time, bpm = 128, confidence = .8) {
    now = time;
    context.publishAudioBpm(time, bpm, confidence);
  } };
}
for (const mode of ['working', 'absent', 'throwing']) {
  const run = harness(mode);
  for (let t = 0; t <= 10000; t += 34) run.tick(t);
  assert.equal(run.snapshots.length, 17);
  assert.equal(run.messages.length, mode === 'working' ? 50 : 0);
  assert.equal(run.snapshots[0].tick, 0, 'first snapshot must be immediate');
  for (const payload of run.snapshots) {
    assert.equal(payload.bpm, 128);
    assert.equal(payload.bpmConfidence, .8);
    assert.equal(payload.at, 100000 + payload.tick);
  }
  // Model the Performance reader polling every 250 ms with a 1500 ms freshness limit.
  for (let t = 0; t <= 10000; t += 250) {
    const latest = run.snapshots.filter(item => item.tick <= t).at(-1);
    assert.ok(t - latest.tick < 1500, 'storage fallback must stay fresh');
  }
}
const invalid = harness();
for (const bpm of [NaN, Infinity, -1, 39, 221, 'invalid']) invalid.tick(0, bpm);
assert.equal(invalid.messages.length, 0);
assert.equal(invalid.snapshots.length, 0);
invalid.tick(0, 40);
invalid.tick(199, 220);
assert.equal(invalid.messages.length, 1);
invalid.tick(200, 220);
assert.equal(invalid.messages.length, 2);
const noStorage = harness('working', true);
for (let t = 0; t <= 1000; t += 200) noStorage.tick(t);
assert.equal(noStorage.messages.length, 6, 'storage failure must not interrupt live messages');
console.log('Audio BPM publisher: PASS (cadence, freshness, invalid tempo and transport failures).');
