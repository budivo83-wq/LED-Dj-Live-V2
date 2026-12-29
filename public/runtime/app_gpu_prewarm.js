import { resolveModulePath } from "../core/module_loader.js";

export function buildGpuWarmupBankSets(values, maxSize = 4) {
  const bankIds = Array.from(new Set(values || []))
    .filter((bank) => Number.isInteger(bank) && bank >= 0)
    .sort((a, b) => a - b);
  const bankSets = [];
  const collect = (start, selected) => {
    if (selected.length) bankSets.push([...selected]);
    if (selected.length >= maxSize) return;
    for (let index = start; index < bankIds.length; index += 1) {
      selected.push(bankIds[index]);
      collect(index + 1, selected);
      selected.pop();
    }
  };
  collect(0, []);
  return bankSets;
}

// Exhaustive 1..4-bank coverage grows combinatorially and blocks ANGLE during
// startup. Keep complete coverage for offline tests; callers that explicitly
// request a cap can use this smaller fallback.
export function buildBoundedGpuWarmupBankSets(values, maxSets = 32) {
  const bankIds = Array.from(new Set(values || []))
    .filter((bank) => Number.isInteger(bank) && bank >= 0)
    .sort((a, b) => a - b);
  const limit = Math.max(1, Math.floor(Number(maxSets) || 32));
  const result = [];
  const seen = new Set();
  const add = (set) => {
    if (result.length >= limit || !set.length) return;
    const key = set.join(",");
    if (seen.has(key)) return;
    seen.add(key);
    result.push(set);
  };

  const singletonLimit = Math.min(bankIds.length, Math.ceil(limit / 2));
  for (let index = 0; index < singletonLimit; index += 1) {
    const bankIndex = singletonLimit === 1
      ? 0
      : Math.round(index * (bankIds.length - 1) / (singletonLimit - 1));
    add([bankIds[bankIndex], bankIds[bankIndex]]);
  }
  for (let index = 0; index < bankIds.length - 1; index += 1) {
    add([bankIds[index], bankIds[index + 1]]);
  }
  for (let index = 0; index < bankIds.length - 3; index += 1) {
    add(bankIds.slice(index, index + 4));
  }
  return result;
}

export function buildGpuRandomJumpWarmupBankSets(l1Values, l2Values, activeL1Bank, activeL2Bank, maxSets = 32) {
  const l1BankIds = Array.from(new Set(l1Values || []))
    .filter((bank) => Number.isInteger(bank) && bank >= 0)
    .sort((a, b) => a - b);
  const l2BankIds = Array.from(new Set(l2Values || []))
    .filter((bank) => Number.isInteger(bank) && bank >= 0)
    .sort((a, b) => a - b);
  const limit = Math.max(1, Math.floor(Number(maxSets) || 32));
  const result = [];
  const seen = new Set();
  const add = (banks) => {
    if (result.length >= limit) return;
    const set = Array.from(new Set(banks))
      .filter((bank) => Number.isInteger(bank) && bank >= 0)
      .sort((a, b) => a - b);
    if (!set.length) return;
    const key = set.join(",");
    if (seen.has(key)) return;
    seen.add(key);
    result.push(set);
  };

  add([activeL1Bank, activeL2Bank]);
  for (const targetBank of l1BankIds) add([targetBank, activeL2Bank]);
  for (const targetBank of l2BankIds) add([activeL1Bank, targetBank]);
  return result;
}

export function buildGpuSteadyWarmupBankSets(l1Values, l2Values) {
  const l1BankIds = Array.from(new Set(l1Values || []))
    .filter((bank) => Number.isInteger(bank) && bank >= 0)
    .sort((a, b) => a - b);
  const l2BankIds = Array.from(new Set(l2Values || []))
    .filter((bank) => Number.isInteger(bank) && bank >= 0)
    .sort((a, b) => a - b);
  const result = [];
  for (const l1Bank of l1BankIds) {
    for (const l2Bank of l2BankIds) result.push([l1Bank, l2Bank]);
  }
  return result;
}

export function createGpuPrewarmHelpers({
  disableShaderPrewarm,
  headless,
  shellViewOnly,
  forceCpuRender,
  previewRenderer,
  previewRenderers = [],
  startupRenderer = null,
  loadModule,
  gpuSceneBankId,
  createGpuWarmupSceneDeps,
  rememberShaderWarmupScene,
  syncControls,
  setGpuReady,
  settingsRef,
  listsRef,
  chunkDefaults
}) {
  function createWarmupManualPalette(manualPalette) {
    if (!manualPalette) {
      return { enabled: false, count: 0, colors: new Float32Array(createGpuWarmupSceneDeps.manualPaletteColorSlots) };
    }
    return {
      enabled: Boolean(manualPalette.enabled),
      count: Number(manualPalette.count || 0),
      colors: new Float32Array(manualPalette.colors || [])
    };
  }

  function createGpuWarmupScene(l1Gpu, l2Gpu, snapshot = null) {
    if (!l1Gpu?.functionName || !l2Gpu?.functionName) return null;
    const s = snapshot || {};
    const l1State = s.l1 || createGpuWarmupSceneDeps.getState().l1;
    const l2State = s.l2 || createGpuWarmupSceneDeps.getState().l2;
    const beat = createGpuWarmupSceneDeps.getBeatPosition();
    const state = createGpuWarmupSceneDeps.getState();
    const settings = createGpuWarmupSceneDeps.getSettings();
    return {
      enabled: s.enabled ?? true,
      width: createGpuWarmupSceneDeps.getWidth(),
      height: createGpuWarmupSceneDeps.getHeight(),
      time: s.time ?? createGpuWarmupSceneDeps.getTime(),
      beat: s.beat ?? beat,
      cross: s.cross ?? state.cross,
      master: s.master ?? state.master,
      gamma: s.gamma ?? settings.gamma,
      contrast: s.contrast ?? settings.contrast,
      brightnessLimit: s.brightnessLimit ?? settings.brightnessLimit,
      blendMode: s.blendMode ?? state.blendMode,
      blendTransition: null,
      fx1: s.fx1 || state.fx1,
      fx2: s.fx2 || state.fx2,
      fxMaster: s.fxMaster || state.fxMaster,
      fxMaster2: s.fxMaster2 || state.fxMaster2,
      layers: [
        {
          gpu: l1Gpu,
          params: createGpuWarmupSceneDeps.normalizedParams(l1State.params),
          time: createGpuWarmupSceneDeps.layerTime(l1State),
          master: l1State.master,
          visibility: createGpuWarmupSceneDeps.getLayerVisibility(l1State),
          mix: 1 - (s.cross ?? state.cross),
          paletteFile: l1State.paletteFile,
          mirrorX: l1State.mirrorX,
          mirrorY: l1State.mirrorY,
          manualPalette: createWarmupManualPalette(l1State.manualPalette),
          transition: null
        },
        {
          gpu: l2Gpu,
          params: createGpuWarmupSceneDeps.normalizedParams(l2State.params),
          time: createGpuWarmupSceneDeps.layerTime(l2State),
          master: l2State.master,
          visibility: createGpuWarmupSceneDeps.getLayerVisibility(l2State),
          mix: s.cross ?? state.cross,
          paletteFile: l2State.paletteFile,
          mirrorX: l2State.mirrorX,
          mirrorY: l2State.mirrorY,
          manualPalette: createWarmupManualPalette(l2State.manualPalette),
          transition: null
        }
      ]
    };
  }

  async function prewarmAllGpuCombos(onProgress, options = {}) {
    if (disableShaderPrewarm) return;
    if (forceCpuRender) return;
    const availableRenderers = (previewRenderers.length ? [...previewRenderers] : [previewRenderer])
      .filter(Boolean)
      .filter((renderer) => typeof renderer.warmupShaderScene === "function")
      .filter((renderer, index, list) => list.indexOf(renderer) === index);
    const renderers = options.warmupMode === "active-output-scene"
      ? [startupRenderer].filter((renderer) => renderer
        && typeof renderer.warmupShaderScene === "function")
      : availableRenderers;
    if (!renderers.length) return;
    const lists = listsRef();
    if (!Array.isArray(lists.l1Anims) || !Array.isArray(lists.l2Anims)) return;

    const l1Files = lists.l1Anims.filter(Boolean);
    const l2Files = lists.l2Anims.filter(Boolean);
    if (!l1Files.length || !l2Files.length) return;

    const l1Banks = new Map();
    const l2Banks = new Map();
    const l1Modules = new Map();
    const l2Modules = new Map();
    for (const file of l1Files) {
      const anim = await loadModule(resolveModulePath("l1_anims", file, lists.l1Anims));
      l1Modules.set(file, anim);
      if (anim?.gpu) {
        const bank = gpuSceneBankId(anim.gpu);
        if (!l1Banks.has(bank)) l1Banks.set(bank, anim);
      }
    }
    for (const file of l2Files) {
      const anim = await loadModule(resolveModulePath("l2_anims", file, lists.l2Anims));
      l2Modules.set(file, anim);
      if (anim?.gpu) {
        const bank = gpuSceneBankId(anim.gpu);
        if (!l2Banks.has(bank)) l2Banks.set(bank, anim);
      }
    }

    const maxPairCount = Number.isFinite(Number(options.maxPairCount))
      ? Math.max(1, Math.floor(Number(options.maxPairCount)))
      : null;
    const currentState = createGpuWarmupSceneDeps.getState();
    const activeL1 = l1Modules.get(currentState.l1?.animFile);
    const activeL2 = l2Modules.get(currentState.l2?.animFile);
    const activeL1Bank = activeL1?.gpu ? gpuSceneBankId(activeL1.gpu) : -1;
    const activeL2Bank = activeL2?.gpu ? gpuSceneBankId(activeL2.gpu) : -1;
    let bankSets;
    if (options.warmupMode === "active-output-scene") {
      bankSets = activeL1Bank >= 0 && activeL2Bank >= 0 ? [[activeL1Bank, activeL2Bank]] : [];
    } else if (options.warmupMode === "all-steady-pairs") {
      bankSets = buildGpuSteadyWarmupBankSets([...l1Banks.keys()], [...l2Banks.keys()]);
    } else if (maxPairCount === null) {
      bankSets = buildGpuWarmupBankSets([...l1Banks.keys(), ...l2Banks.keys()]);
    } else if (activeL1Bank >= 0 && activeL2Bank >= 0) {
      bankSets = buildGpuRandomJumpWarmupBankSets(
        [...l1Banks.keys()],
        [...l2Banks.keys()],
        activeL1Bank,
        activeL2Bank,
        maxPairCount
      );
    } else {
      bankSets = buildBoundedGpuWarmupBankSets([...l1Banks.keys(), ...l2Banks.keys()], maxPairCount);
    }
    // Startup compiles only the active output scene. Other scene pairs are
    // requested lazily through the renderer's parallel compiler.
    const sceneCount = Math.max(1, bankSets.length);
    const sceneLimit = maxPairCount === null ? sceneCount : Math.min(sceneCount, maxPairCount);
    const total = Math.max(1, sceneLimit);
    const chunkSize = Math.max(1, Number(options.chunkSize || chunkDefaults.defaultChunkSize));
    const yieldMs = Math.max(0, Number(options.yieldMs || chunkDefaults.defaultYieldMs));
    let done = 0;
    let warmedScenes = 0;
    onProgress?.(0, total);

    const transitionFor = (layer, previous, current) => ({
      gpu: previous.gpu,
      params: current.params,
      time: current.time,
      paletteFile: current.paletteFile,
      manualPalette: current.manualPalette,
      flip: current.flip,
      mirrorX: current.mirrorX,
      mirrorY: current.mirrorY,
      progress: 0.5
    });

    // The regular LED WebGL renderer has a synchronous scene warmup method.
    // The responsive startup path uses only the dedicated output context and
    // skips drivers without KHR_parallel_shader_compile.
    const yieldToBrowser = () => new Promise((resolve) => {
      try {
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(() => setTimeout(resolve, 0));
          return;
        }
      } catch {}
      setTimeout(resolve, 0);
    });

    const warmScene = async (scene) => {
      // Publish progress and yield so the startup overlay can repaint before
      // requesting shader work from the renderer.
      onProgress?.(done, total);
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (scene) {
        if (options.warmupMode !== "all-steady-pairs") rememberShaderWarmupScene(scene);
        let warmed = false;
        for (let rendererIndex = 0; rendererIndex < renderers.length; rendererIndex += 1) {
          const renderer = renderers[rendererIndex];
          onProgress?.(done + rendererIndex / Math.max(1, renderers.length), total);
          await yieldToBrowser();
          if (options.nonBlockingOnly && renderer.supportsAsyncShaderCompile !== true) {
            console.warn("[gpu-prewarm] parallel shader compile unavailable; using the safe output fallback");
            continue;
          }
          let rendererWarmed = renderer.warmupShaderScene?.(scene) === true;
          // Do not wait for driver compilation before READY. The output path
          // uses its safe fallback until the pending scene becomes available.
          if (!options.nonBlockingOnly && typeof renderer.isShaderSceneReady === "function") {
            for (let poll = 0; poll < 180 && !renderer.isShaderSceneReady(scene); poll += 1) {
              await yieldToBrowser();
            }
          }
          if (!options.nonBlockingOnly && !rendererWarmed) {
            rendererWarmed = renderer.warmupShaderScene?.(scene) === true;
          }
          warmed = rendererWarmed || warmed;
        }
        if (warmed && settingsRef().gpuEnabled) setGpuReady(true);
      }
      done += 1;
      if (done % chunkSize === 0) {
        onProgress?.(done, total);
        await new Promise((resolve) => setTimeout(resolve, yieldMs));
      }
    };

    for (const banks of bankSets) {
      if (warmedScenes >= sceneLimit) break;
      const l1Current = l1Banks.get(banks[0]) || l2Banks.get(banks[0]);
      const l2Current = l2Banks.get(banks[1] ?? banks[0]) || l1Banks.get(banks[1] ?? banks[0]);
      const scene = createGpuWarmupScene(l1Current?.gpu, l2Current?.gpu);
      if (scene && banks[2] !== undefined) {
        const previous = l1Banks.get(banks[2]) || l2Banks.get(banks[2]);
        scene.layers[0].transition = transitionFor("l1", previous, scene.layers[0]);
      }
      if (scene && banks[3] !== undefined) {
        const previous = l2Banks.get(banks[3]) || l1Banks.get(banks[3]);
        scene.layers[1].transition = transitionFor("l2", previous, scene.layers[1]);
      }
      await warmScene(scene);
      warmedScenes += 1;
    }

    onProgress?.(total, total);
    syncControls();
  }

  function scheduleFullGpuPrewarm({ restart = false, hasStartedRef, setStarted, startDelayMs, interactiveChunkSize, interactiveYieldMs }) {
    // Startup only imports the catalog. There is intentionally no delayed full
    // matrix compiler: that path caused the first few frames to render and then
    // froze the live loop. Individual async renderer preparation owns misses.
    void restart;
    void hasStartedRef;
    void setStarted;
    void startDelayMs;
    void interactiveChunkSize;
    void interactiveYieldMs;
  }

  return {
    createGpuWarmupScene,
    prewarmAllGpuCombos,
    scheduleFullGpuPrewarm
  };
}
