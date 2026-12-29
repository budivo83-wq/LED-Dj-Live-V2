import assert from "node:assert/strict";
import { LOCAL_MODULE_MANIFEST, getLocalModuleFiles } from "../public/runtime/local_module_manifest.js";
import { createModuleLoader, pathsForFolder, resolveModulePath, canonicalModulePath } from "../public/core/module_loader.js";
import { createShaderPreloadManager } from "../public/runtime/shader_preload_manager.js";

const animationFolders = ["l1_anims", "l2_anims"];
const paletteFolders = ["l1_palettes", "l2_palettes"];
const l1Animations = getLocalModuleFiles("l1_anims");
const l2Animations = getLocalModuleFiles("l2_anims");
const l1Palettes = getLocalModuleFiles("l1_palettes");
const l2Palettes = getLocalModuleFiles("l2_palettes");

function unique(values) {
  return [...new Set(values)];
}

function assertUniqueList(name, values) {
  assert.equal(values.length, unique(values).length, `${name} contains duplicate selector entries`);
}

for (const folder of [...animationFolders, ...paletteFolders]) {
  assert.ok(Array.isArray(LOCAL_MODULE_MANIFEST[folder]), `${folder} is missing from local manifest`);
  assertUniqueList(folder, getLocalModuleFiles(folder));
}

assert.deepEqual(l1Animations, l2Animations, "L1/L2 animation selectors have diverged");
assert.deepEqual(l1Palettes, l2Palettes, "L1/L2 palette selectors have diverged");

const animationPaths = animationFolders.flatMap((folder) =>
  pathsForFolder(folder, getLocalModuleFiles(folder))
);
const palettePaths = paletteFolders.flatMap((folder) =>
  pathsForFolder(folder, getLocalModuleFiles(folder))
);

assert.equal(animationPaths.length, 90, "unexpected logical animation selector count");
assert.equal(unique(animationPaths).length, 45, "L1/L2 animations are not deduplicated canonically");
assert.equal(palettePaths.length, 88, "unexpected logical palette selector count");
assert.equal(unique(palettePaths).length, 44, "L1/L2 palettes are not deduplicated canonically");
assert.ok(animationPaths.every((path) => path.startsWith("l1_anims/")), "an L2 animation escaped the L1 alias");
assert.ok(palettePaths.every((path) => path.startsWith("l1_palettes/")), "an L2 palette escaped the L1 alias");

const moduleLoader = createModuleLoader();
const failedModules = [];
const gpuNames = new Set();

for (const file of l1Animations) {
  const path = resolveModulePath("l1_anims", file, l1Animations);
  const module = await moduleLoader.loadModule(path);
  const gpuName = String(module?.gpu?.functionName || "");
  const gpuCode = String(module?.gpu?.code || "");
  const braceBalance = (gpuCode.match(/{/g) || []).length - (gpuCode.match(/}/g) || []).length;
  const validGpu = module
    && /^gpuShader[A-Za-z0-9_]+$/.test(gpuName)
    && !gpuNames.has(gpuName)
    && gpuCode.length > 0
    && braceBalance === 0
    && gpuCode.includes(`${gpuName}(`)
    && typeof module.render === "function";
  if (!validGpu) {
    failedModules.push(path);
  } else {
    gpuNames.add(gpuName);
  }
}

for (const file of l1Palettes) {
  const path = resolveModulePath("l1_palettes", file, l1Palettes);
  const module = await moduleLoader.loadModule(path);
  if (!module || typeof module.color !== "function") failedModules.push(path);
}

assert.deepEqual(failedModules, [], `selector modules failed validation: ${failedModules.join(", ")}`);
assert.equal(gpuNames.size, l1Animations.length, "selector GPU function names are missing or duplicated");

const preloaded = [];
const startupTimingState = {};
let activeLoads = 0;
let maxConcurrentLoads = 0;
let prewarmSawCompleteCatalog = false;
const preloadManager = createShaderPreloadManager({
  pathsForFolder,
  listsRef: () => ({
    l1Anims: l1Animations,
    l2Anims: l2Animations,
    l1Palettes,
    l2Palettes
  }),
  loadModule: async (path) => {
    activeLoads += 1;
    maxConcurrentLoads = Math.max(maxConcurrentLoads, activeLoads);
    await new Promise((resolve) => setTimeout(resolve, 1));
    preloaded.push(path);
    activeLoads -= 1;
    return {};
  },
  startupStep() {},
  startupTimingState,
  prewarmAllGpuCombos: async () => {
    prewarmSawCompleteCatalog = preloaded.length === 89 && activeLoads === 0;
  },
  warmupLayerPreviewShaders: async () => {},
  getGpuShaderStats: () => ({})
});

await preloadManager.startupPreloadAll({ compile: true });
const preloadedCanonical = preloaded.map(canonicalModulePath);
assert.equal(preloaded.length, 89, "preload did not visit every canonical selector path exactly once");
assert.equal(unique(preloadedCanonical).length, 89, "preload canonical path count is incorrect");
assert.ok(preloaded.every((path) => path && !path.endsWith("/")), "preload generated an empty module path");
assert.equal(maxConcurrentLoads, 6, "startup module imports must use bounded parallel batches");
assert.equal(prewarmSawCompleteCatalog, true, "GPU prewarm must not start before the entire module catalog is loaded");
assert.equal(preloadManager.getStatus().moduleDone, 89, "module progress must count the complete canonical catalog");
assert.equal(preloadManager.getStatus().phase, "ready", "preload did not reach ready");

console.log(`Selector shader loading: PASS (${l1Animations.length} animations, ${l1Palettes.length} palettes, ${preloaded.length} canonical modules, bounded concurrency ${maxConcurrentLoads}).`);
