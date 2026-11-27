import assert from "node:assert/strict";
import fs from "node:fs";

const read = (file) => fs.readFileSync(file, "utf8");
const startup = read("public/runtime/startup_warmup.js");
const queue = read("public/runtime/gpu_warmup_queue.js");
const startupFlow = read("public/runtime/app_startup_flow.js");
const shaderPreload = read("public/runtime/shader_preload_manager.js");
const app = read("public/app.js");

assert.match(startup, /Thumbnail readiness is part of the normal desktop startup contract/);
assert.match(startup, /runtimeProfile\.startupThumbPreload === true && !embeddedRuntime/);
assert.match(startup, /The shell view does not own hardware output/);
assert.match(startup, /safeAwait\("shell module cache", preloadShellViewStartup\)/);
assert.match(startup, /safeAwait\("shell thumbnail cache", safePreloadThumbnailCache\)/);
assert.match(startupFlow, /maxPairCount: 1/);
assert.match(shaderPreload, /maxPairCount: 1/);
assert.doesNotMatch(startup, /startupThumbPreload === true && !skipStartupLoading && !embeddedRuntime/);
assert.match(queue, /isTransitionActive = \(\) => false/);
assert.match(queue, /if \(gpuWarmupQueue\.length && isTransitionActive\(\)\)/);
assert.match(queue, /setTimeout\(processGpuWarmupQueue, 180\)/);
assert.match(app, /isTransitionActive: \(\) => Object\.values\(transitions\)\.some\(\(entry\) =>/);

console.log("Startup prewarm contract passed (thumbnail boot cache + fade-safe GPU warmup).");
