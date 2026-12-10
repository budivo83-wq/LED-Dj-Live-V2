import { resolveModulePath } from "../core/module_loader.js";

export function buildGpuWarmupBankSets(values, maxSize = 3) {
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

export function createGpuPrewarmHelpers({
  disableShaderPrewarm,
  headless,
  shellViewOnly,
  forceCpuRender,
  previewRenderer,
  previewRenderers = [],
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
    if (!previewRenderer.warmupShaderScene || forceCpuRender) return;
    const lists = listsRef();
    if (!Array.isArray(lists.l1Anims) || !Array.isArray(lists.l2Anims)) return;

    const l1Files = lists.l1Anims.filter(Boolean);
    const l2Files = lists.l2Anims.filter(Boolean);
    if (!l1Files.length || !l2Files.length) return;

    const l1Banks = new Map();
    const l2Banks = new Map();
    for (const file of l1Files) {
      const anim = await loadModule(resolveModulePath("l1_anims", file, lists.l1Anims));
      if (anim?.gpu) {
        const bank = gpuSceneBankId(anim.gpu);
        if (!l1Banks.has(bank)) l1Banks.set(bank, anim);
      }
    }
    for (const file of l2Files) {
      const anim = await loadModule(resolveModulePath("l2_anims", file, lists.l2Anims));
      if (anim?.gpu) {
        const bank = gpuSceneBankId(anim.gpu);
        if (!l2Banks.has(bank)) l2Banks.set(bank, anim);
      }
    }

    const bankSets = buildGpuWarmupBankSets([...l1Banks.keys(), ...l2Banks.keys()]);
    // Each canonical bank set maps to one program. Sets of one/two cover steady
    // scenes and sets of three cover every individual layer fade.
    const sceneCount = Math.max(1, bankSets.length);
    const maxPairCount = Number.isFinite(Number(options.maxPairCount))
      ? Math.max(1, Math.floor(Number(options.maxPairCount)))
      : sceneCount;
    const sceneLimit = Math.min(sceneCount, maxPairCount);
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

    const renderers = [previewRenderer, ...previewRenderers]
      .filter(Boolean)
      .filter((renderer, index, list) => list.indexOf(renderer) === index);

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
      // Publish the current item before entering synchronous WebGL compilation
      // and yield once so the startup overlay can repaint instead of appearing
      // frozen during a long driver compile.
      onProgress?.(done, total);
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (scene) {
        rememberShaderWarmupScene(scene);
        let warmed = false;
        for (let rendererIndex = 0; rendererIndex < renderers.length; rendererIndex += 1) {
          const renderer = renderers[rendererIndex];
          onProgress?.(done + rendererIndex / Math.max(1, renderers.length), total);
          await yieldToBrowser();
          warmed = renderer.warmupShaderScene?.(scene) === true || warmed;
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
    if (disableShaderPrewarm) return;
    if (restart) setStarted(false);
    if (hasStartedRef()) return;
    if (!headless || shellViewOnly || forceCpuRender || !previewRenderer.warmupShaderScene) return;
    setStarted(true);
    globalThis.window.setTimeout(() => {
      prewarmAllGpuCombos(null, {
        // The active scene is already warmed before READY. A post-READY full
        // matrix compile blocks the hidden output frame loop in bursts, so keep
        // this background pass to one representative pair only.
        maxPairCount: 1,
        chunkSize: interactiveChunkSize,
        yieldMs: interactiveYieldMs
      }).catch((error) => console.warn("GPU prewarm failed", error));
    }, startDelayMs);
  }

  return {
    createGpuWarmupScene,
    prewarmAllGpuCombos,
    scheduleFullGpuPrewarm
  };
}
