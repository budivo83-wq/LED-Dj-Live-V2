import assert from "node:assert/strict";
import { createGpuReadbackStabilizer, primeGpuReadback } from "../public/runtime/gpu_readback_stabilizer.js";

const scene = {enabled:true};
let draws = 0;
let reads = 0;
const renderer = {
  drawShaderScene(value) { assert.equal(value, scene); draws += 1; return true; },
  readFrame() { reads += 1; return new Uint8Array(3); }
};

assert.equal(primeGpuReadback(renderer, scene), true);
assert.equal(draws, 1);
assert.equal(reads, 1);
assert.equal(primeGpuReadback(null, scene), false);
assert.equal(primeGpuReadback(renderer, null), false);
assert.equal(primeGpuReadback({drawShaderScene:() => false, readFrame:() => new Uint8Array(3)}, scene), false);
const stabilizer = createGpuReadbackStabilizer(renderer);
assert.equal(stabilizer.prime(scene), true);
assert.equal(stabilizer.prime(scene), false);
stabilizer.reset();
assert.equal(stabilizer.prime(scene), true);
assert.equal(draws, 3);
assert.equal(reads, 3);
console.log("GPU readback stabilizer contract passed");
