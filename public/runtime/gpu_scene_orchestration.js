const EMPTY_MANUAL_PALETTE = Object.freeze({ enabled: false, count: 0, colors: new Float32Array(9) });
import { audioReactiveParams, getAudioReactiveState } from "./audio_reactive_state.js";
import { getAudioPerformanceFrame } from "./audio_frame.js";
import { createPhasePreservingTime } from "./phase_preserving_time.js";
const normalizedParamsCache = new WeakMap();
const phasePreservingTime = createPhasePreservingTime();
let lastAudioPerformanceDiagnosticsAt = -Infinity;

function cachedNormalizedParams(params, normalize) {
  if (!params || (typeof params !== "object" && typeof params !== "function")) return normalize(params);
  const cached = normalizedParamsCache.get(params);
  if (cached && cached.normalize === normalize && cached.source.length === params.length) {
    let unchanged = true;
    for (let index = 0; index < params.length; index += 1) {
      if (!Object.is(cached.source[index], params[index])) { unchanged = false; break; }
    }
    if (unchanged) return cached.normalized;
  }
  const normalized = normalize(params);
  normalizedParamsCache.set(params, { source: Array.from(params), normalized, normalize });
  return normalized;
}

export function createGpuSceneCandidateRuntime(deps, options = {}) {
  const {
    forceCpuRender,
    state,
    previewRenderer,
    modules,
    transitions,
    transitionProgress,
    easeInOut,
    normalizedParams,
    layerTime,
    getLayerVisibility,
    normalizeManualPalette,
    normalizeManualPaletteActive,
    activeManualPaletteColors,
    hexToRgb,
    clamp01,
    clampInt,
    width,
    height,
    time,
    beat,
    settings
  } = deps;

  if (forceCpuRender) return null;
  if (!state.enabled && !options.forceEnabled) return { enabled: false };
  if (!previewRenderer.drawShaderScene) return null;
  if (!modules.l1.anim?.gpu || !modules.l2.anim?.gpu) return null;

  const transitionSource = options.transitionOverrides || transitions;
  const audioFrame = getAudioPerformanceFrame(undefined, {
    l1Level: state.l1.master,
    l2Level: state.l2.master,
    crossfader: state.cross,
    fx1Amount: state.fx1?.amount,
    fx1Rate: state.fx1?.rate,
    fx2Amount: state.fx2?.amount,
    fx2Rate: state.fx2?.rate,
    masterFxAmount: state.fxMaster?.amount,
    masterFxRate: state.fxMaster?.rate
  });
  const audio = audioFrame.audio;
  const paletteDeps = { normalizeManualPalette, normalizeManualPaletteActive,
    activeManualPaletteColors, hexToRgb, clamp01, clampInt };
  const sceneDeps = {
    state,
    modules,
    audio,
    shaderAudio: audioFrame.shader,
    shaderTargets: audioFrame.targetBus,
    shaderLayerTargets: audioFrame.layerTargets,
    getLayerVisibility,
    transitions: transitionSource,
    transitionProgress,
    easeInOut,
    normalizedParams,
    layerTime,
    time,
    manualPalette: (palette) => gpuManualPalettePayload(palette, paletteDeps)
  };
  const l1Transition = gpuLayerTransitionScene("l1", sceneDeps);
  const l2Transition = gpuLayerTransitionScene("l2", sceneDeps);
  if (l1Transition === false || l2Transition === false) return null;

  const blendTransition = gpuBlendTransitionScene({ transitions: transitionSource, transitionProgress, easeInOut });

  const safeBrightnessLimit = Number(globalThis?.__ledRaspiSafeLiveState?.brightnessLimit || 0);
  // Audio must not impose a hidden brightness/strobe limit. Those values are
  // controlled by Performance/Settings; audio modulation enters only through
  // explicit Audio Router routes below.
  const configuredBrightnessLimit = Number(settings.brightnessLimit || 1);
  const brightnessLimit = safeBrightnessLimit > 0
    ? Math.min(configuredBrightnessLimit, safeBrightnessLimit)
    : configuredBrightnessLimit;
  const masterMultiplier = audioFrame.masterMultiplier;
  const routerTargets = audioFrame.targets;
  if (performance.now() - lastAudioPerformanceDiagnosticsAt >= 250) {
    lastAudioPerformanceDiagnosticsAt = performance.now();
    try {
      globalThis.leddjAudioPerformanceDiagnostics = Object.freeze({
        profile: String(globalThis.leddjGetAudioRouterConfig?.().preset || 'custom'),
        directShaderAudioActive: false,
        routerActive: audioFrame.routerActive,
        activeRouteCount: audioFrame.routeCount,
        audioReactiveEnabled: audioFrame.routerActive,
        masterEnabled: audioFrame.diagnostics.activeTargets.includes('master'),
        masterContribution: Math.max(0, masterMultiplier - 1),
        finalOutputMultiplier: Number(state.master || 0) * masterMultiplier,
        brightnessLimit,
        // Keep diagnostics aligned with the same routed target used by the
        // Generator.  A hard-coded false made an active Allow drop scenes
        // route look disconnected in Performance even when Generator used it.
        allowDropScenes: routerTargets.allowDropScenes === true,
        updatedAt: Date.now()
      });
    } catch {}
  }
  const safeFx = (fx) => fx;
  return {
    enabled: options.forceEnabled ? true : state.enabled,
    width,
    height,
    time,
    beat,
    // Shared GPU audio contract: [bass, mid, treble, energy] and
    // [beatPulse, onset, bpm/240, confidence].
    audio,
    cross: routerTargets.crossfader ?? state.cross,
    baseMaster: state.master,
    master: state.master * masterMultiplier,
    gamma: settings.gamma,
    contrast: settings.contrast,
    brightnessLimit,
    blendMode: state.blendMode,
    blendTransition,
    fx1: safeFx({ ...state.fx1, amount: routerTargets.fx1Amount ?? state.fx1?.amount, rate: routerTargets.fx1Rate ?? state.fx1?.rate }),
    fx2: safeFx({ ...state.fx2, amount: routerTargets.fx2Amount ?? state.fx2?.amount, rate: routerTargets.fx2Rate ?? state.fx2?.rate }),
    fxMaster: safeFx({ ...state.fxMaster, amount: routerTargets.masterFxAmount ?? state.fxMaster?.amount, rate: routerTargets.masterFxRate ?? state.fxMaster?.rate }),
    fxMaster2: safeFx(state.fxMaster2),
    layers: [
      gpuLayerScene("l1", 1 - (routerTargets.crossfader ?? state.cross), state.l1.flash || state.fx1.flash, l1Transition, sceneDeps, routerTargets.l1Level),
      gpuLayerScene("l2", routerTargets.crossfader ?? state.cross, state.l2.flash || state.fx2.flash, l2Transition, sceneDeps, routerTargets.l2Level)
    ]
  };
}

export function canUseGpuRenderRuntime(deps) {
  const { forceCpuRender, gpuModeValue, settings } = deps;
  return !forceCpuRender && gpuModeValue(settings.gpuMode, settings.gpuEnabled ? "auto" : "cpu") !== "cpu";
}

// Reuse the compiled scene during a temporary fallback, but never reuse its
// already-modulated parameters as the input for another audio update.
export function refreshGpuSceneRuntime(scene, time, audio = getAudioReactiveState()) {
  const refreshedAudioFrame = getAudioPerformanceFrame(audio, {
    l1Level: scene.layers?.[0]?.master ?? 1,
    l2Level: scene.layers?.[1]?.master ?? 1,
    crossfader: scene.cross ?? 0.5,
    fx1Amount: scene.fx1?.amount,
    fx1Rate: scene.fx1?.rate,
    fx2Amount: scene.fx2?.amount,
    fx2Rate: scene.fx2?.rate,
    masterFxAmount: scene.fxMaster?.amount,
    masterFxRate: scene.fxMaster?.rate
  });
  audio = refreshedAudioFrame.audio;
  const refreshLayer = (layer) => ({
    ...layer,
    shaderTargets: refreshedAudioFrame.layerTargets?.[layer.layerKey] || layer.shaderTargets,
    time: phasePreservingTime(layer, layer.beatSync ? Math.floor(time) : time, layer.baseParams, layer.audioName),
    params: layer.baseParams
      ? audioReactiveParams(layer.audioName, layer.baseParams, audio)
      : layer.params,
    ...(layer.transition ? { transition: refreshLayer(layer.transition) } : {})
  });
  return {
    ...scene,
    audio,
    shaderAudio: refreshedAudioFrame.shader,
    shaderTargets: refreshedAudioFrame.targetBus,
    shaderLayerTargets: refreshedAudioFrame.layerTargets,
    time,
    beat: time,
    master: scene.baseMaster == null ? scene.master : scene.baseMaster * refreshedAudioFrame.masterMultiplier,
    layers: scene.layers.map(refreshLayer)
  };
}

export function shouldTryGpuAutoSwitchRuntime(deps, now) {
  const { canUseGpuRender, gpuModeValue, settings, gpuReady, previewRenderer, gpuWarmupAttemptAt } = deps;
  if (!canUseGpuRender()) return false;
  if (gpuModeValue(settings.gpuMode, "auto") !== "auto") return false;
  if (gpuReady) return false;
  if (!previewRenderer.warmupShaderScene) return false;
  if (now - gpuWarmupAttemptAt < 500) return false;
  return true;
}

function gpuLayerScene(layerKey, crossMix, forceFullMix, transition, deps, routedLevel = 1) {
  const { state, modules, normalizedParams, time, getLayerVisibility, manualPalette, audio, shaderLayerTargets } = deps;
  const layerState = state[layerKey];
  const baseParams = cachedNormalizedParams(layerState.params, normalizedParams);
  const audioName = modules[layerKey].anim.name || modules[layerKey].anim.meta?.name || layerState.animFile;
  return {
    layerKey,
    gpu: modules[layerKey].anim.gpu,
    baseParams,
    audioName,
    beatSync: Boolean(layerState.beatSync),
    params: audioReactiveParams(audioName, baseParams, audio),
    shaderTargets: shaderLayerTargets?.[layerKey] || deps.shaderTargets || {},
    // GPU rendering must use the live render tick. layerTime() is also used
    // by the CPU compositor and may contain a cached frame timestamp.
    time: phasePreservingTime(layerState, layerState.beatSync ? Math.floor(time) : time, baseParams, audioName),
    master: layerState.master * routedLevel,
    visibility: getLayerVisibility(layerState),
    mix: forceFullMix ? 1 : crossMix,
    paletteFile: layerState.paletteFile,
    manualPalette: manualPalette(layerState.manualPalette),
    flip: layerState.reverse,
    mirrorX: layerState.mirrorX,
    mirrorY: layerState.mirrorY,
    transition
  };
}

function gpuLayerTransitionScene(layerKey, deps) {
  const { transitions, transitionProgress, easeInOut, normalizedParams, time, manualPalette, audio, shaderLayerTargets } = deps;
  const transition = transitions[layerKey];
  if (!transition) return null;

  const progress = transitionProgress(transition);
  if (progress >= 1) return null;

  if (!transition.modules?.anim?.gpu) return false;

  const baseParams = cachedNormalizedParams(transition.state.params, normalizedParams);
  const audioName = transition.modules.anim.name || transition.modules.anim.meta?.name || transition.state.animFile;
  return {
    layerKey,
    gpu: transition.modules.anim.gpu,
    baseParams,
    audioName,
    beatSync: Boolean(transition.state.beatSync),
    params: audioReactiveParams(audioName, baseParams, audio),
    shaderTargets: shaderLayerTargets?.[layerKey] || deps.shaderTargets || {},
    time: phasePreservingTime(transition.state, transition.state.beatSync ? Math.floor(time) : time, baseParams, audioName),
    paletteFile: transition.state.paletteFile,
    manualPalette: manualPalette(transition.state.manualPalette),
    flip: transition.state.reverse,
    mirrorX: transition.state.mirrorX,
    mirrorY: transition.state.mirrorY,
    progress: easeInOut(progress)
  };
}

function gpuManualPalettePayload(palette, deps) {
  const {
    normalizeManualPalette,
    normalizeManualPaletteActive,
    activeManualPaletteColors,
    hexToRgb,
    clamp01,
    clampInt
  } = deps;
  const enabled = Boolean(palette?.enabled);
  if (!enabled) return EMPTY_MANUAL_PALETTE;
  const colors = new Float32Array(9);

  const normalized = normalizeManualPalette(palette);
  const active = normalizeManualPaletteActive(palette);
  const selected = clampInt(palette?.selected ?? 0, 0, 2, 0);
  const activeHex = activeManualPaletteColors({ colors: normalized, active, selected });
  const limited = activeHex.slice(0, 3);

  for (let index = 0; index < limited.length; index += 1) {
    const [r, g, b] = hexToRgb(limited[index]);
    const offset = index * 3;
    colors[offset] = clamp01(r / 255);
    colors[offset + 1] = clamp01(g / 255);
    colors[offset + 2] = clamp01(b / 255);
  }

  return {
    enabled: true,
    count: limited.length,
    colors
  };
}

function gpuBlendTransitionScene(deps) {
  const { transitions, transitionProgress, easeInOut } = deps;
  const transition = transitions.blend;
  if (!transition) return null;

  const progress = transitionProgress(transition);
  if (progress >= 1) return null;

  return {
    mode: transition.mode,
    progress: easeInOut(progress)
  };
}
