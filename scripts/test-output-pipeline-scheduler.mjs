import assert from "node:assert/strict";
import { createOutputPipeline } from "../public/runtime/output_pipeline.js";

const scheduled = [];
const cleared = [];
let now = 0;
let pauseUntil = 0;
let sent = 0;
let pipeline;

globalThis.window = {
  setTimeout(callback, delay) {
    const timer = { callback, delay, cleared: false };
    scheduled.push(timer);
    return timer;
  },
  clearTimeout(timer) {
    if (timer) timer.cleared = true;
    cleared.push(timer);
  }
};

pipeline = createOutputPipeline({
  getNow: () => now,
  isEnabled: () => true,
  getTargetFps: () => 10,
  getPauseUntil: () => pauseUntil,
  setPauseUntil: (value) => { pauseUntil = value; },
  sendFrame: () => {
    sent += 1;
    if (sent === 1) pipeline.enqueue({ frame: new Uint8Array([2]), frameId: 2 });
  },
  onMetrics: () => {}
});

pipeline.enqueue({ frame: new Uint8Array([1]), frameId: 1 });
assert.equal(scheduled.length, 1, "first frame should arm one scheduler timer");

const firstTimer = scheduled[0];
firstTimer.callback();

assert.equal(sent, 1, "scheduler should send the first frame");
assert.equal(scheduled.length, 2, "queued replacement should arm exactly one follow-up timer");
assert.equal(cleared.length, 0, "scheduler should not clear and re-arm the same wake-up");
assert.equal(pipeline.getMetrics().timerArmed, true, "follow-up timer should remain armed");

pipeline.dispose();
assert.equal(cleared.length, 1, "dispose should clear the single pending scheduler timer");
assert.equal(pipeline.getMetrics().timerArmed, false, "disposed pipeline should not report an armed timer");
pipeline.enqueue({ frame: new Uint8Array([3]), frameId: 3 });
assert.equal(scheduled.length, 2, "disposed pipeline should reject new frames without arming a timer");

// Model actual dispatch cost and integer browser timers, without wall-clock noise.
function simulateCadence({ frames = 120, sendMs = 4, stallAt = -1 } = {}) {
  now = 100;
  pauseUntil = 0;
  const timers = new Map();
  const starts = [];
  let id = 0;
  window.setTimeout = (callback, delay) => {
    timers.set(++id, { callback, at: now + delay });
    return id;
  };
  window.clearTimeout = (timer) => timers.delete(timer);
  const subject = createOutputPipeline({
    getNow: () => now,
    isEnabled: () => true,
    getTargetFps: () => 60,
    getPauseUntil: () => pauseUntil,
    setPauseUntil: (value) => { pauseUntil = value; },
    sendFrame: () => {
      starts.push(now);
      now += sendMs;
      if (starts.length < frames) subject.enqueue(new Uint8Array([starts.length % 256]));
    }
  });
  subject.enqueue(new Uint8Array([1]));
  let wakes = 0;
  while (timers.size) {
    assert.ok(++wakes < frames * 5, 'scheduler must not spin on early timer wakes');
    const [timerId, timer] = timers.entries().next().value;
    timers.delete(timerId);
    now = Math.max(now, timer.at);
    if (starts.length === stallAt) { now += 500; stallAt = -1; }
    timer.callback();
  }
  subject.dispose();
  return starts;
}

const cadence = simulateCadence();
const fps = (cadence.length - 1) * 1000 / (cadence.at(-1) - cadence[0]);
assert.ok(fps >= 59 && fps <= 60.1, `4ms dispatch must preserve 60 FPS, got ${fps}`);
const stalled = simulateCadence({ stallAt: 30 });
assert.ok(stalled[30] - stalled[29] >= 500, 'test must exercise a long scheduler stall');
assert.ok(stalled.slice(31).every((time, index) => time - stalled[index + 30] >= 15),
  'scheduler must resume normal cadence without catch-up bursts');
simulateCadence({ frames: 12, sendMs: 25 });
assert.equal(pauseUntil, 0, 'slow dispatch must not add an artificial output pause');
console.log(`OUTPUT_PIPELINE_SCHEDULER: PASS (${fps.toFixed(2)} FPS with 4ms dispatch)`);
