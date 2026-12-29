import assert from "node:assert/strict";
import { convertRgbaToRgb } from "../public/runtime/gpu_readback_convert.js";

const rgba = new Uint8Array([
  10, 11, 12, 255, 20, 21, 22, 255,
  30, 31, 32, 255, 40, 41, 42, 255
]);
assert.deepEqual(
  Array.from(convertRgbaToRgb(rgba, 2, 2)),
  [30, 31, 32, 40, 41, 42, 10, 11, 12, 20, 21, 22],
  "worker conversion must flip WebGL rows and drop alpha"
);
assert.throws(() => convertRgbaToRgb(new Uint8Array(3), 1, 1), RangeError);
console.log("GPU readback worker conversion passed");
