function reportDeferredError(label, error) {
  console.warn(`[startup warmup] ${label} failed`, error);
}

function isLiveOutputActive(windowRef) {
  try {
    return windowRef?.__ledOutputPipelineStatus?.enabled === true
      || windowRef?.__ledLatestRuntimeDetail?.enabled === true
      || windowRef?.__ledOutputConsumerGate?.outputEnabled === true;
  } catch {
    return false;
  }
}

async function safeAwait(label, task) {
  try {
    await task?.();
  } catch (error) {
    reportDeferredError(label, error);
  }
}

function deferWarmup(windowRef, label, task, delay = 350, isTransitionActive = () => false) {
  const run = () => {
    // A deferred shader/import burst must never share the main thread with an
    // animation transition. Retry after the transition instead of compiling
    // while the visible crossfade is uploading frames.
    if (isTransitionActive?.() === true) {
      const retry = windowRef?.setTimeout || setTimeout;
      retry(run, 120);
      return;
    }
    Promise.resolve()
      .then(task)
      .catch((error) => reportDeferredError(label, error));
  };

  if (windowRef?.setTimeout) {
    windowRef.setTimeout(run, delay);
    return;
  }

  setTimeout(run, delay);
}

function deferCommonWarmups({
  windowRef,
  preloadThumbnailCache,
  preloadNeighborShaders,
  lists,
  state,
  warmupStoredShaderScenes,
  warmupStoredShaderModules,
  preloadEverythingForStartup,
  includeEverything = false,
  delay = 1400,
  isTransitionActive = () => false
}) {
  deferWarmup(windowRef, "thumbnail cache", () => preloadThumbnailCache?.(), delay, isTransitionActive);
  deferWarmup(windowRef, "neighbor shader warmup", () => {
    preloadNeighborShaders?.("l1", "l1_anims", lists?.l1Anims || [], state?.l1?.animFile);
    preloadNeighborShaders?.("l2", "l2_anims", lists?.l2Anims || [], state?.l2?.animFile);
  }, delay + 3600, isTransitionActive);
  deferWarmup(windowRef, "stored shader scenes", () => warmupStoredShaderScenes?.(), delay + 1600, isTransitionActive);
  deferWarmup(windowRef, "stored shader modules", () => warmupStoredShaderModules?.(), delay + 2400, isTransitionActive);
  if (includeEverything) {
    deferWarmup(windowRef, "full startup preload", () => preloadEverythingForStartup?.(), delay + 3600, isTransitionActive);
  }
}

export async function runStartupWarmupFlow(deps) {
  const {
    runtimeProfile = {},
    headless,
    shellViewOnly,
    skipStartupLoading,
    strictStartupPrewarm,
    embeddedRuntime,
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
    windowRef,
    isTransitionActive = () => false
  } = deps;

  // Startup thumbnail rendering is opt-in. Selector thumbnails are rendered
  // lazily by the idle queue; generating the complete library at boot blocks
  // the first live frames when the animation library is large.
  const liveOutputActive = isLiveOutputActive(windowRef);
  const disableThumbWarmup = liveOutputActive
    || runtimeProfile.disableThumbWarmup === true
    || runtimeProfile.runtimeOnly === true;
  const disableShaderPrewarm = runtimeProfile.disableShaderPrewarm === true
    || runtimeProfile.runtimeOnly === true
    || runtimeProfile.lowPower === true;

  if (runtimeProfile.runtimeOnly) {
    startupStep?.(88, "Starting RasPi runtime-only mode");
    if (headless) await safeAwait("headless WebGL startup", preloadHeadlessWebglStartup);
    return;
  }

  const safePreloadThumbnailCache = disableThumbWarmup ? null : preloadThumbnailCache;
  const safePreloadNeighborShaders = disableShaderPrewarm ? null : preloadNeighborShaders;
  const safeWarmupStoredShaderScenes = disableShaderPrewarm ? null : warmupStoredShaderScenes;
  const safeWarmupStoredShaderModules = disableShaderPrewarm ? null : warmupStoredShaderModules;
  const safePreloadEverythingForStartup = disableShaderPrewarm ? null : preloadEverythingForStartup;

  if (headless) {
    startupStep?.(88, "Starting output runtime");
    await safeAwait("headless WebGL startup", preloadHeadlessWebglStartup);
    return;
  }

  if (shellViewOnly) {
    // Import every listed module before READY so the first shader/palette
    // change never performs a blocking dynamic import inside the click path.
    startupStep?.(78, "Caching UI modules");
    await safeAwait("shell module cache", preloadShellViewStartup);
    // The shell view does not own hardware output, but it does own the visible
    // shader/palette pickers. Build their cache before READY; otherwise opening
    // a picker becomes the first expensive import/render burst.
    startupStep?.(88, "Preparing picker thumbnails");
    await safeAwait("shell thumbnail cache", safePreloadThumbnailCache);
    if (strictStartupPrewarm) {
      startupStep?.(92, "Compiling GPU render banks");
      await safeAwait("shell GPU shader preload", safePreloadEverythingForStartup);
    } else {
      // Shell pickers also need a ready shader cache before the first user
      // interaction. Keep this work behind the loading screen, never after
      // READY where it can interrupt a live transition.
      await safeAwait("shell GPU shader preload", safePreloadEverythingForStartup);
    }
    startupStep?.(92, "Starting UI runtime");
    startupStep?.(95, "Starting UI runtime");
    return;
  }

  if (strictStartupPrewarm) {
    // GPU-only mode waits here on every full app initialization, including a
    // fast-return/reload path. Failures remain non-fatal so the app can still
    // reach READY on machines without a usable WebGL driver.
    startupStep?.(90, "Prewarming runtime");
    await safeAwait("thumbnail cache", safePreloadThumbnailCache);
    safePreloadNeighborShaders?.("l1", "l1_anims", lists?.l1Anims || [], state?.l1?.animFile);
    safePreloadNeighborShaders?.("l2", "l2_anims", lists?.l2Anims || [], state?.l2?.animFile);
    await safeAwait("stored shader scenes", safeWarmupStoredShaderScenes);
    await safeAwait("stored shader modules", safeWarmupStoredShaderModules);
    await safeAwait("full startup preload", safePreloadEverythingForStartup);
    return;
  }

  startupStep?.(90, runtimeProfile.startupThumbPreload === true ? "Preloading thumbnails" : "Scheduling warmup");
  // Thumbnail readiness is part of the normal desktop startup contract. Render
  // all cache misses behind the loading screen so opening a picker or entering
  // a transition never starts a synchronous thumbnail burst after READY.
  if (!embeddedRuntime) {
    await safeAwait("thumbnail cache", safePreloadThumbnailCache);
  }
  if (!embeddedRuntime) {
    // Complete shader preparation before READY. The user changes scenes
    // immediately after startup, so leaving cold programs for the first click
    // moves the driver compile into the transition and freezes the UI.
    if (!disableShaderPrewarm) {
      startupStep?.(92, "Preparing animation modules");
      await safeAwait("full startup preload", safePreloadEverythingForStartup);
    }
    deferCommonWarmups({
      windowRef,
      preloadThumbnailCache: null,
      preloadNeighborShaders: safePreloadNeighborShaders,
      lists,
      state,
      // The full preload above already imported and compiled these modules.
      // Do not schedule a second post-READY warmup burst.
      warmupStoredShaderScenes: null,
      warmupStoredShaderModules: null,
      preloadEverythingForStartup: null,
      includeEverything: false,
      delay: 1800,
      isTransitionActive
    });
  }
}
