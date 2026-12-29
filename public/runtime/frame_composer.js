import { applySingleFxRuntime, applySingleFxRuntimeInto, blendWithModeRuntime, blendWithModeRuntimeInto } from "../fx_controls.js";

export const FRAME_COMPOSER_VERSION = "3B-extracted";

export function createFrameComposer(deps) {
  const {
    clamp01,
    easeInOut,
    getBeatPosition,
    getLayerVisibility,
    getLayerColor,
    getLayerState,
    getLayerRuntime,
    getTransitions,
    getTransitionProgress,
    getState,
    getVisualTime = () => performance.now() / 1000
  } = deps;

  // A blend transition is constant for every pixel in one composed frame.
  // Cache its progress once per frame; the old path called performance.now(),
  // fetched state and evaluated easing for every pixel during a fade.
  let frameBlend = { initialized: false, state: null, transition: null, mode: null, progress: 1 };
  let frameLayerRuntime = null;
  let frameLayerStates = null;
  let frameLayerVisibility = null;
  let frameBeat = null;
  const transitionPreviousColor = [0, 0, 0];
  const transitionCurrentColor = [0, 0, 0];
  const fxRuntimeDeps = {
    clamp01,
    getBeatPosition: () => frameBeat == null ? getVisualTime() : frameBeat
  };
  const blendRuntimeDeps = {
    clamp01,
    getBeatPosition: () => frameBeat == null ? getVisualTime() : frameBeat,
    state: null
  };

  function beginFrame() {
    frameLayerRuntime = getLayerRuntime();
    frameLayerRuntime?.beginFrame?.();
    const state = getState();
    // FX/blend animation uses a monotonic visual clock. Audio beat timing is
    // an input to Audio Router only and must not become an implicit clock.
    frameBeat = getVisualTime();
    frameLayerStates = {
      l1: getLayerState("l1"),
      l2: getLayerState("l2")
    };
    frameLayerVisibility = {
      l1: getLayerVisibility(frameLayerStates.l1),
      l2: getLayerVisibility(frameLayerStates.l2)
    };
    const transition = getTransitions()?.blend || null;
    const progress = transition ? getTransitionProgress(transition) : 1;
    frameBlend = {
      initialized: true,
      state,
      transition,
      mode: state?.blendMode,
      progress
    };
    blendRuntimeDeps.state = state;
  }

  function applyOutputCorrection(color) {
    const layerRuntime = frameLayerRuntime || getLayerRuntime();
    return layerRuntime ? layerRuntime.applyOutputCorrection(color) : color;
  }

  function applyOutputCorrectionInPlace(color, target) {
    const layerRuntime = frameLayerRuntime || getLayerRuntime();
    if (layerRuntime?.applyOutputCorrectionInPlace) {
      return layerRuntime.applyOutputCorrectionInPlace(color, target);
    }
    const corrected = layerRuntime ? layerRuntime.applyOutputCorrection(color) : color;
    target[0] = corrected[0];
    target[1] = corrected[1];
    target[2] = corrected[2];
    return target;
  }

  function renderPixelColor(layerKey, x, y, mix) {
    const layerState = frameLayerStates?.[layerKey] || getLayerState(layerKey);
    if (!layerState) return [0, 0, 0];
    const visibility = frameLayerVisibility?.[layerKey] ?? getLayerVisibility(layerState);
    const gain = visibility * mix * layerState.master;
    if (gain <= 0) return [0, 0, 0];
    const base = getLayerColor(layerKey, x, y);
    if (gain === 1) return base;
    return [base[0] * gain, base[1] * gain, base[2] * gain];
  }

  // The CPU compositor already reuses scratch RGB buffers for FX and blend
  // stages. Keep layer sampling on the same allocation-free path; allocating
  // two short arrays per pixel otherwise dominates small LED frames.
  function renderPixelColorInPlace(layerKey, x, y, mix, target) {
    const layerState = frameLayerStates?.[layerKey] || getLayerState(layerKey);
    if (!layerState) {
      target[0] = 0;
      target[1] = 0;
      target[2] = 0;
      return target;
    }
    const visibility = frameLayerVisibility?.[layerKey] ?? getLayerVisibility(layerState);
    const gain = visibility * mix * layerState.master;
    if (gain <= 0) {
      target[0] = 0;
      target[1] = 0;
      target[2] = 0;
      return target;
    }
    const base = getLayerColor(layerKey, x, y);
    target[0] = base[0] * gain;
    target[1] = base[1] * gain;
    target[2] = base[2] * gain;
    return target;
  }

  function applySingleFx(color, fx, x, y, phaseOffset) {
    return applySingleFxRuntime(fxRuntimeDeps, color, fx, x, y, phaseOffset);
  }

  function applySingleFxInPlace(color, fx, x, y, phaseOffset, target) {
    return applySingleFxRuntimeInto(fxRuntimeDeps, color, fx, x, y, phaseOffset, target);
  }

  function blend(a, b) {
    if (!frameBlend.initialized) beginFrame();
    const state = frameBlend.state;
    const transition = frameBlend.transition;
    const cachedProgress = frameBlend.progress;
    if (!transition) return blendWithMode(a, b, state.blendMode);

    const progress = cachedProgress;
    if (progress >= 1) return blendWithMode(a, b, state.blendMode);

    const previous = blendWithModeRuntimeInto(blendRuntimeDeps, a, b, transition.mode, transitionPreviousColor);
    const current = blendWithModeRuntimeInto(blendRuntimeDeps, a, b, state.blendMode, transitionCurrentColor);
    const amount = easeInOut(progress);
    const keep = 1 - amount;
    transitionPreviousColor[0] = previous[0] * keep + current[0] * amount;
    transitionPreviousColor[1] = previous[1] * keep + current[1] * amount;
    transitionPreviousColor[2] = previous[2] * keep + current[2] * amount;
    const transitioned = transitionPreviousColor;
    // A failed/empty previous blend result must not black out Pixel preview
    // while the GPU shader already has a valid current result.
    if ((current[0] > 0 || current[1] > 0 || current[2] > 0)
      && !(transitioned[0] > 0 || transitioned[1] > 0 || transitioned[2] > 0)) {
      return current;
    }
    return transitioned;
  }

  function blendInPlace(a, b, target) {
    if (!frameBlend.initialized) beginFrame();
    const state = frameBlend.state;
    const transition = frameBlend.transition;
    if (!transition || frameBlend.progress >= 1) {
      return blendWithModeRuntimeInto(blendRuntimeDeps, a, b, state.blendMode, target);
    }
    blendWithModeRuntimeInto(blendRuntimeDeps, a, b, transition.mode, transitionPreviousColor);
    blendWithModeRuntimeInto(blendRuntimeDeps, a, b, state.blendMode, transitionCurrentColor);
    const amount = easeInOut(frameBlend.progress);
    const keep = 1 - amount;
    target[0] = transitionPreviousColor[0] * keep + transitionCurrentColor[0] * amount;
    target[1] = transitionPreviousColor[1] * keep + transitionCurrentColor[1] * amount;
    target[2] = transitionPreviousColor[2] * keep + transitionCurrentColor[2] * amount;
    if ((transitionCurrentColor[0] > 0 || transitionCurrentColor[1] > 0 || transitionCurrentColor[2] > 0)
      && !(target[0] > 0 || target[1] > 0 || target[2] > 0)) {
      target[0] = transitionCurrentColor[0];
      target[1] = transitionCurrentColor[1];
      target[2] = transitionCurrentColor[2];
    }
    return target;
  }

  function blendWithMode(a, b, mode) {
    blendRuntimeDeps.state = frameBlend.initialized ? frameBlend.state : getState();
    return blendWithModeRuntime(blendRuntimeDeps, a, b, mode);
  }

  return {
    applyOutputCorrection,
    applyOutputCorrectionInPlace,
    renderPixelColor,
    renderPixelColorInPlace,
    applySingleFx,
    applySingleFxInPlace,
    beginFrame,
    blend,
    blendInPlace,
    blendWithMode
  };
}
