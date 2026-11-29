function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function normalizeBeatInterval(intervalMs, minMs = 350, maxMs = 900) {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return 0;
  let normalized = intervalMs;
  while (normalized < minMs) normalized *= 2;
  while (normalized > maxMs) normalized /= 2;
  return normalized >= minMs && normalized <= maxMs ? normalized : 0;
}

function robustBeatEstimate(intervals, previousPeriodMs = 0) {
  const normalized = intervals.map((interval) => normalizeBeatInterval(interval)).filter(Boolean);
  if (!normalized.length) return { periodMs: 0, bpm: 0, confidence: 0, candidates: [] };
  const periodMs = median(normalized);
  const deviations = normalized.map((value) => Math.abs(value - periodMs)).sort((a, b) => a - b);
  const mad = median(deviations);
  const confidence = Math.max(0, Math.min(1, 1 - mad / Math.max(1, periodMs * 0.22)));
  const boundedPeriod = previousPeriodMs > 0 && Math.abs(periodMs - previousPeriodMs) > previousPeriodMs * 0.26
    ? previousPeriodMs + Math.sign(periodMs - previousPeriodMs) * previousPeriodMs * 0.26
    : periodMs;
  return {
    periodMs: boundedPeriod,
    bpm: 60000 / boundedPeriod,
    confidence,
    candidates: normalized.map((value) => 60000 / value),
  };
}

export { median, normalizeBeatInterval, robustBeatEstimate };
