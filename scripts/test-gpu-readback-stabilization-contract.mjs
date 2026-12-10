import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
const batch = readFileSync("scripts/test-animation-webgl-batch.mjs", "utf8");

assert.equal(packageJson.scripts["test:animation-webgl-batch-stabilized"],
  "node scripts/test-animation-webgl-batch.mjs --prewarm --discard-first-read");
assert.match(batch, /const discardFirstRead = process\.argv\.includes\("--discard-first-read"\)/);
assert.match(batch, /renderer\.drawShaderScene\(scene\(modules\[index\]\.gpu\)\);\s*renderer\.readFrame\(\);/);
assert.match(batch, /const drawStart = performance\.now\(\);/);
console.log("GPU readback stabilization contract passed");
