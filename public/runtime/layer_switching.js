export function createLayerSwitching(deps) {
  const {
    state,
    modules,
    transitions,
    transitionSettings,
    blendModes,
    syncControls,
    commitState,
    now
  } = deps;

  function startLayerTransition(layer, previousModules, previousState) {
    // A performance action can explicitly cancel a pending fade before its
    // next module becomes active. This avoids carrying an old transition into
    // a DROP switch.
    if (!previousModules || !previousState) {
      transitions[layer] = null;
      return;
    }
    if (!transitionSettings.enabled || transitionSettings.seconds <= 0) {
      transitions[layer] = null;
      return;
    }

    const startedAt = now();
    const active = transitions[layer];
    const activeDuration = Number(active?.duration || 0);
    const activeStartedAt = Number(active?.startedAt || 0);
    const mergeActiveTransition = Boolean(active
      && activeDuration > 0
      && Number.isFinite(activeStartedAt)
      && startedAt - activeStartedAt < activeDuration);

    // Several Step Sequencer rows can fire on the same beat (animation,
    // palette and params). They share one layer transition slot. Keep the
    // first frame as the fade origin instead of letting the later row replace
    // it and causing the visible result to jump.
    transitions[layer] = {
      startedAt,
      duration: transitionSettings.seconds * 1000,
      modules: mergeActiveTransition ? active.modules : previousModules,
      state: mergeActiveTransition ? active.state : previousState
    };
  }

  function startBlendTransition(previousMode) {
    if (previousMode === state.blendMode || !blendModes.includes(previousMode)) return;

    if (!transitionSettings.enabled || transitionSettings.seconds <= 0) {
      transitions.blend = null;
      return;
    }

    transitions.blend = {
      startedAt: now(),
      duration: transitionSettings.seconds * 1000,
      mode: previousMode
    };
  }

  function stepBlend(direction) {
    const current = Math.max(0, blendModes.indexOf(state.blendMode));
    const previous = state.blendMode;
    state.blendMode = blendModes[(current + direction + blendModes.length) % blendModes.length];
    startBlendTransition(previous);
    syncControls();
    commitState();
  }

  function captureLayerModules(layer) {
    return {
      anim: modules[layer].anim,
      palette: modules[layer].palette
    };
  }

  return {
    stepBlend,
    startLayerTransition,
    startBlendTransition,
    captureLayerModules
  };
}
