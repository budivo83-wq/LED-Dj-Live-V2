const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));

// Shader animation time is expressed in the parameter's speed domain. Keep
// that domain continuous when the speed slider changes, so only its slope
// changes and the visible phase stays fixed.
export function createPhasePreservingTime() {
  const states = new WeakMap();
  return function phasePreservingTime(owner, rawTime, params, animationKey = '') {
    if (!owner || typeof owner !== 'object') return rawTime;
    const speed = Math.max(0.05, 0.2 + clamp01(params?.[1]) * 2.8);
    const previous = states.get(owner);
    if (!previous || previous.animationKey !== animationKey
      || !Number.isFinite(rawTime) || Math.abs(rawTime - previous.rawTime) > 1.5) {
      states.set(owner, { rawTime, phase: rawTime * speed, speed, animationKey });
      return rawTime;
    }
    const phase = previous.phase + (rawTime - previous.rawTime) * speed;
    states.set(owner, { rawTime, phase, speed, animationKey });
    return phase / speed;
  };
}
