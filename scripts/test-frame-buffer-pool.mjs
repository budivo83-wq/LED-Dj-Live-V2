import assert from "node:assert/strict";
import { createFrameBufferPool } from "../public/runtime/frame_buffer_pool.js";

const pool = createFrameBufferPool({ slots: 2 });
const source = new Uint8Array([1, 2, 3, 4]);
const first = pool.copy(source);
assert.deepEqual(Array.from(first), [1, 2, 3, 4]);
source[0] = 9;
assert.equal(first[0], 1);
pool.release(first);
const reused = pool.copy(new Uint8Array([5, 6, 7, 8]));
assert.equal(reused, first);
assert.deepEqual(Array.from(reused), [5, 6, 7, 8]);
assert.equal(pool.stats().reused, 1);
console.log("Frame buffer pool contract passed.");
