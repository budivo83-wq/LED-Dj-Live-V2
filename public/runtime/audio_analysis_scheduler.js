// Audio sampling must not depend on display refresh or RAF visibility rules.
// Browser timer throttling still applies; this is not a real-time audio clock.
export function createAudioAnalysisScheduler({ tick, onError = error => { throw error; },
  now = () => performance.now(), setTimer = (fn, delay) => setTimeout(fn, delay),
  clearTimer = id => clearTimeout(id), intervalMs = 1000 / 30 } = {}) {
  if (typeof tick !== 'function' || !Number.isFinite(intervalMs) || intervalMs <= 0) {
    throw new TypeError('A tick function and positive interval are required');
  }
  let active = false;
  let timer = null;
  let generation = 0;
  let deadline = 0;
  let consecutiveErrors = 0;

  function stop() {
    active = false;
    generation++;
    if (timer !== null) clearTimer(timer);
    timer = null;
  }

  function schedule(version) {
    timer = setTimer(() => {
      if (!active || version !== generation) return;
      timer = null;
      const started = now();
      if (started < deadline) { schedule(version); return; }
      try {
        tick(started);
        consecutiveErrors = 0;
      } catch (error) {
        consecutiveErrors += 1;
        // Keep one bad analyser frame from permanently killing the transport.
        try { onError(error, { consecutiveErrors }); } catch {}
        if (!active || version !== generation) return;
      }
      if (!active || version !== generation) return;
      deadline += intervalMs;
      // Skip missed samples. Re-reading the same analyser in a catch-up burst
      // would invent timing evidence for beat detection after a delayed wake.
      const finished = now();
      if (deadline <= finished) deadline = finished + intervalMs;
      schedule(version);
    }, Math.max(0, deadline - now()));
  }

  function start() {
    if (active) return;
    active = true;
    const version = ++generation;
    deadline = now() + intervalMs;
    schedule(version);
  }
  return { start, stop };
}
