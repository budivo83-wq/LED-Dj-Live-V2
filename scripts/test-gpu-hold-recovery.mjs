import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Exercise the actual frame selection function with a deterministic clock.
const source = readFileSync(new URL('../public/runtime/render_pipeline.js', import.meta.url), 'utf8');
const body = source.slice(source.indexOf('  function renderFreshFrame()'), source.indexOf('  function hasVisibleFrame('));
const make = new Function('performance', 'renderGpuFrame', 'renderCpuFrame', 'hasActiveFadeTransition', `
  let latestGpuFrame = null, gpuHoldStartedAt = null;
  let freshFrameCache = null, freshFrameCacheAt = 0, latestComposedFrame = null;
  const schedulerDebugState = {};
  const currentTargetFrameMs = () => 16;
  const getDimensions = () => ({width: 1, height: 1});
  const isGpuOnlyRender = () => true;
  const isValidFrameBuffer = frame => frame instanceof Uint8Array && frame.length === 3;
  const hasVisibleFrame = frame => isValidFrameBuffer(frame) && frame.some(Boolean);
  ${body}
  return renderFreshFrame;
`);
for (const fade of [false, true]) {
  for (const missing of [false, true]) {
    let time = 0, healthy = true, cpuCalls = 0;
    const gpu = new Uint8Array([10, 20, 30]);
    const cpu = new Uint8Array([40, 50, 60]);
    const render = make({now: () => time}, () => healthy
      ? {frame: gpu, renderer: 'gpu-readback'}
      : missing ? null : {frame: gpu, renderer: 'gpu-buffer-hold'},
    () => { cpuCalls++; return {frame: cpu, renderer: 'cpu'}; }, () => fade);
    assert.equal(render().frame, fade ? cpu : gpu);
    healthy = false;
    time = 20;
    assert.equal(render().frame, fade ? cpu : gpu);
    time = 521;
    assert.equal(render().frame, cpu);
    time = 550;
    assert.equal(render().frame, cpu);
    assert.equal(cpuCalls, fade ? 4 : 2);
    healthy = true;
    time = 600;
    assert.equal(render().frame, fade ? cpu : gpu);
  }
}
let fastGpuCalls = 0, fastCpuCalls = 0;
const fastTransition = make({now: () => 10}, () => {
  fastGpuCalls++;
  return {frame: new Uint8Array([10, 20, 30]), renderer: 'gpu-transition-readback'};
}, () => {
  fastCpuCalls++;
  return {frame: new Uint8Array([40, 50, 60]), renderer: 'cpu'};
}, () => true);
assert.equal(fastTransition().renderer, 'gpu-transition-readback');
assert.equal(fastGpuCalls, 1, 'ready GPU transitions should be used directly');
assert.equal(fastCpuCalls, 0, 'ready GPU transitions should not invoke the CPU compositor');
console.log('GPU hold recovery: PASS (missing/held GPU, fades, CPU recovery, GPU return)');
