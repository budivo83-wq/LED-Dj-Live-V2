const EMPTY_MANUAL_PALETTE = Object.freeze({ enabled: false, count: 0, colors: new Float32Array(9) });
import { audioReactiveMaster, audioReactiveParams, getAudioReactiveState } from "./audio_reactive_state.js";
import { getAudioControlConfig } from "./audio_control_profiles.js";
import { createPhasePreservingTime } from "./phase_preserving_time.js";
const normalizedParamsCache = new WeakMap();
const phasePreservingTime = createPhasePreservingTime();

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
  const audio = getAudioReactiveState();
  const audioControl = globalThis.leddjAudioControlConfig || getAudioControlConfig();
  const paletteDeps = { normalizeManualPalette, normalizeManualPaletteActive,
    activeManualPaletteColors, hexToRgb, clamp01, clampInt };
  const sceneDeps = {
    state,
    modules,
    audio,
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
  const configuredBrightnessLimit = Math.min(Number(settings.brightnessLimit || 1), Number(audioControl.maxBrightness ?? 1));
  const brightnessLimit = safeBrightnessLimit > 0
    ? Math.min(configuredBrightnessLimit, safeBrightnessLimit)
    : configuredBrightnessLimit;
  const safeFx = (fx) => {
    if (!fx || typeof fx !== 'object') return fx;
    const isStrobe = fx.mode === 'strobe' || fx.mode === 'strobeGate';
    return isStrobe ? { ...fx, rate: Math.min(Number(fx.rate || 0), Number(audioControl.maxStrobeRate ?? 1)) } : fx;
  };
  return {
    enabled: options.forceEnabled ? true : state.enabled,
    width,
    height,
    time,
    beat,
    // Shared GPU audio contract: [bass, mid, treble, energy] and
    // [beatPulse, onset, bpm/240, confidence].
    audio,
    cross: state.cross,
    baseMaster: state.master,
    master: state.master * audioReactiveMaster(audio),
    gamma: settings.gamma,
    brightnessLimit,
    blendMode: state.blendMode,
    blendTransition,
    fx1: safeFx(state.fx1),
    fx2: safeFx(state.fx2),
    fxMaster: safeFx(state.fxMaster),
    fxMaster2: safeFx(state.fxMaster2),
    layers: [
      gpuLayerScene("l1", 1 - state.cross, state.l1.flash || state.fx1.flash, l1Transition, sceneDeps),
      gpuLayerScene("l2", state.cross, state.l2.flash || state.fx2.flash, l2Transition, sceneDeps)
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
  const refreshLayer = (layer) => ({
    ...layer,
    time: phasePreservingTime(layer, layer.beatSync ? Math.floor(time) : time, layer.baseParams, layer.audioName),
    params: layer.baseParams
      ? audioReactiveParams(layer.audioName, layer.baseParams, audio)
      : layer.params,
    ...(layer.transition ? { transition: refreshLayer(layer.transition) } : {})
  });
  return {
    ...scene,
    audio,
    time,
    beat: time,
    master: scene.baseMaster == null ? scene.master : scene.baseMaster * audioReactiveMaster(audio),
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

function gpuLayerScene(layerKey, crossMix, forceFullMix, transition, deps) {
  const { state, modules, normalizedParams, time, getLayerVisibility, manualPalette, audio } = deps;
  const layerState = state[layerKey];
  const baseParams = cachedNormalizedParams(layerState.params, normalizedParams);
  const audioName = modules[layerKey].anim.name || modules[layerKey].anim.meta?.name || layerState.animFile;
  return {
    gpu: modules[layerKey].anim.gpu,
    baseParams,
    audioName,
    beatSync: Boolean(layerState.beatSync),
    params: audioReactiveParams(audioName, baseParams, audio),
    // GPU rendering must use the live render tick. layerTime() is also used
    // by the CPU compositor and may contain a cached frame timestamp.
    time: phasePreservingTime(layerState, layerState.beatSync ? Math.floor(time) : time, baseParams, audioName),
    master: layerState.master,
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
  const { transitions, transitionProgress, easeInOut, normalizedParams, time, manualPalette, audio } = deps;
  const transition = transitions[layerKey];
  if (!transition) return null;

  const progress = transitionProgress(transition);
  if (progress >= 1) return null;

  if (!transition.modules?.anim?.gpu) return false;

  const baseParams = cachedNormalizedParams(transition.state.params, normalizedParams);
  const audioName = transition.modules.anim.name || transition.modules.anim.meta?.name || transition.state.animFile;
  return {
    gpu: transition.modules.anim.gpu,
    baseParams,
    audioName,
    beatSync: Boolean(transition.state.beatSync),
    params: audioReactiveParams(audioName, baseParams, audio),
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
