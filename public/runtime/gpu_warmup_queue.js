export function createGpuWarmupQueueRuntime({
  windowRef,
  gpuWarmupQueue,
  gpuWarmupSeen,
  gpuWarmupClock,
  schedulerDebugState,
  rememberShaderWarmupScene,
  warmupScene,
  isSceneReady,
  canAutoEnableGpu,
  isGpuEnabled,
  onGpuReady,
  isTransitionActive = () => false,
  getGpuWarmupScheduled,
  setGpuWarmupScheduled
}) {
  function warmupKey(scene) {
    return [
      scene?.layers?.[0]?.gpu?.functionName || "-",
      scene?.layers?.[1]?.gpu?.functionName || "-",
      scene?.layers?.[0]?.transition?.gpu?.functionName || "-",
      scene?.layers?.[1]?.transition?.gpu?.functionName || "-"
    ].join("|");
  }

  function processGpuWarmupQueue() {
    setGpuWarmupScheduled(false);
    if (gpuWarmupQueue.length && isTransitionActive()) {
      // A fade owns the render budget. Defer speculative GPU compilation until
      // the transition ends so shader changes cannot stall the visible blend.
      schedulerDebugState.gpuWarmupDeferred = Number(schedulerDebugState.gpuWarmupDeferred || 0) + 1;
      setGpuWarmupScheduled(true);
      windowRef.setTimeout(processGpuWarmupQueue, 180);
      return;
    }
    while (gpuWarmupQueue.length) {
      const scene = gpuWarmupQueue.shift();
      schedulerDebugState.warmupQueue = gpuWarmupQueue.length;
      schedulerDebugState.shaderWarmupQueue = gpuWarmupQueue.length;
      const warmed = warmupScene(scene);
      if (!warmed) gpuWarmupSeen.delete(warmupKey(scene));
      if (warmed && isGpuEnabled() && canAutoEnableGpu()) {
        onGpuReady();
      }
      break;
    }
    if (gpuWarmupQueue.length) {
      setGpuWarmupScheduled(true);
      const delay = gpuWarmupClock.delay();
      gpuWarmupClock.advance();
      schedulerDebugState.gpuWarmupDelayMs = Math.round(delay);
      schedulerDebugState.gpuWarmupNextAt = Math.round(gpuWarmupClock.peekNextAt?.() || 0);
      windowRef.setTimeout(processGpuWarmupQueue, delay > 0 ? delay : 0);
    }
  }

  function cancelGpuWarmups(reason = "watchdog") {
    const dropped = gpuWarmupQueue.length;
    gpuWarmupQueue.length = 0;
    gpuWarmupSeen.clear();
    setGpuWarmupScheduled(false);
    schedulerDebugState.warmupQueue = 0;
    schedulerDebugState.shaderWarmupQueue = 0;
    schedulerDebugState.shaderWarmupCancelled = Number(schedulerDebugState.shaderWarmupCancelled || 0) + dropped;
    schedulerDebugState.shaderWarmupCancelReason = String(reason || "watchdog");
  }

  function scheduleGpuWarmup(scene) {
    if (!scene?.layers?.[0]?.gpu?.functionName || !scene?.layers?.[1]?.gpu?.functionName) return;
    const key = warmupKey(scene);
    if (gpuWarmupSeen.has(key)) {
      // A pending item is already queued. A completed item may belong to a
      // previous renderer/context, so verify the current program cache.
      if (gpuWarmupQueue.some((queuedScene) => warmupKey(queuedScene) === key)
        || !isSceneReady || isSceneReady(scene)) {
        schedulerDebugState.shaderWarmupHits += 1;
        return;
      }
      gpuWarmupSeen.delete(key);
    }
    // Warmup is speculative. Never let a backlog of obsolete scenes delay the
    // currently selected shader; the live renderer can compile the latest
    // scene lazily while this one-item queue warms it in the background.
    if (gpuWarmupQueue.length) {
      schedulerDebugState.shaderWarmupDropped = Number(schedulerDebugState.shaderWarmupDropped || 0) + gpuWarmupQueue.length;
      for (const queuedScene of gpuWarmupQueue) gpuWarmupSeen.delete(warmupKey(queuedScene));
      gpuWarmupQueue.length = 0;
    }
    // This function can be reached from every output tick while a target
    // shader is cold. Persist the scene only after deduplication; doing it
    // before this point caused structuredClone + sessionStorage JSON writes
    // on every frame and produced intermittent frame drops during switches.
    // Persistence is already deferred by the module switcher. A pending
    // compiler may retry this queue every frame; never serialize/store here.
    gpuWarmupSeen.add(key);
    gpuWarmupQueue.push(scene);
    schedulerDebugState.warmupQueue = gpuWarmupQueue.length;
    schedulerDebugState.shaderWarmupQueue = gpuWarmupQueue.length;
    if (getGpuWarmupScheduled()) return;
    setGpuWarmupScheduled(true);
    const delay = gpuWarmupClock.delay();
    schedulerDebugState.gpuWarmupDelayMs = Math.round(delay);
    schedulerDebugState.gpuWarmupNextAt = Math.round(gpuWarmupClock.peekNextAt?.() || 0);
    windowRef.setTimeout(processGpuWarmupQueue, delay > 0 ? delay : 0);
  }

  return {
    scheduleGpuWarmup,
    processGpuWarmupQueue,
    cancelGpuWarmups
  };
}
