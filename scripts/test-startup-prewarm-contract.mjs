import assert from "node:assert/strict";
import fs from "node:fs";
import { createShaderPreloadManager } from "../public/runtime/shader_preload_manager.js";
import {
  buildBoundedGpuWarmupBankSets,
  buildGpuTransitionWarmupBankSets,
  createGpuPrewarmHelpers
} from "../public/runtime/app_gpu_prewarm.js";
import { runStartupWarmupFlow } from "../public/runtime/startup_warmup.js";

const read = (file) => fs.readFileSync(file, "utf8");
const startup = read("public/runtime/startup_warmup.js");
const preloadManager = read("public/runtime/shader_preload_manager.js");
const startupFlow = read("public/runtime/app_startup_flow.js");
const queue = read("public/runtime/gpu_warmup_queue.js");
const app = read("public/app.js");

assert.match(startup, /Thumbnail readiness is part of the normal desktop startup contract/);
assert.match(startup, /if \(!embeddedRuntime\)/);
assert.match(startup, /The shell view does not own hardware output/);
assert.match(startup, /safeAwait\("shell module cache", preloadShellViewStartup\)/);
assert.match(startup, /safeAwait\("shell thumbnail cache", safePreloadThumbnailCache\)/);
assert.doesNotMatch(startup, /startupThumbPreload === true && !skipStartupLoading && !embeddedRuntime/);
assert.match(queue, /isTransitionActive = \(\) => false/);
assert.match(queue, /if \(gpuWarmupQueue\.length && isTransitionActive\(\)\)/);
assert.match(queue, /setTimeout\(processGpuWarmupQueue, 180\)/);
assert.match(fs.readFileSync("public/runtime/app_runtime_constants.js", "utf8"), /GPU_PREWARM_DEFAULT_YIELD_MS = 16/);
assert.match(fs.readFileSync("public/runtime/app_startup_flow.js", "utf8"), /compile:\s*true/);
assert.match(fs.readFileSync("public/runtime/app_startup_flow.js", "utf8"), /compilePreviewShaders:\s*true/);
assert.match(fs.readFileSync("public/runtime/startup_warmup.js", "utf8"), /await safeAwait\("full startup preload"/);
assert.match(preloadManager, /yieldMs: 32/);
assert.match(preloadManager, /maxPairCount:\s*32/);
assert.match(preloadManager, /bounded spread of steady and transition banks/);
assert.match(startupFlow, /Never synchronously compile WebGL on the headless loading path/);
assert.match(fs.readFileSync("public/runtime/startup_sequence.js", "utf8"), /const awaitStartupPaint = \(\) => new Promise/);
assert.match(fs.readFileSync("public/runtime/startup_sequence.js", "utf8"), /await awaitStartupPaint\(\)/);
assert.doesNotMatch(fs.readFileSync("public/runtime/startup_sequence.js", "utf8"), /await new Promise\(\(resolve\) => requestAnimationFrame/);
assert.match(preloadManager, /Compiling preview shaders \$\{done\}\/\$\{total\}/);
assert.match(app, /isTransitionActive: \(\) => Object\.values\(transitions\)\.some\(\(entry\) =>/);
assert.match(fs.readFileSync("public/runtime/startup_sequence.js", "utf8"), /timed out after \$\{timeoutMs\}/);
assert.match(fs.readFileSync("public/runtime/startup_sequence.js", "utf8"), /awaitStartupStep\(loadSelectedModules\(\)/);
assert.doesNotMatch(fs.readFileSync("public/runtime/startup_sequence.js", "utf8"), /warmInitialSceneWhenIdle/);
assert.doesNotMatch(fs.readFileSync("public/runtime/startup_sequence.js", "utf8"), /setTimeout\(warmInitialSceneWhenIdle, 3000\)/);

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
  { thumbnails: 0, shaders: 4, fullPrewarm: 1 }
);

const transitionCalls = { shaders: 0 };
const deferredCallbacks = [];
let transitionActive = true;
await runStartupWarmupFlow({
  runtimeProfile: { startupThumbPreload: false },
  headless: false,
  shellViewOnly: false,
  skipStartupLoading: false,
  strictStartupPrewarm: false,
  embeddedRuntime: false,
  startupStep() {},
  preloadThumbnailCache: async () => {},
  preloadNeighborShaders: () => { transitionCalls.shaders += 1; },
  warmupStoredShaderScenes: async () => { transitionCalls.shaders += 1; },
  warmupStoredShaderModules: async () => { transitionCalls.shaders += 1; },
  preloadEverythingForStartup: async () => {},
  lists: {},
  state: {},
  isTransitionActive: () => transitionActive,
  windowRef: {
    setTimeout(callback) {
      deferredCallbacks.push(callback);
      return deferredCallbacks.length;
    }
  }
});
assert.equal(transitionCalls.shaders, 0);
transitionActive = false;
for (const callback of deferredCallbacks.splice(0)) callback();
await Promise.resolve();
await Promise.resolve();
assert.equal(transitionCalls.shaders, 2);

const boundedBankSets = buildBoundedGpuWarmupBankSets(Array.from({ length: 12 }, (_, index) => index), 32);
assert.equal(boundedBankSets.length, 32, "live startup shader warmup must stay within its configured cap");
assert.ok(boundedBankSets.some((banks) => banks.length === 2 && banks[0] === banks[1]), "steady shader banks must be warmed");
assert.ok(boundedBankSets.some((banks) => banks.length === 2 && banks[0] !== banks[1]), "adjacent transition banks must be warmed");

const transitionBankSets = buildGpuTransitionWarmupBankSets([0, 1], [2, 3], 0, 2, 32);
assert.ok(transitionBankSets.some((banks) => banks.join(",") === "0,2"), "the selected steady scene must be warmed");
assert.ok(transitionBankSets.some((banks) => banks.join(",") === "0,1,2"), "switching layer 1 must be warmed with the selected layer 2 bank");
assert.ok(transitionBankSets.some((banks) => banks.join(",") === "0,2,3"), "switching layer 2 must be warmed with the selected layer 1 bank");

const gpuBanksByName = {
  "l1-current": 0,
  "l1-next": 1,
  "l2-current": 2,
  "l2-next": 3
};
const warmedSceneBanks = [];
const state = {
  cross: 0.5,
  master: 1,
  blendMode: 0,
  l1: { animFile: "l1-current.js", params: [0.5, 0.5, 0.5, 0.5], master: 1, paletteFile: "default" },
  l2: { animFile: "l2-current.js", params: [0.5, 0.5, 0.5, 0.5], master: 1, paletteFile: "default" }
};
const gpuPrewarmHelpers = createGpuPrewarmHelpers({
  disableShaderPrewarm: false,
  headless: false,
  shellViewOnly: true,
  forceCpuRender: false,
  previewRenderer: { kind: "2d" },
  previewRenderers: [{
    warmupShaderScene(scene) {
      const bankIds = scene.layers
        .flatMap((layer) => [layer.gpu, layer.transition?.gpu])
        .filter(Boolean)
        .map((gpu) => gpuBanksByName[gpu.functionName]);
      warmedSceneBanks.push(Array.from(new Set(bankIds)).sort((a, b) => a - b).join(","));
      return true;
    },
    isShaderSceneReady: () => true
  }],
  loadModule: async (path) => {
    const file = Object.keys(gpuBanksByName).find((name) => path.includes(name));
    return file ? { gpu: { functionName: file } } : null;
  },
  gpuSceneBankId: (gpu) => gpuBanksByName[gpu.functionName],
  createGpuWarmupSceneDeps: {
    manualPaletteColorSlots: 3,
    getState: () => state,
    getSettings: () => ({}),
    getBeatPosition: () => 0,
    getWidth: () => 64,
    getHeight: () => 32,
    getTime: () => 0,
    normalizedParams: (params) => params,
    layerTime: () => 0,
    getLayerVisibility: () => 1
  },
  rememberShaderWarmupScene() {},
  syncControls() {},
  setGpuReady() {},
  settingsRef: () => ({ gpuEnabled: true }),
  listsRef: () => ({
    l1Anims: ["l1-current.js", "l1-next.js"],
    l2Anims: ["l2-current.js", "l2-next.js"]
  }),
  chunkDefaults: { defaultChunkSize: 64, defaultYieldMs: 0 }
});
await gpuPrewarmHelpers.prewarmAllGpuCombos(() => {}, { maxPairCount: 32, chunkSize: 64, yieldMs: 0 });
assert.ok(warmedSceneBanks.includes("0,2"), "shell startup must warm GPU contexts even when its primary renderer is 2D");
assert.ok(warmedSceneBanks.includes("0,1,2"), "shell startup must prepare layer 1 switches before interaction");
assert.ok(warmedSceneBanks.includes("0,2,3"), "shell startup must prepare layer 2 switches before interaction");

let gpuWarmupOptions = null;
const shaderPreloadManager = createShaderPreloadManager({
  pathsForFolder: () => [],
  listsRef: () => ({ l1Anims: [], l2Anims: [], l1Palettes: [], l2Palettes: [] }),
  loadModule: async () => null,
  prewarmAllGpuCombos: async (_progress, options) => { gpuWarmupOptions = options; },
  startupStep() {},
  startupTimingState: {},
  warmupLayerPreviewShaders: async () => {},
  getGpuShaderStats: () => ({})
});
await shaderPreloadManager.startupPreloadAll({ compile: true });
assert.equal(gpuWarmupOptions.maxPairCount, 32, "startup must pass the bounded shader-bank cap to the GPU prewarmer");
console.log("Startup preload contract passed (modules load and GPU bank warmup stays bounded).");
