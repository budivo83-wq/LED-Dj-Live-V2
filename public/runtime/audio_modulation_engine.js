export const AUDIO_MODULATION_ENGINE_VERSION = 'AUDIO-MODULATION-ENGINE-V1';

const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const routeSignalState = new Map();
const pulseStates = new Map();
const gateStates = new Map();
const transientStates = new Map();
const normalizedProfileCache = new WeakMap();

// One-shot envelope: rising input triggers once; silence rearms it.
// Evaluate by snapshot time so CPU, GPU and diagnostics share one envelope.
function pulseValue(route, signal, audio) {
  const attack = Math.max(0, finite(route.attackMs));
  const release = Math.max(1, finite(route.releaseMs) || 180);
  const stamp = finite(audio?.at, Date.now());
  const key = JSON.stringify([globalThis.leddjAudioRouterRevision || 0,
    route.source, route.target, route.threshold, route.min, route.max,
    route.curve, route.amount, attack, release]);
  let state = pulseStates.get(key);
  if (!state || stamp < state.stamp) {
    if (pulseStates.size > 256) pulseStates.clear();
    state = { armed: true, start: -Infinity, peak: 0, stamp };
    pulseStates.set(key, state);
  }
  if (signal <= .001) state.armed = true;
  if (state.armed && signal > .01) {
    state.armed = false;
    state.start = stamp;
    const min = clamp01(route.min);
    state.peak = min + (Math.max(min, clamp01(route.max ?? 1)) - min) * curveValue(signal, route.curve);
  }
  state.stamp = stamp;
  const elapsed = Math.max(0, stamp - state.start);
  const envelope = attack > 0 && elapsed < attack
    ? elapsed / attack : Math.max(0, 1 - (elapsed - attack) / release);
  return state.peak * envelope;
}

function smoothRouteSignal(modulation, signal, audio) {
  // `smoothstep` used to change only the response curve, while the signal
  // still jumped between 30 Hz audio snapshots. Give that curve a gentle
  // default slew so the UI's Smooth choice is perceptually smooth as well.
  // A visible 0/0 in the compact route editor means "use Smooth defaults";
  // Linear remains the explicit way to request an immediate response.
  const implicitSmooth = modulation.curve === 'smoothstep'
    && Number(modulation.attackMs || 0) === 0 && Number(modulation.releaseMs || 0) === 0;
  const attackMs = Math.max(0, implicitSmooth ? 72 : finite(modulation.attackMs));
  const releaseMs = Math.max(0, implicitSmooth ? 220 : finite(modulation.releaseMs));
  if (!attackMs && !releaseMs) return signal;
  const stamp = Number(audio?.at) || Date.now();
  const key = `${modulation.source || ''}|${modulation.target || modulation.index || ''}|${modulation.mode || 'add'}|${attackMs}|${releaseMs}`;
  let state = routeSignalState.get(key);
  if (!state) { state = { value: signal, stamp }; routeSignalState.set(key, state); return signal; }
  if (state.stamp === stamp) return state.value;
  const elapsed = Math.max(0, Math.min(2000, stamp - state.stamp));
  const duration = signal >= state.value ? attackMs : releaseMs;
  const amount = duration > 0 ? 1 - Math.exp(-elapsed / duration) : 1;
  state.value += (signal - state.value) * amount;
  state.stamp = stamp;
  return state.value;
}

function curveValue(value, curve = 'linear') {
  const source = clamp01(value);
  if (curve === 'smoothstep') return source * source * (3 - 2 * source);
  if (curve === 'exponential') return source ** 2;
  if (curve === 'logarithmic') return Math.sqrt(source);
  if (curve === 'pulse') return source > 0.5 ? 1 : 0;
  return source;
}

function sourceValue(audio, source, holdMs = 0) {
  if (!audio || !source) return 0;
  const value = audio[source] ?? audio[String(source).replace(/[^a-zA-Z0-9]/g, '')];
  const current = clamp01(value);
  if (!(holdMs > 0)) return current;
  const stamp = finite(audio.at, Date.now()); const key = String(source);
  const state = transientStates.get(key) || { value: 0, until: 0 };
  if (current > state.value) { state.value = current; state.until = stamp + holdMs; }
  else if (stamp >= state.until) state.value = current;
  transientStates.set(key, state);
  return Math.max(current, state.until > stamp ? state.value : 0);
}

export function legacyMappingToModulations(mapping) {
  if (!mapping || typeof mapping !== 'object') return [];
  return Object.entries(mapping).flatMap(([index, spec]) => {
    const contributions = Array.isArray(spec?.[0]) ? spec : [spec];
    return contributions.filter(item => Array.isArray(item)).map(([source, amount]) => ({
      index: Number(index),
      target: `shaderParam${Number(index)}`,
      source,
      mode: 'add',
      amount: finite(amount),
      curve: 'linear',
      min: 0,
      max: 1,
      enabled: true
    }));
  });
}

export function normalizeAudioModulationProfile(profile) {
  if (Array.isArray(profile)) {
    const cached = normalizedProfileCache.get(profile);
    if (cached) return cached;
    const normalized = profile.filter(Boolean).map(item => ({
      mode: 'add', amount: 1, curve: 'linear', min: 0, max: 1, enabled: true, ...item
    }));
    normalizedProfileCache.set(profile, normalized);
    return normalized;
  }
  return legacyMappingToModulations(profile);
}

function applyMode(base, signal, modulation, context) {
  const rawAmount = Math.max(0, finite(modulation.amount, 1) * finite(context?.__globalGain, 1));
  const amount = Math.min(rawAmount, Math.max(0, finite(modulation.limiter, finite(context?.__audioRouterGlobalLimiter, 1))));
  const min = clamp01(modulation.min);
  const max = clamp01(modulation.max == null ? 1 : modulation.max);
  const value = curveValue(signal, modulation.curve);
  if (modulation.bipolar === true) {
    const bipolar = (value * 2 - 1) * Math.max(0.001, max - min);
    switch (modulation.mode) {
      case 'multiply': return base * (1 + bipolar * amount);
      case 'replace': return base * (1 - clamp01(amount)) + (0.5 + bipolar * 0.5) * clamp01(amount);
      case 'pulse': return base + bipolar * amount;
      case 'boost': return base + bipolar * amount;
      default: return base + bipolar * amount;
    }
  }
  const scaled = min + (Math.max(min, max) - min) * value;
  const beat = clamp01(context?.beatPulse ?? context?.downbeat);
  const bar = clamp01(context?.downbeat);
  switch (modulation.mode) {
    case 'multiply': return base * (1 + scaled * amount);
    case 'replace': return base * (1 - clamp01(amount)) + scaled * clamp01(amount);
    case 'pulse': return base + scaled * amount;
    case 'boost': return base + Math.max(0, scaled - base) * amount;
    case 'quantizeToBeat': return base + beat * scaled * amount;
    case 'quantizeToBar': return base + bar * scaled * amount;
    case 'trigger': return base + (value >= 0.5 - Number.EPSILON ? scaled * amount : 0);
    case 'add':
    default: return base + scaled * amount;
  }
}

function modulationIndex(modulation) {
  if (Number.isInteger(Number(modulation?.index))) return Number(modulation.index);
  const target = String(modulation?.target || '').toLowerCase();
  const explicit = /^shaderparam([0-3])$/.exec(target);
  if (explicit) return Number(explicit[1]);
  return -1;
}

export function applyAudioModulations(params, audio, profile, options = {}) {
  const source = Array.isArray(params) || ArrayBuffer.isView(params)
    ? Array.from(params).slice(0, 4) : [0.5, 0.5, 0.5, 0.5];
  const result = source.slice();
  const trace = [];
  for (const modulation of normalizeAudioModulationProfile(profile)) {
    if (modulation.enabled === false) continue;
    const index = modulationIndex(modulation);
    if (index < 0 || index >= result.length) continue;
    const base = clamp01(result[index]);
    const sourceSignal = sourceValue(audio, modulation.source, finite(modulation.transientHoldMs, finite(audio?.__audioRouterTransientHoldMs, 0)));
    const rawSignal = modulation.invert === true ? 1 - sourceSignal : sourceSignal;
    const threshold = clamp01(modulation.threshold);
    const hysteresis = clamp01(modulation.hysteresis ?? audio?.__audioRouterHysteresis);
    const gateKey = `${modulation.source || ''}|${modulation.target || index}`;
    const wasOpen = gateStates.get(gateKey) === true;
    const open = threshold > 0 ? rawSignal > Math.max(0, threshold - (wasOpen ? hysteresis : 0)) : rawSignal > 0;
    gateStates.set(gateKey, open);
    const gatedSignal = threshold > 0 ? (open ? Math.max(0, rawSignal - threshold) / Math.max(0.001, 1 - threshold) : 0) : rawSignal;
    const signal = modulation.mode === 'pulse'
      ? gatedSignal : smoothRouteSignal(modulation, gatedSignal, audio);
    const evaluated = modulation.mode === 'pulse'
      ? base + pulseValue(modulation, signal, audio) * Math.min(Math.max(0, finite(modulation.amount, 1)), Math.max(0, finite(modulation.limiter, finite(audio?.__audioRouterGlobalLimiter, 1))))
      : applyMode(base, signal, modulation, audio);
    const final = options.unclamped ? evaluated : clamp01(evaluated);
    result[index] = final;
    trace.push({
      index,
      target: modulation.target || `shaderParam${index}`,
      source: modulation.source,
      mode: modulation.mode || 'add',
      input: signal,
      base,
      contribution: final - base,
      final,
      clipped: final >= 1 && base + Math.abs(final - base) > 1
    });
  }
  return { params: result, trace, version: AUDIO_MODULATION_ENGINE_VERSION };
}
