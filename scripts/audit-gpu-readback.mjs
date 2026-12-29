import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const renderer = readFileSync('public/gpu_renderer.js', 'utf8');
const app = readFileSync('public/app.js', 'utf8');
const policy = readFileSync('public/runtime/render_backend_policy.js', 'utf8');

const readPixelsCalls = (renderer.match(/gl\.readPixels\(/g) || []).length;
const readFrameMethods = (renderer.match(/\breadFrame\(\)\s*\{/g) || []).length;
const appReadFrameCalls = (app.match(/gpuOutputRenderer\.readFrame\(\)/g) || []).length;

assert.equal(readPixelsCalls, 3, 'WebGL readback sites changed; review GPU synchronization cost');
assert.equal(readFrameMethods, 3, 'renderer readFrame surface changed; review CPU readback ownership');
assert.equal(appReadFrameCalls, 2, 'GPU output readback call sites changed; review output path');
assert.match(policy, /needsGpuReadback:/, 'backend policy must expose readback intent');
assert.match(app, /if \(!backend\.needsCpuFrame \|\| !backend\.useGpuScene \|\| !backend\.needsGpuReadback\) return null;/, 'GPU readback path gate must remain physical-output-only');
assert.match(app, /const outputActive = Boolean\(isAnyLiveOutputRouteEnabled\(\)\)/, 'GPU readback must require a physical output route');
assert.match(app, /gpuAllowed:[\s\S]*?\(!outputActive \|\| gpuOutputRenderer\?\.supportsAsyncReadback === true\)/, 'physical GPU output must require async PBO readback');
assert.match(app, /gpuOutputRenderer\.readFrameAsync\?\.\(\)/, 'live output must consume the asynchronous readback API');
assert.match(app, /if \(asyncReadback\?\.supported && !frame\)[\s\S]*?if \(asyncReadback\?\.supported && asyncReadback\.ageMs > 500\)/, 'pending first readback must not be reported as stale');
assert.match(renderer, /gl\.fenceSync\(gl\.SYNC_GPU_COMMANDS_COMPLETE, 0\)/, 'PBO readback must wait on a GPU fence without blocking');
assert.match(policy, /needsGpuReadback: needsCpuFrame && useGpuScene && Boolean\(outputActive\)/, 'backend policy must not request preview readback');

const shaderOnlyNeedsCpuFrame = policy.includes('mode === "shader" && shaderLedPreview');
const hasDedicatedReadbackPolicy = policy.includes('needsGpuReadback:');
console.log(`GPU_READBACK_AUDIT: PASS ${JSON.stringify({
  readPixelsCalls,
  readFrameMethods,
  appReadFrameCalls,
  shaderOnlyNeedsCpuFrame,
  hasDedicatedReadbackPolicy,
  runtimeTest: 'scripts/test-gpu-async-readback-edge.mjs validates shader banks and async worker pixels'
})}`);
