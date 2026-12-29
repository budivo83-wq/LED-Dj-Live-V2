import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const file of [
  "scripts/test-animation-webgl-edge.mjs",
  "scripts/test-animation-webgl-batch.mjs",
  "scripts/test-animation-webgl-transition-batch.mjs"
]) {
  const source = readFileSync(file, "utf8");
  assert.doesNotMatch(source, /--remote-debugging-port=0/);
  assert.match(source, /keepalive:\s*true/);
  assert.match(source, /navigator\.sendBeacon\('\/result'/);
  assert.match(source, /runner exited before \/result/);
  assert.match(source, /earlyExitTimer/);
}
console.log("Browser WebGL runner contract passed.");
