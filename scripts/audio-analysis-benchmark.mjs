import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EVENT_NAMES = ['kick', 'snare', 'clap', 'tom', 'hihat', 'drop'];
const EVENT_REFRACTORY_MS = { kick: 120, snare: 140, clap: 90, tom: 110, hihat: 55, drop: 700 };

function collapsePredictions(samples, event, threshold = 0.45) {
  const refractoryMs = EVENT_REFRACTORY_MS[event] || 100;
  const predictions = (Array.isArray(samples) ? samples : [])
    .filter((sample) => Number(sample?.[event] || 0) >= threshold && Number.isFinite(Number(sample?.t)))
    .map((sample) => ({ t: Number(sample.t), value: Number(sample[event]) }))
    .sort((a, b) => a.t - b.t);
  const collapsed = [];
  predictions.forEach((prediction) => {
    const previous = collapsed.at(-1);
    if (previous && prediction.t - previous.t < refractoryMs) {
      if (prediction.value > previous.value) previous.t = prediction.t, previous.value = prediction.value;
      return;
    }
    collapsed.push(prediction);
  });
  return collapsed;
}

function finiteValues(samples, key) {
  return samples.map((sample) => Number(sample?.[key])).filter(Number.isFinite);
}

function mean(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function standardDeviation(values) {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function scoreReferenceEvents(samples, references, { toleranceMs = 180, threshold = 0.45 } = {}) {
  const validSamples = Array.isArray(samples) ? samples.filter(Boolean) : [];
  const validReferences = Array.isArray(references)
    ? references.filter((marker) => marker?.type && Number.isFinite(Number(marker.t)))
    : [];
  const eventNames = [...new Set([...EVENT_NAMES, ...validReferences.map((marker) => marker.type)])];
  const scores = Object.fromEntries(eventNames.map((event) => [event, { tp: 0, fp: 0, fn: 0, precision: 0, recall: 0, f1: 0 }]));
  eventNames.forEach((event) => {
    const refs = validReferences.filter((marker) => marker.type === event);
    const predictions = collapsePredictions(validSamples, event, threshold).map((prediction) => ({ ...prediction, used: false }));
    refs.forEach((marker) => {
      const candidate = predictions
        .filter((prediction) => !prediction.used && Number.isFinite(prediction.t))
        .sort((a, b) => Math.abs(a.t - Number(marker.t)) - Math.abs(b.t - Number(marker.t)))[0];
      if (candidate && Math.abs(candidate.t - Number(marker.t)) <= toleranceMs) {
        candidate.used = true;
        scores[event].tp += 1;
      } else {
        scores[event].fn += 1;
      }
    });
    scores[event].fp = predictions.filter((prediction) => !prediction.used).length;
    const { tp, fp, fn } = scores[event];
    scores[event].precision = tp + fp ? tp / (tp + fp) : 0;
    scores[event].recall = tp + fn ? tp / (tp + fn) : 0;
    scores[event].f1 = scores[event].precision + scores[event].recall
      ? 2 * scores[event].precision * scores[event].recall / (scores[event].precision + scores[event].recall)
      : 0;
  });
  const totals = eventNames.reduce((total, event) => {
    total.tp += scores[event].tp;
    total.fp += scores[event].fp;
    total.fn += scores[event].fn;
    return total;
  }, { tp: 0, fp: 0, fn: 0 });
  totals.precision = totals.tp + totals.fp ? totals.tp / (totals.tp + totals.fp) : 0;
  totals.recall = totals.tp + totals.fn ? totals.tp / (totals.tp + totals.fn) : 0;
  totals.f1 = totals.precision + totals.recall
    ? 2 * totals.precision * totals.recall / (totals.precision + totals.recall)
    : 0;
  return { toleranceMs, threshold, byEvent: scores, totals };
}

function summarizeAnalysisSamples(input) {
  const samples = Array.isArray(input) ? input.filter(Boolean) : Array.isArray(input?.samples) ? input.samples.filter(Boolean) : [];
  const times = finiteValues(samples, 't');
  const bpms = finiteValues(samples, 'bpm').filter((value) => value >= 40 && value <= 240);
  const confidences = finiteValues(samples, 'tempoConfidence');
  const intervals = times.slice(1).map((time, index) => time - times[index]).filter((value) => value > 0);
  const beatChanges = samples.slice(1).filter((sample, index) => Number(sample.beat) !== Number(samples[index].beat)).length;
  const events = Object.fromEntries(EVENT_NAMES.map((name) => [name, collapsePredictions(samples, name, 0.5).length]));
  const durationMs = times.length > 1 ? Math.max(0, times.at(-1) - times[0]) : 0;
  const energy = finiteValues(samples, 'energy');
  const motion = finiteValues(samples, 'motion');
  const references = Array.isArray(input?.references) ? input.references.filter((marker) => marker?.type && Number.isFinite(Number(marker.t))) : [];
  const referenceResults = references.map((marker) => {
    const key = marker.type === 'drop' ? 'drop' : marker.type;
    const matched = samples.some((sample) => Math.abs(Number(sample.t) - Number(marker.t)) <= 180 && Number(sample[key] || 0) >= 0.45);
    return { type: marker.type, matched };
  });
  const matchedReferences = referenceResults.filter((result) => result.matched).length;
  const referenceByType = Object.fromEntries([...new Set(referenceResults.map((result) => result.type))].map((type) => {
    const items = referenceResults.filter((result) => result.type === type);
    return [type, { matched: items.filter((item) => item.matched).length, total: items.length, recall: items.length ? items.filter((item) => item.matched).length / items.length : 0 }];
  }));
  const totalEventHits = Object.values(events).reduce((sum, value) => sum + value, 0);
  const durationSeconds = Math.max(1, durationMs / 1000);
  const eventRateHz = totalEventHits / durationSeconds;
  const recommendedDetector = eventRateHz > 16 ? 'stable' : (eventRateHz < 3 ? 'precise' : 'balanced');
  const eventQuality = scoreReferenceEvents(samples, references);
  return {
    samples: samples.length,
    durationMs,
    sampleRateHz: durationMs > 0 ? (samples.length - 1) / (durationMs / 1000) : 0,
    intervalMs: { median: median(intervals), mean: mean(intervals), stdev: standardDeviation(intervals) },
    bpm: { count: bpms.length, median: median(bpms), mean: mean(bpms), stdev: standardDeviation(bpms) },
    confidence: { mean: mean(confidences), median: median(confidences) },
    beatChanges,
    eventHits: events,
    eventRateHz,
    recommendedDetector,
    eventQuality,
    references: { matched: matchedReferences, total: referenceResults.length, recall: referenceResults.length ? matchedReferences / referenceResults.length : 0, byType: referenceByType },
    signalRange: {
      energy: energy.length ? [Math.min(...energy), Math.max(...energy)] : [0, 0],
      motion: motion.length ? [Math.min(...motion), Math.max(...motion)] : [0, 0]
    }
  };
}

export { collapsePredictions, scoreReferenceEvents, summarizeAnalysisSamples };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const inputPath = process.argv[2];
  if (!inputPath) {
    console.error('Usage: node scripts/audio-analysis-benchmark.mjs <analysis-export.json>');
    process.exitCode = 2;
  } else {
    const payload = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
    console.log(JSON.stringify({ file: path.basename(inputPath), ...summarizeAnalysisSamples(payload) }, null, 2));
  }
}
