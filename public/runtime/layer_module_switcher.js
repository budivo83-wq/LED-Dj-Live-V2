import { resolveModulePath } from "../core/module_loader.js";

export function createLayerModuleSwitcher({
  state,
  modules,
  lists,
  pendingModuleLoads,
  rawPreviewSignature,
  rawPreviewLastAt,
  strictStartupPrewarm,
  performanceRef,
  loadModule,
  cloneLayerState,
  captureLayerModules,
  syncControls,
  commitState,
  closeAnimationPicker,
  closePalettePicker,
  shaderSwitchCpuFallbackMs,
  setForceCpuPreviewUntil,
  setLastOutputFrameAt,
  setGpuReady,
  getShaderPreloadManager,
  schedulerDebugState,
  preloadNeighborShaders,
  rememberShaderWarmupScene,
  rememberShaderModuleWarmup,
  warmupCurrentShaderScene,
  setCpuPrewarmDone,
  scheduleCpuPrewarm,
  scheduleNearbyWarmup,
  startLayerTransition,
  cancelLayerTransition,
  getGpuReady = () => true,
  isGpuRenderActive = () => false,
  isTransitionActive = () => false,
  renderPipeline,
  shellViewOnly = false,
  isOutputEnabled = () => false
}) {
  let pendingUiFrame = 0;
  let pendingUiTimer = 0;
  let pendingCommitTimer = 0;
  let warmupGeneration37EQ = 0;

  function managedTimeout37CE(name, fn, delayMs, opts = {}) {
    try {
      const loops = window.__budilightRuntimeLoopRegistry37CE;
      if (loops?.timeout) return loops.timeout(`layer-switch:${name}`, fn, delayMs, { group: 'layer-switch', ...opts });
    } catch {}
    return setTimeout(fn, Math.max(0, Number(delayMs) || 0));
  }
  function clearManaged37CE(id) {
    try { window.__budilightRuntimeLoopRegistry37CE?.clear?.(id); } catch {}
    try { clearTimeout(id); } catch {}
  }

  function waitForRenderOpportunity() {
    return new Promise((resolve) => {
      let settled = false;
      let fallbackTimer = 0;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (fallbackTimer) clearManaged37CE(fallbackTimer);
        resolve();
      };
      const hiddenWindow = typeof document !== "undefined" && document.hidden === true;
      if (hiddenWindow || typeof requestAnimationFrame !== "function") {
        managedTimeout37CE('next-frame-hidden-resolve', finish, 0, { managed: false });
        return;
      }
      // RAF gives the active output clock one opportunity to run. The timer
      // prevents a throttled or hidden window from holding module loading
      // indefinitely when RAF never arrives.
      fallbackTimer = managedTimeout37CE('next-frame-timeout', finish, 32, { managed: false });
      try {
        requestAnimationFrame(() => managedTimeout37CE('next-frame-resolve', finish, 0, { managed: false }));
      } catch {
        finish();
      }
    });
  }

  function scheduleUiSync(delayMs = 0) {
    if (pendingUiFrame || pendingUiTimer) return;
    const run = () => {
      pendingUiTimer = 0;
      try {
        pendingUiFrame = requestAnimationFrame(() => {
          pendingUiFrame = 0;
          try { syncControls(); } catch {}
        });
      } catch {
        pendingUiFrame = 0;
        managedTimeout37CE('ui-sync-fallback', () => { try { syncControls(); } catch {} }, 0, { managed: false });
      }
    };
    if (delayMs > 0) pendingUiTimer = managedTimeout37CE('ui-sync', run, delayMs, { liveFactor: 1.3, hiddenFactor: 3, maxMs: 1000 });
    else run();
  }

  function scheduleCommit(delayMs = 0) {
    if (pendingCommitTimer) return;
    const run = () => {
      pendingCommitTimer = 0;
      try { commitState(); } catch {}
    };
    if (delayMs > 0) pendingCommitTimer = managedTimeout37CE('commit', run, delayMs, { liveFactor: 1.2, hiddenFactor: 2, maxMs: 800 });
    else run();
  }

  async function switchLayerModule(layer, stateKey, folder, moduleKey, file, options = {}) {
    if (!file) return;
    // Cancel the visible transition immediately, before the dynamic import.
    // Otherwise an old fade can keep the renderer on an obsolete scene while
    // the newly selected module is still loading.
    cancelLayerTransition?.(layer, "new-module-request");
    const switchGeneration = ++warmupGeneration37EQ;
    const previousModules = captureLayerModules(layer);
    const previousState = cloneLayerState(state[layer]);

    // STEP22OA: live-safe switch path. Do not do heavy DOM sync twice in the
    // same click task; on Electron/RPi this was enough to stall the output clock
    // during animation changes. State is committed immediately, UI sync is
    // deferred to the next paint so the output loop can keep ticking.
    const shouldSyncUi = options.ui !== false;
    const shouldCommit = options.commit !== false;
    const boundaryDelayMs = Math.max(0, Number(options.commitDelayMs ?? options.delayMs ?? 0));
    const liveOutputMonitorMode = Boolean(shellViewOnly && isOutputEnabled?.());
    // All module/GPU/CPU preparation is completed during startup. Runtime
    // switches must only swap the already-loaded module; delayed neighbour,
    // scene and CPU warmups were able to wake up later and stall the render
    // loop several changes after the original click.
    const allowWarmup = options.allowRuntimeWarmup === true
      && options.warmup !== false
      && !liveOutputMonitorMode;
    rawPreviewSignature[layer] = "";
    rawPreviewLastAt[layer] = 0;
    // Startup prewarm covers the selected scene. Never force a CPU preview
    // window here; that synchronous fallback was visible as a hitch on every
    // random switch when the matrix was large.
    setForceCpuPreviewUntil(0);
    setLastOutputFrameAt(0);
    state[layer][stateKey] = file;
    if (shouldCommit) scheduleCommit(boundaryDelayMs);
    // Sequencer changes use ui:false to avoid a full UI refresh, but the
    // palette field must still follow the new palette immediately. Otherwise
    // the rendered colors change while the layer selector keeps the old file.
    const shouldSyncPaletteUi = moduleKey === "palette";
    if (shouldSyncUi || shouldSyncPaletteUi) scheduleUiSync(boundaryDelayMs);

    const loadId = (pendingModuleLoads[layer][moduleKey] || 0) + 1;
    pendingModuleLoads[layer][moduleKey] = loadId;
    const sourceList = moduleKey === "anim" ? lists?.[`${layer}Anims`] : lists?.[`${layer}Palettes`];
    // Yield one frame before the dynamic import. This lets any currently due
    // output tick run before the browser evaluates a new shader/animation module.
    await waitForRenderOpportunity();
    const loadedModule = await loadModule(resolveModulePath(folder, file, sourceList));

    if (pendingModuleLoads[layer][moduleKey] !== loadId) {
      if (options.closePicker) closeAnimationPicker();
      if (options.closePalettePicker) closePalettePicker();
      return;
    }
    if (state[layer][stateKey] !== file) {
      if (options.closePicker) closeAnimationPicker();
      if (options.closePalettePicker) closePalettePicker();
      return;
    }
    if (!loadedModule) {
      if (options.closePicker) closeAnimationPicker();
      if (options.closePalettePicker) closePalettePicker();
      return;
    }
    modules[layer][moduleKey] = loadedModule;
    // Do not invalidate the startup-prewarmed GPU state on every animation
    // switch. Doing so re-queued speculative warmups and caused intermittent
    // stalls after several random changes.
    if (moduleKey === "anim") {
      const switchedAt = performanceRef.now();
      getShaderPreloadManager?.()?.markShaderSwitch?.(switchedAt);
      schedulerDebugState.lastShaderSwitchAt = switchedAt;
    }
    // Runtime switches perform no delayed snapshot, neighbour import, CPU
    // prewarm or GPU warmup. Those jobs used to wake 120-1800 ms after a click
    // and caused intermittent freezes after an otherwise smooth fade. The
    // complete catalog is prepared at startup; runtime only swaps the module
    // and advances the transition state.
    // Run the configured fade unless a live performance action explicitly
    // requests an immediate switch (DROP uses this to avoid compiling a cold
    // transition shader twice while changing both layers). Palette changes
    // are uniform-only: fading them through the full previous-layer shader
    // evaluates the animation twice per pixel and causes a visible hitch.
    // Keep the transition metadata even while a target GPU program is pending.
    // The render pipeline uses a bounded CPU fade during this window, so the
    // operator gets the configured fade instead of an immediate cut and a cold
    // shader cannot block the live loop.
    const allowAnimationFade = options.transition !== false
      && options.allowShaderTransition !== false;
    if (allowAnimationFade) {
      startLayerTransition(layer, previousModules, previousState, {
        durationMs: undefined
      });
    } else {
      startLayerTransition(layer, null, null);
    }
    rawPreviewSignature[layer] = "";
    rawPreviewLastAt[layer] = 0;
    setForceCpuPreviewUntil(0);
    setLastOutputFrameAt(0);
    if (shouldSyncUi || shouldSyncPaletteUi) scheduleUiSync();
    // Do not force an immediate full preview draw inside the animation switch.
    // The output loop owns the next frame and the preview loop will catch up on
    // its own throttled cadence.
    // Disabled: aggressive GPU prewarm can block the main thread.
    if (options.closePicker) closeAnimationPicker();
    if (options.closePalettePicker) closePalettePicker();
  }

  return { switchLayerModule };
}
