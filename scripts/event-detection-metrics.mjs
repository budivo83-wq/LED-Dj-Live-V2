function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

function adaptiveEventThreshold(baseThreshold, noiseFloor, sensitivity = 0.72) {
  const base = clamp01(baseThreshold);
  const floor = clamp01(noiseFloor);
  const sensitivityFactor = 1 - (clamp01(sensitivity) - 0.5) * 0.35;
  return clamp01(Math.max(base * 0.55, (base + floor * 0.8) * sensitivityFactor));
}

function gateEvent(value, threshold, audible = true) {
  if (!audible) return 0;
  const normalized = clamp01((Number(value) - Number(threshold)) / Math.max(0.05, 1 - Number(threshold)));
  return normalized * normalized * (3 - 2 * normalized);
}

function updateConfidenceTrend(previous, current, attack = 0.25, release = 0.08) {
  const oldValue = clamp01(previous);
  const nextValue = clamp01(current);
  const amount = nextValue >= oldValue ? clamp01(attack) : clamp01(release);
  return oldValue + (nextValue - oldValue) * amount;
}

function cooldownReady(now, cooldownUntil) {
  return Number.isFinite(now) && Number.isFinite(cooldownUntil) && now >= cooldownUntil;
}

export { adaptiveEventThreshold, gateEvent, updateConfidenceTrend, cooldownReady };
