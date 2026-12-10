import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const runner = fileURLToPath(new URL("./test-animation-webgl-transition-batch.mjs", import.meta.url));
const batches = [0, 20, 40, 60];

function runBatch(offset) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [runner, "--bank-offset=0", "--bank-limit=7",
      `--set-offset=${offset}`, "--set-limit=20"], {stdio:"inherit", windowsHide:true});
    child.once("error", reject);
    child.once("close", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`transition batch offset=${offset} failed: code=${code} signal=${signal || "-"}`));
    });
  });
}

for (const offset of batches) await runBatch(offset);
assert.equal(batches.length, 4);
console.log(`WebGL transition matrix passed (${batches.length} sequential batches, 63 combinations).`);
