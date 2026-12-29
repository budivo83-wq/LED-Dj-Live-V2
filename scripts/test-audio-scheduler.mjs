import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createAudioAnalysisScheduler } from '../public/runtime/audio_analysis_scheduler.js';

function harness(tick = () => {}) {
  let time = 0, nextId = 0;
  const timers = new Map(), samples = [], errors = [];
  const scheduler = createAudioAnalysisScheduler({
    now: () => time,
    setTimer: (fn, delay) => { const id = ++nextId; timers.set(id, { fn, at: time + delay }); return id; },
    clearTimer: id => timers.delete(id),
    tick: now => { samples.push(now); tick(now); },
    onError: error => errors.push(error)
  });
  return { scheduler, timers, samples, errors,
    setTime: value => { time = value; },
    fire() {
      assert.equal(timers.size, 1, 'exactly one pending timer');
      const [id, entry] = timers.entries().next().value;
      timers.delete(id);
      time = Math.max(time, entry.at);
      entry.fn();
    }
  };
}

const normal = harness();
normal.scheduler.start();
normal.scheduler.start();
for (let i = 0; i < 300; i++) normal.fire();
assert.equal(normal.samples.length, 300);
assert.ok(Math.abs(normal.samples.at(-1) - 10000) < 0.001, '30 Hz without RAF or accumulated drift');
const stale = normal.timers.values().next().value.fn;
normal.scheduler.stop();
assert.equal(normal.timers.size, 0);
normal.scheduler.start();
stale();
assert.equal(normal.samples.length, 300, 'old generation cannot sample after restart');
assert.equal(normal.timers.size, 1, 'old generation cannot overwrite the new timer');
normal.fire();
normal.scheduler.stop();
normal.scheduler.stop();
assert.equal(normal.timers.size, 0);

const delayed = harness();
delayed.scheduler.start();
delayed.setTime(5000);
delayed.fire();
assert.deepEqual(delayed.samples, [5000]);
assert.ok(delayed.timers.values().next().value.at > 5033, 'no catch-up burst after suspension');
delayed.fire();
assert.equal(delayed.samples.length, 2);

let slow;
slow = harness(now => slow.setTime(now + 80));
slow.scheduler.start();
slow.fire();
assert.ok(slow.timers.values().next().value.at > 146, 'slow work must not cause zero-delay spin');

let stopping;
stopping = harness(() => stopping.scheduler.stop());
stopping.scheduler.start();
stopping.fire();
assert.equal(stopping.timers.size, 0, 'stop inside tick must not rearm');

let recoveryTick = 0;
const failure = harness(() => {
  recoveryTick += 1;
  if (recoveryTick === 1) throw Error('analysis failed');
});
failure.scheduler.start();
failure.fire();
assert.equal(failure.errors.length, 1);
assert.equal(failure.timers.size, 1, 'one bad frame must keep the loop alive');
failure.fire();
assert.equal(failure.errors.length, 1, 'successful recovery must clear the error streak');
assert.equal(failure.timers.size, 1, 'recovered loop must remain scheduled');
assert.throws(() => createAudioAnalysisScheduler({ tick() {}, intervalMs: 0 }), TypeError);

// Exercise the real BPM publisher on scheduler ticks without any RAF callback.
const source = readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const publisherStart = source.indexOf('function publishAudioBpm(');
const publisherEnd = source.indexOf('function applyMappings(', publisherStart);
assert.ok(publisherStart >= 0 && publisherEnd > publisherStart);
let clock = 0;
const snapshots = [], messages = [];
const publisher = vm.createContext({
  lastAudioBpmAt: -Infinity, lastAudioBpmSnapshotAt: -Infinity,
  Date: { now: () => 100000 + clock },
  audioBridgeChannel: { postMessage: value => messages.push(value) },
  localStorage: { setItem: (key, value) => snapshots.push({ tick: clock, value: JSON.parse(value) }) }
});
vm.runInContext(source.slice(publisherStart, publisherEnd), publisher);
const bpmRun = harness(now => { clock = now; publisher.publishAudioBpm(now, 128, 0.8); });
bpmRun.scheduler.start();
for (let i = 0; i < 300; i++) bpmRun.fire();
assert.ok(messages.length >= 40 && messages.length <= 50);
assert.ok(snapshots.length >= 14);
for (let i = 1; i < snapshots.length; i++) {
  // Storage is checked only on 200 ms broadcasts, quantized to 30 Hz ticks.
  assert.ok(snapshots[i].tick - snapshots[i - 1].tick <= 701, 'BPM heartbeat must stay well below the 1500 ms reader freshness limit');
  assert.equal(snapshots[i].value.bpm, 128);
}
bpmRun.setTime(20000);
bpmRun.fire();
assert.equal(snapshots.at(-1).tick, 20000, 'resume must publish a fresh heartbeat');
bpmRun.scheduler.stop();
assert.equal(bpmRun.timers.size, 0);
console.log('Audio scheduler: PASS (30 Hz, single timer, restart, stale callbacks, delayed wake, slow work, stop and failure).');
