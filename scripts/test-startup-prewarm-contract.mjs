import assert from "node:assert/strict";
import fs from "node:fs";
import { runStartupWarmupFlow } from "../public/runtime/startup_warmup.js";

const read = (file) => fs.readFileSync(file, "utf8");
const startup = read("public/runtime/startup_warmup.js");
const queue = read("public/runtime/gpu_warmup_queue.js");
const app = read("public/app.js");

assert.match(startup, /Thumbnail readiness is part of the normal desktop startup contract/);
assert.match(startup, /runtimeProfile\.startupThumbPreload === true && !embeddedRuntime/);
assert.match(startup, /The shell view does not own hardware output/);
assert.match(startup, /safeAwait\("shell module cache", preloadShellViewStartup\)/);
assert.match(startup, /safeAwait\("shell thumbnail cache", safePreloadThumbnailCache\)/);
assert.doesNotMatch(startup, /startupThumbPreload === true && !skipStartupLoading && !embeddedRuntime/);
assert.match(queue, /isTransitionActive = \(\) => false/);
assert.match(queue, /if \(gpuWarmupQueue\.length && isTransitionActive\(\)\)/);
assert.match(queue, /setTimeout\(processGpuWarmupQueue, 180\)/);
assert.match(app, /isTransitionActive: \(\) => Object\.values\(transitions\)\.some\(\(entry\) =>/);

async function runWarmup({ outputActive, shellViewOnly, strictStartupPrewarm = false }) {
  const calls = { thumbnails: 0, shaders: 0, fullPrewarm: 0 };
  const windowRef = {
    __ledOutputPipelineStatus: { enabled: outputActive },
    setTimeout(callback) {
      callback();
      return 1;
    }
  };
  await runStartupWarmupFlow({
    runtimeProfile: { startupThumbPreload: true },
    headless: false,
    shellViewOnly,
    skipStartupLoading: false,
    strictStartupPrewarm,
    embeddedRuntime: false,
    startupStep() {},
    preloadShellViewStartup: async () => {},
    preloadThumbnailCache: async () => { calls.thumbnails += 1; },
    preloadNeighborShaders: () => { calls.shaders += 1; },
    warmupStoredShaderScenes: async () => { calls.shaders += 1; },
    warmupStoredShaderModules: async () => { calls.shaders += 1; },
    preloadEverythingForStartup: async () => { calls.fullPrewarm += 1; },
    lists: {},
    state: {},
    windowRef
  });
  return calls;
}

assert.equal((await runWarmup({ outputActive: true, shellViewOnly: true })).thumbnails, 0);
assert.equal((await runWarmup({ outputActive: false, shellViewOnly: true })).thumbnails, 1);
assert.deepEqual(
  await runWarmup({ outputActive: true, shellViewOnly: false, strictStartupPrewarm: true }),
  { thumbnails: 0, shaders: 0, fullPrewarm: 0 }
);

console.log("Startup prewarm contract passed (live-output warmups are deferred).");
