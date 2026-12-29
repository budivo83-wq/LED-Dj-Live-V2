import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { LOCAL_MODULE_MANIFEST as clientManifest } from "../public/runtime/local_module_manifest.js";
import { LOCAL_MODULE_MANIFEST as serverManifest } from "../src/server/local_module_manifest.js";
import { buildGpuWarmupBankSets, createGpuPrewarmHelpers } from "../public/runtime/app_gpu_prewarm.js";
import { gpuSceneBankId } from "../public/gpu_renderer.js";

const params = [0.42, 0.63, 0.57, 0.71];
const points = [
  [0.08, 0.12], [0.25, 0.75], [0.5, 0.5], [0.72, 0.31],
  [0.91, 0.86], [0.43, 0.18], [0.64, 0.92], [0.15, 0.47]
];
const clientL1 = clientManifest.l1_anims;
const clientL2 = clientManifest.l2_anims;
const serverL1 = serverManifest.l1_anims;
const serverL2 = serverManifest.l2_anims;
const dataLibrary = JSON.parse(await readFile(new URL("../data/animation-library.json", import.meta.url), "utf8"));
const dataItems = Array.isArray(dataLibrary?.items) ? dataLibrary.items : [];
const dataByFile = new Map(dataItems.map((item) => [item.file, item]));

assert.equal(new Set(clientL1).size, clientL1.length, "client L1 manifest contains duplicates");
assert.equal(new Set(clientL2).size, clientL2.length, "client L2 manifest contains duplicates");
assert.deepEqual(new Set(clientL1), new Set(clientL2), "client layer manifests differ");
assert.deepEqual(new Set(clientL1), new Set(serverL1), "client/server L1 manifests differ");
assert.deepEqual(new Set(clientL2), new Set(serverL2), "client/server L2 manifests differ");
assert.deepEqual(new Set(dataItems.map((item) => item.file)), new Set(clientL1), "data catalog and selector manifest differ");
assert.ok(dataItems.every((item) => item.tags?.includes("gpu") && !item.tags?.includes("cpu")), "data catalog contains non-GPU animation tags");
assert.ok(dataItems.every((item) => /^gpu-[0-9a-f]{12}$/.test(String(item.gallery?.cacheKey || ""))), "data catalog contains invalid shader cache fingerprints");

const failures = [];
const staticCpuAnimations = [];
const loadedModules = new Map();
for (const file of clientL1) {
  try {
    await access(new URL("../public/l1_anims/" + file, import.meta.url));
    const animation = await import("../public/l1_anims/" + file);
    loadedModules.set("l1_anims/" + file, animation);
    assert.ok(Array.isArray(animation.meta?.params), "missing parameter metadata");
    assert.equal(typeof animation.render, "function", "missing CPU render()");
    assert.ok(animation.gpu?.functionName && animation.gpu?.code, "missing GPU descriptor");
    assert.equal(dataByFile.get(file)?.gallery?.cacheKey?.startsWith("gpu-"), true, "missing GPU cache fingerprint");
    let visible = 0;
    let changed = 0;
    for (const [x, y] of points) {
      const first = animation.render(x, y, 0.37, params);
      const second = animation.render(x, y, 2.13, params);
      const firstValues = Array.isArray(first) || ArrayBuffer.isView(first) ? Array.from(first) : [first];
      const secondValues = Array.isArray(second) || ArrayBuffer.isView(second) ? Array.from(second) : [second];
      assert.ok(firstValues.length === 1 || firstValues.length === 3, "render() must return scalar or RGB");
      assert.equal(secondValues.length, firstValues.length, "render() changed its output shape");
      for (const sample of [firstValues, secondValues]) {
        assert.ok(sample.every(value => Number.isFinite(value) && value >= 0 && value <= 255),
          "render() returned invalid values");
        visible += sample.reduce((sum, value) => sum + value, 0);
      }
      changed += firstValues.reduce((sum, value, index) => sum + Math.abs(value - secondValues[index]), 0);
    }
    assert.ok(visible > 0.000001, "animation is black at all audit samples");
    if (changed <= 0.000001) staticCpuAnimations.push(file);
  } catch (error) {
    failures.push(file + ": " + error.message);
  }
}

assert.deepEqual(failures, [], failures.join("\n"));
assert.deepEqual(staticCpuAnimations, [], "static CPU animation fallbacks: " + staticCpuAnimations.join(", "));
const gpuNames = clientL1.map((file) => loadedModules.get("l1_anims/" + file)?.gpu?.functionName).filter(Boolean);
assert.equal(new Set(gpuNames).size, gpuNames.length, "GPU catalog contains duplicate function names");
const bankSets = buildGpuWarmupBankSets([0, 1, 2, 3, 4]);
assert.equal(bankSets.length, 30, "five banks must produce all 1-4 bank transition programs");
assert.ok(bankSets.some(set => set.join(",") === "0,1,2"), "three-bank fade program is missing");
assert.ok(bankSets.some(set => set.join(",") === "0,1,2,3"), "four-bank fade program is missing");
const layerState = {
  params: [0.5, 0.5, 0.5, 0.5], master: 1, paletteFile: "aurora_voltage.js",
  mirrorX: false, mirrorY: false, reverse: false, manualPalette: null
};
const state = {
  l1: { ...layerState }, l2: { ...layerState }, cross: 0.5, master: 1,
  blendMode: "add", fx1: {}, fx2: {}, fxMaster: {}, fxMaster2: {}
};
const warmedBankSets = [];
const prewarm = createGpuPrewarmHelpers({
  disableShaderPrewarm: false, headless: false, shellViewOnly: false, forceCpuRender: false,
  previewRenderer: {
    warmupShaderScene(scene) {
      const banks = [
        gpuSceneBankId(scene.layers[0].gpu), gpuSceneBankId(scene.layers[1].gpu),
        gpuSceneBankId(scene.layers[0].transition?.gpu), gpuSceneBankId(scene.layers[1].transition?.gpu)
      ].filter(bank => bank >= 0);
      warmedBankSets.push(Array.from(new Set(banks)).sort((a, b) => a - b).join(","));
      return true;
    }
  },
  previewRenderers: [],
  loadModule: async path => loadedModules.get(path) || null,
  gpuSceneBankId,
  createGpuWarmupSceneDeps: {
    manualPaletteColorSlots: 9, getState: () => state,
    getSettings: () => ({ gamma: 1, brightnessLimit: 1 }),
    getWidth: () => 30, getHeight: () => 10, getTime: () => 0,
    getBeatPosition: () => 0, normalizedParams: params => params,
    layerTime: () => 0, getLayerVisibility: () => 1
  },
  rememberShaderWarmupScene() {}, syncControls() {}, setGpuReady() {},
  settingsRef: () => ({ gpuEnabled: true }),
  listsRef: () => ({ l1Anims: clientL1, l2Anims: clientL2 }),
  chunkDefaults: { defaultChunkSize: 50, defaultYieldMs: 0 }
});
await prewarm.prewarmAllGpuCombos();
const actualBanks = Array.from(new Set(clientL1.map(file => gpuSceneBankId(loadedModules.get("l1_anims/" + file).gpu))));
const expectedWarmSets = buildGpuWarmupBankSets(actualBanks).map(set => set.join(","));
assert.deepEqual(warmedBankSets, expectedWarmSets, "startup does not warm every individual transition bank set");
console.log("Animation library health passed (" + clientL1.length
  + " modules, both layers, CPU/GPU validation; static CPU fallbacks: "
  + staticCpuAnimations.join(", ") + ").");
