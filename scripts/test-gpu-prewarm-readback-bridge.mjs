import assert from "node:assert/strict";
import { createGpuPrewarmReadbackBridge } from "../public/runtime/gpu_prewarm_readback_bridge.js";

const scene = {enabled:true};
const calls = [];
const makeRenderer = name => ({
  warmupShaderScene(value) { calls.push(`${name}:warm:${value === scene}`); return true; },
  drawShaderScene(value) { calls.push(`${name}:draw:${value === scene}`); return true; },
  readFrame() { calls.push(`${name}:read`); return new Uint8Array(3); }
});
const first = makeRenderer("first");
const second = makeRenderer("second");
const bridge = createGpuPrewarmReadbackBridge([first, second, first]);

assert.equal(bridge.warm(scene), true);
assert.deepEqual(calls, ["first:warm:true", "first:draw:true", "first:read", "second:warm:true", "second:draw:true", "second:read"]);
calls.length = 0;
assert.equal(bridge.warm(scene), true);
assert.deepEqual(calls, ["first:warm:true", "second:warm:true"]);
bridge.reset();
calls.length = 0;
assert.equal(bridge.warm(scene), true);
assert.deepEqual(calls, ["first:warm:true", "first:draw:true", "first:read", "second:warm:true", "second:draw:true", "second:read"]);
console.log("GPU prewarm readback bridge contract passed");
