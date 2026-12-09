function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function percentile(values, ratio) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1));
  return sorted[index];
}

function sampleTimestamp(sample) {
  return finiteNumber(sample?.t ?? sample?.timestamp ?? sample?.at);
}

export function summarizeOutputBurnIn(samples, options = {}) {
  const validSamples = (Array.isArray(samples) ? samples : []).filter(Boolean);
  const expectedOutputs = Array.isArray(options.expectedOutputs) && options.expectedOutputs.length
    ? options.expectedOutputs.map((value) => Number(value)).filter(Number.isFinite)
    : [1, 2, 3, 4];
  const timestamps = validSamples.map(sampleTimestamp).filter((value) => value !== null);
  const intervals = [];
  let timestampOrderViolations = 0;
  for (let index = 1; index < timestamps.length; index += 1) {
    const interval = timestamps[index] - timestamps[index - 1];
    if (interval < 0) timestampOrderViolations += 1;
    else if (interval > 0) intervals.push(interval);
  }

  const outputStats = expectedOutputs.map((output) => {
    const outputSamples = validSamples.filter((sample) => Number(sample.output) === output);
    return {
      output,
      samples: outputSamples.length,
      ok: outputSamples.filter((sample) => sample.ok === true).length,
      errors: outputSamples.filter((sample) => sample.ok === false).length
    };
  });
  const frameKeys = validSamples
    .map((sample) => `${Number(sample.output)}:${sample.frameId ?? sample.frame ?? ''}:${sample.t ?? sample.timestamp ?? sample.at ?? ''}`);
  const duplicateSamples = frameKeys.length - new Set(frameKeys).size;
  const durationMs = timestamps.length > 1 ? Math.max(0, timestamps.at(-1) - timestamps[0]) : 0;
  const okSamples = validSamples.filter((sample) => sample.ok === true).length;
  const failSamples = validSamples.filter((sample) => sample.ok === false).length;
  const coverage = outputStats.filter((item) => item.samples > 0).length / Math.max(1, expectedOutputs.length);

  return {
    sampleCount: validSamples.length,
    okSamples,
    failSamples,
    durationMs,
    durationSec: durationMs / 1000,
    timestampSamples: timestamps.length,
    timestampOrderViolations,
    intervalMs: {
      median: percentile(intervals, 0.5),
      p95: percentile(intervals, 0.95),
      max: intervals.length ? Math.max(...intervals) : 0
    },
    outputCoverage: coverage,
    outputs: outputStats,
    duplicateSamples,
    expectedDurationSec: Math.max(0, Number(options.expectedDurationSec) || 0),
    expectedMinSamples: Math.max(0, Number(options.expectedMinSamples) || 0)
  };
}
