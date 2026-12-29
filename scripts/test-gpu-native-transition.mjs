import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const renderSource = source.slice(source.indexOf('function renderGpuFrame()'), source.indexOf('function renderGpuLastSceneFrame('));
function run({
  ready = true, immediateReady = true, pending = null, origin = null, transitioning = true,
  now = 100, fadeStartedAt = 0, outputActive = false, asyncReadback = null
} = {}) {
  const scene = { enabled: true, layers: [{ transition: transitioning ? { progress: 0.4 } : null }, {}], audio: { enabled: true, bass: 0.7 } };
  const pixels = new Uint8Array([200, 150, 100]);
  const drawn = [];
  let warmups = 0;
  let watchdogFailures = 0;
  const held = { frame: new Uint8Array([5,6,7]), renderer: 'gpu-scene-hold' };
  const context = vm.createContext({
    Uint8Array, performance: { now: () => now }, document: { body: { dataset: {} } },
    gpuWatchdogDisabledUntil: 0, GPU_WATCHDOG_SLOW_FRAME_MS: 80, GPU_OUTPUT_CPU_SAFE_MODE: false,
    reportGpuWatchdogFailure() { watchdogFailures += 1; }, reportGpuWatchdogSuccess() {},
    releaseGpuStableFrame() {},
    gpuFrameBufferPool: { copy(frame) { return Uint8Array.from(frame); } },
    isAnyLiveOutputRouteEnabled: () => outputActive,
    decideRenderBackend: () => ({ needsCpuFrame: true, useGpuScene: true, needsGpuReadback: true }),
    getVisualTime: () => now,
    scheduleGpuWarmup() { warmups += 1; },
    FORCE_CPU_RENDER: false, canUseGpuRender: () => true, shaderPreviewRenderer: null,
    W: 1, H: 1, t: 0, getBeatPosition: () => 4.5, renderLoopState: { setTime() {} },
    createGpuSceneCandidate: () => scene, gpuOutputBlendMode: '',
    gpuFadeOriginFrame: origin, gpuPendingFadeOriginFrame: pending,
    gpuLastOutputFrame: new Uint8Array([10, 20, 30]), gpuFadeStartedAt: 0,
    gpuLastScene: null, gpuTransitionFrame: null, gpuFadeUsesSceneTimeline: false,
    gpuFadeStartedAt: fadeStartedAt,
    renderGpuLastSceneFrame: () => held,
    gpuOutputRenderer: {
      supportsAsyncReadback: outputActive,
      resize() {}, canDrawShaderScene: candidate => candidate === scene ? ready : immediateReady,
      warmupShaderScene: () => { warmups++; return false; },
      drawShaderScene: candidate => { drawn.push(candidate); return true; },
      readFrame: () => pixels,
      readFrameAsync: () => asyncReadback
    }
  });
  vm.runInContext(renderSource + '\nvar result = renderGpuFrame();', context);
  return { context, scene, pixels, drawn, warmups, held, watchdogFailures };
}
const native = run();
assert.equal(native.drawn[0], native.scene, 'ready transition must keep both live GPU layers');
assert.equal(native.context.result.frame, native.pixels, 'native fade bypasses CPU pixel blending');
assert.equal(native.context.gpuTransitionFrame, null, 'native fade allocates no RGB scratch buffer');
assert.equal(native.drawn[0].audio.bass, 0.7);
const black = run();
black.pixels.fill(0);
assert.equal(black.context.result.frame, black.pixels, 'valid black GPU frame must not be replaced by an old frame');
const cold = run({ ready: false });
assert.equal(cold.drawn[0].layers[0].transition, null, 'cold transition uses the prepared immediate scene');
assert.notEqual(cold.context.result.frame, cold.pixels, 'cold transition retains software fade');
assert.deepEqual(Array.from(cold.context.result.frame), [86, 72, 58]);
const active = run({ origin: new Uint8Array([20, 30, 40]) });
assert.equal(active.drawn[0].layers[0].transition, null, 'do not change fade paths halfway through');
const pending = run({ pending: new Uint8Array([30, 40, 50]) });
assert.equal(pending.drawn[0].layers[0].transition, null);
const uncompiled = run({ready:false,immediateReady:false});
assert.equal(uncompiled.warmups,0,'cold output shader must remain on the startup-prewarm-only path');
assert.equal(uncompiled.context.result,uncompiled.held,'keep the live GPU fallback instead of returning to CPU rendering');
assert.equal(uncompiled.drawn.length,0);
const late = run({transitioning:false,pending:new Uint8Array([30,40,50]),now:900});
assert.deepEqual(Array.from(late.context.result.frame),[30,40,50],'late compile completion must start the pending fade, not cut');
assert.equal(late.context.gpuFadeStartedAt,900);
const ongoing = run({transitioning:false,origin:new Uint8Array([30,40,50]),now:275,fadeStartedAt:100});
assert.deepEqual(Array.from(ongoing.context.result.frame),[115,95,75],'late fade continues after the original transition expires');
const finished = run({transitioning:false,origin:new Uint8Array([30,40,50]),now:400});
assert.equal(finished.context.result.frame,finished.pixels);
assert.equal(finished.context.gpuFadeOriginFrame,null);
const firstAsyncPending = run({
  transitioning:false, outputActive:true,
  asyncReadback:{supported:true,frame:null,ageMs:Infinity}
});
assert.equal(firstAsyncPending.context.result,firstAsyncPending.held,'pending PBO frame must hold the prior output');
assert.equal(firstAsyncPending.watchdogFailures,0,'missing initial PBO frame is not a stale-readback failure');
const asyncReady = run({
  transitioning:false, outputActive:true,
  asyncReadback:{supported:true,frame:new Uint8Array([91,92,93]),ageMs:12}
});
assert.deepEqual(Array.from(asyncReady.context.result.frame),[91,92,93],'live output must publish worker-converted GPU bytes');
console.log('Native GPU transition: PASS (live layers, no CPU blend, cold fallback, stable fade path).');
