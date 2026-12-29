import assert from 'node:assert/strict';
import { createGpuWarmupQueueRuntime } from '../public/runtime/gpu_warmup_queue.js';
const queue = [], seen = new Set(), timers = [];
let scheduled = false, ready = false, warmed = 0, remembered = 0, success = true, fading = false;
const runtime = createGpuWarmupQueueRuntime({
  windowRef: { setTimeout: fn => timers.push(fn) },
  gpuWarmupQueue: queue, gpuWarmupSeen: seen,
  gpuWarmupClock: { delay: () => 0, advance() {} },
  schedulerDebugState: { shaderWarmupHits: 0 }, rememberShaderWarmupScene() { remembered++; },
  isSceneReady: () => ready,
  warmupScene: () => { warmed++; ready = success; return success; },
  canAutoEnableGpu: () => true, isGpuEnabled: () => true, onGpuReady() {},
  isTransitionActive: () => fading,
  getGpuWarmupScheduled: () => scheduled, setGpuWarmupScheduled: value => { scheduled = value; }
});
const scene = { layers: [{ gpu: { functionName: 'a' } }, { gpu: { functionName: 'b' } }] };
runtime.scheduleGpuWarmup(scene);
runtime.scheduleGpuWarmup(scene);
assert.equal(queue.length, 1, 'pending warmup is not duplicated');
assert.equal(remembered, 0, 'render-triggered warmup must not write synchronous storage');
assert.equal(timers.length, 1);
timers.shift()();
runtime.scheduleGpuWarmup(scene);
assert.equal(warmed, 1);
assert.equal(queue.length, 0, 'ready program needs no further work');
ready = false; // The output renderer now uses another WebGL context.
runtime.scheduleGpuWarmup(scene);
assert.equal(queue.length, 1, 'a stale seen entry must not suppress the new context warmup');
assert.equal(remembered, 0, 'context retry must not serialize a scene');
fading = true;
timers.shift()();
assert.equal(warmed, 1, 'do not compile during an active fade');
fading = false;
timers.shift()();
assert.equal(warmed, 2);
ready = false;
success = false;
runtime.scheduleGpuWarmup(scene);
timers.shift()();
assert.equal(seen.size, 0, 'failed warmup remains retryable');
success = true;
runtime.scheduleGpuWarmup(scene);
timers.shift()();
assert.equal(warmed, 4);
console.log('GPU warmup contexts: PASS (deduplication, context change, fade deferral, failure retry).');
