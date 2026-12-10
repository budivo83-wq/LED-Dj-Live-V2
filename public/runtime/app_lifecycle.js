export function createAppLifecycleState({
  headless,
  shellViewOnly,
  safeBoot = false,
  sessionStorageRef,
  performanceRef,
  createStartupOverlay
}) {
  const FAST_MAIN_RETURN_KEY = "led-main-return-fast";
  const MAIN_BOOTED_KEY = "led-main-booted";
  const fastMainReturn = sessionStorageRef.getItem(FAST_MAIN_RETURN_KEY) === "1";
  if (fastMainReturn) sessionStorageRef.removeItem(FAST_MAIN_RETURN_KEY);

  const mainAlreadyBooted = sessionStorageRef.getItem(MAIN_BOOTED_KEY) === "1";
  const embeddedRuntime = Boolean(headless || shellViewOnly);
  const skipStartupLoading = Boolean(embeddedRuntime || safeBoot || fastMainReturn || mainAlreadyBooted);
  // Keep the normal startup responsive. Full synchronous WebGL compilation is
  // available for benchmarking/installation with ?strictPrewarm=1, but must
  // not block the normal loading screen or make the app look hung.
  const strictPrewarmParam = new URLSearchParams(location.search || '').get('strictPrewarm');
  const strictStartupPrewarm = !safeBoot && strictPrewarmParam === '1';
  const startupProfiling = {
    enabled: embeddedRuntime ? false : (strictStartupPrewarm ? true : !skipStartupLoading),
    startedAt: performanceRef.now(),
    marks: []
  };
  const startupOverlay = startupProfiling.enabled ? createStartupOverlay() : null;

  return {
    fastMainReturn,
    mainAlreadyBooted,
    embeddedRuntime,
    skipStartupLoading,
    strictStartupPrewarm,
    startupProfiling,
    startupOverlay
  };
}

export function startAppLifecycle({
  headless,
  documentRef,
  headlessLeader,
  startFpsMeter,
  startPerfProfileReporter,
  startUiRefreshLoops,
  syncMasterValue,
  refreshRangeVisuals,
  initPostLoginTransition,
  init
}) {
  startFpsMeter();
  startPerfProfileReporter();
  startUiRefreshLoops();
  if (headless) documentRef.documentElement.classList.add("headless-output");
  if (headless) {
    headlessLeader.init();
  }
  syncMasterValue();
  refreshRangeVisuals();
  initPostLoginTransition();
  init();
}
