export async function runStartupSequence(deps) {
  const {
    runtimeProfile = {},
    HEADLESS,
    SHELL_VIEW_ONLY,
    SKIP_STARTUP_LOADING,
    STRICT_STARTUP_PREWARM,
    EMBEDDED_RUNTIME,
    startupStep,
    initShaderInspectorToggle,
    initPreviewCollapseToggle,
    restoreLocalState,
    restoreTransitionSettings,
    ensureBeatClock,
    syncControls,
    initBackgroundDrawWorker,
    connectSocket,
    bindViewportLifecycle,
    resizePreviewCanvas,
    stopBackgroundDrawWorker,
    scheduleNextDraw,
    renderPipeline,
    loadSelectedModules,
    loadList,
    controls,
    lists,
    state,
    pickFile,
    startupProfiling,
    sessionStorageRef,
    finishStartupProfiling,
    notifyShellRuntimeReady,
    bindControls,
    restoreSettings,
    restoreMapping,
    restoreSerialSettings,
    bindRuntimeStateSync,
    settingsKey,
    mappingKey,
    serialKey,
    storageKey,
    animationLibrarySyncKey,
    syncSettingsControls,
    reloadRuntimeStateFromStorage,
    refreshAnimationLibraryRuntime,
    applyState,
    onLedPower,
    isApplyingRemoteState,
    scheduleCpuPrewarm,
    runStartupWarmupFlow,
    createGpuSceneCandidate,
    scheduleGpuWarmup,
    warmupInitialGpuScene,
    preloadHeadlessWebglStartup,
    preloadShellViewStartup,
    preloadThumbnailCache,
    preloadNeighborShaders,
    warmupStoredShaderScenes,
    warmupStoredShaderModules,
    preloadEverythingForStartup,
    scheduleFullGpuPrewarm,
    isTransitionActive,
    startupFrameGuardRef,
    startupReadyAtRef,
    setPreferLocalStateOnBoot
  } = deps;

  const awaitStartupStep = async (promise, label, timeoutMs = 10000) => {
    let timer = 0;
    const guarded = Promise.resolve(promise).catch((error) => {
      try { console.warn(`Startup ${label} failed`, error); } catch {}
      return null;
    });
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => {
        try {
          globalThis.__ledStartupDiagnostics = {
            ...(globalThis.__ledStartupDiagnostics || {}),
            stalledStep: label,
            timeoutMs,
            at: Date.now()
          };
          console.warn(`Startup ${label} timed out after ${timeoutMs} ms`);
        } catch {}
        resolve(null);
      }, timeoutMs);
    });
    const result = await Promise.race([guarded, timeout]);
    clearTimeout(timer);
    return result;
  };

  const awaitStartupPaint = () => new Promise((resolve) => {
    let settled = false;
    let timer = 0;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve();
    };
    // READY must not depend on a paint from a hidden or throttled window.
    if (typeof document !== "undefined" && document.hidden === true) {
      finish();
      return;
    }
    timer = setTimeout(finish, 64);
    if (typeof requestAnimationFrame !== "function") {
      finish();
      return;
    }
    try { requestAnimationFrame(finish); } catch { finish(); }
  });

  startupStep(6, "Restoring state");
  initShaderInspectorToggle();
  initPreviewCollapseToggle();
  setPreferLocalStateOnBoot(restoreLocalState());
  // Preserve the operator's current preview after a restart. The old forced
  // Shader Big assignment made any reload/recovery jump away from Stage or
  // Pixel preview, which was especially visible after a render stall.
  if (!["stage", "pixel", "shader", "dual", "debug"].includes(String(state.previewMode || "").toLowerCase())) {
    state.previewMode = "pixel";
  }
  restoreTransitionSettings();
  ensureBeatClock();
  startupStep(12, "Starting render loop");

  syncControls();
  resizePreviewCanvas();
  renderPipeline?.draw?.(performance.now());
  // Shell views normally paint on RAF, but their detached preview popup needs
  // the worker clock when Edge throttles the covered source window.
  initBackgroundDrawWorker();
  connectSocket();
  bindViewportLifecycle({
    windowRef: window,
    documentRef: document,
    onResize: () => {
      resizePreviewCanvas();
      scheduleNextDraw(performance.now(), true);
    },
    onOrientationChange: () => {
      resizePreviewCanvas();
      scheduleNextDraw(performance.now(), true);
    },
    onVisibilityHidden: () => {
      stopBackgroundDrawWorker?.();
      scheduleNextDraw(performance.now(), true);
    },
    onVisibilityVisible: () => {
      scheduleNextDraw(performance.now(), true);
    }
  });
  const now = performance.now();
  scheduleNextDraw(now, true);
  if (!SHELL_VIEW_ONLY) {
    renderPipeline?.startOutputLoop?.(now);
  }

  startupStep(18, "Loading lists");

  const [l1Anims, l1Palettes, l2Anims, l2Palettes] = await Promise.all([
    loadList("l1_anims", controls.l1Anim),
    loadList("l1_palettes", controls.l1Palette),
    loadList("l2_anims", controls.l2Anim),
    loadList("l2_palettes", controls.l2Palette)
  ]);
  startupStep(52, "Applying lists");

  lists.l1Anims = l1Anims;
  lists.l1Palettes = l1Palettes;
  lists.l2Anims = l2Anims;
  lists.l2Palettes = l2Palettes;
  state.l1.animFile = pickFile(state.l1.animFile, l1Anims);
  state.l1.paletteFile = pickFile(state.l1.paletteFile, l1Palettes);
  state.l2.animFile = pickFile(state.l2.animFile, l2Anims);
  state.l2.paletteFile = pickFile(state.l2.paletteFile, l2Palettes);
  startupStep(64, "Binding controls");
  bindControls();
  restoreSettings();
  restoreMapping();
  restoreSerialSettings();
  startupStep(78, "Finalizing modules");
  bindRuntimeStateSync({
    windowRef: window,
    settingsKey,
    mappingKey,
    serialKey,
    storageKey,
    animationLibrarySyncKey,
    restoreSettings,
    syncSettingsControls,
    restoreMapping,
    restoreSerialSettings,
    reloadRuntimeStateFromStorage,
    refreshAnimationLibraryRuntime,
    state,
    applyState,
    loadSelectedModules,
    scheduleCpuPrewarm,
    syncControls,
    onLedPower
  });

  if (SHELL_VIEW_ONLY) {
    deferShellViewModuleLoad({
      windowRef: window,
      loadSelectedModules,
      isApplyingRemoteState,
      syncControls,
      scheduleNextDraw
    });
  } else {
    // Load the selected modules only after the lists have established the
    // valid files. Starting this before list loading caused a fallback import
    // followed by the real import again, plus duplicate shader warmup work.
    await awaitStartupStep(loadSelectedModules().then(() => {
      if (!isApplyingRemoteState()) syncControls();
    }), "selected modules", 6000);
  }
  scheduleNextDraw(performance.now(), true);
  await runStartupWarmupFlow({
    runtimeProfile,
    headless: HEADLESS,
    shellViewOnly: SHELL_VIEW_ONLY,
    skipStartupLoading: SKIP_STARTUP_LOADING,
    strictStartupPrewarm: STRICT_STARTUP_PREWARM,
    embeddedRuntime: EMBEDDED_RUNTIME,
    startupStep,
    preloadHeadlessWebglStartup,
    preloadShellViewStartup,
    preloadThumbnailCache,
    preloadNeighborShaders,
    lists,
    state,
    warmupStoredShaderScenes,
    warmupStoredShaderModules,
    preloadEverythingForStartup,
    windowRef: window,
    isTransitionActive
  });
  let initialGpuScene = null;
  if (!SHELL_VIEW_ONLY && !runtimeProfile.runtimeOnly && !runtimeProfile.disableShaderPrewarm) {
    scheduleCpuPrewarm();
    // Queue the selected scene without compiling it on the READY path. The
    // renderers use cache-only draws during interaction; paced warmup runs
    // after startup so a driver compile cannot freeze the loading transition.
    initialGpuScene = createGpuSceneCandidate({ forceEnabled: true });
    if (initialGpuScene) {
      startupStep(90, "Scheduling first shader warmup");
    }
  }
  startupStep(92, "Starting runtime");
  await awaitStartupPaint();
  startupStep(94, "Ready");
  startupReadyAtRef(performance.now());
  if (!startupProfiling.enabled) {
    startupFrameGuardRef(false);
  }
  sessionStorageRef.setItem("led-main-booted", "1");
  finishStartupProfiling();
  notifyShellRuntimeReady();
  // No post-READY shader warmup: startupPreloadAll owns compilation before the
  // gate opens. A delayed compile here caused the "few frames, then freeze"
  // symptom on ANGLE/Chromium drivers.
}

function deferShellViewModuleLoad({
  windowRef,
  loadSelectedModules,
  isApplyingRemoteState,
  syncControls,
  scheduleNextDraw
}) {
  const stats = windowRef.__ledShellDeferredModuleLoad37BJ = windowRef.__ledShellDeferredModuleLoad37BJ || {
    version: "37BJ",
    scheduledAt: performance.now(),
    attempts: 0,
    loaded: false,
    skippedInactive: 0,
    lastReason: "scheduled"
  };

  const isActive = () => {
    try {
      const activity = windowRef.__ledShellViewActivity;
      return !activity || activity.active !== false;
    } catch {
      return true;
    }
  };

  const scheduleIdle = (task, timeout = 900) => {
    if (typeof windowRef.requestIdleCallback === "function") {
      windowRef.requestIdleCallback(task, { timeout });
      return;
    }
    windowRef.setTimeout(task, 120);
  };

  const run = () => {
    stats.attempts += 1;
    if (stats.loaded) return;
    if (!isActive()) {
      stats.skippedInactive += 1;
      stats.lastReason = "waiting-for-active-shell-view";
      windowRef.setTimeout(run, 350);
      return;
    }
    stats.lastReason = "idle-loading-selected-modules";
    scheduleIdle(() => {
      if (stats.loaded) return;
      if (!isActive()) {
        stats.skippedInactive += 1;
        stats.lastReason = "became-inactive-before-idle-load";
        windowRef.setTimeout(run, 350);
        return;
      }
      Promise.resolve()
        .then(() => loadSelectedModules())
        .then(() => {
          stats.loaded = true;
          stats.loadedAt = performance.now();
          stats.lastReason = "loaded";
          if (!isApplyingRemoteState()) syncControls();
          scheduleNextDraw(performance.now(), true);
        })
        .catch((error) => {
          stats.lastReason = "error";
          stats.lastError = error?.message || String(error);
          console.warn("Deferred shell module load failed", error);
        });
    });
  };

  windowRef.setTimeout(run, 120);
}
