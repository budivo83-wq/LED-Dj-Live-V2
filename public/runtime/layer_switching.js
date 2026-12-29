export function transitionEntryActive(entry, timestamp = null) {
  if (!entry || entry.phase && entry.phase !== "running") return false;
  const at = Number.isFinite(Number(timestamp)) ? Number(timestamp) : performance.now();
  const startedAt = Number(entry.startedAt || 0);
  const duration = Math.max(1, Number(entry.duration || 0));
  const deadline = Number(entry.deadline || (startedAt + duration + 700));
  if (at >= deadline) {
    entry.phase = "timed-out";
    entry.finishedAt = at;
    entry.finishReason = "transition-timeout";
    return false;
  }
  if (at - startedAt >= duration) {
    entry.phase = "completed";
    entry.finishedAt = at;
    entry.finishReason = "duration-elapsed";
    return false;
  }
  return true;
}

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
  let transitionSequence = 0;

  function cancelTransition(layer, reason = "superseded") {
    const active = transitions[layer];
    if (!active) return false;
    active.phase = "cancelled";
    active.finishedAt = now();
    active.finishReason = String(reason || "cancelled");
    return true;
  }

  function startLayerTransition(layer, previousModules, previousState, options = {}) {
    // A performance action can explicitly cancel a pending fade before its
    // next module becomes active. This avoids carrying an old transition into
    // a DROP switch.
    if (!previousModules || !previousState) {
      cancelTransition(layer, "immediate-switch");
      transitions[layer] = null;
      return;
    }
    if ((!transitionSettings.enabled && options.force !== true) || transitionSettings.seconds <= 0) {
      cancelTransition(layer, "transitions-disabled");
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
    const durationMs = Number(options.durationMs) > 0
      ? Number(options.durationMs)
      : Math.min(transitionSettings.seconds * 1000, 350);
    if (active) cancelTransition(layer, "superseded");
    transitions[layer] = {
      id: ++transitionSequence,
      phase: "running",
      startedAt,
      // A cold GPU transition must never keep the live path on the slower
      // compatibility compositor for the full user-selected fade. Keep the
      // visual handoff short; warm transitions still render at GPU speed.
      duration: durationMs,
      deadline: startedAt + durationMs + Math.min(1200, Math.max(500, durationMs * 0.75)),
      modules: mergeActiveTransition ? active.modules : previousModules,
      state: mergeActiveTransition ? active.state : previousState
    };
  }

  function startBlendTransition(previousMode) {
    if (previousMode === state.blendMode || !blendModes.includes(previousMode)) return;

    if (!transitionSettings.enabled || transitionSettings.seconds <= 0) {
      cancelTransition("blend", "transitions-disabled");
      transitions.blend = null;
      return;
    }

    cancelTransition("blend", "superseded");
    const startedAt = now();
    const duration = Math.min(transitionSettings.seconds * 1000, 350);
    transitions.blend = {
      id: ++transitionSequence,
      phase: "running",
      startedAt,
      duration,
      deadline: startedAt + duration + Math.min(1200, Math.max(500, duration * 0.75)),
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
    cancelLayerTransition: cancelTransition,
    startBlendTransition,
    captureLayerModules
  };
}
