export const AUDIO_MODULATION_ENGINE_VERSION = 'AUDIO-MODULATION-ENGINE-V1';

const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

function curveValue(value, curve = 'linear') {
  const source = clamp01(value);
  if (curve === 'smoothstep') return source * source * (3 - 2 * source);
  if (curve === 'exponential') return source ** 2;
  if (curve === 'logarithmic') return Math.sqrt(source);
  if (curve === 'pulse') return source > 0.5 ? 1 : 0;
  return source;
}

function sourceValue(audio, source) {
  if (!audio || !source) return 0;
  const value = audio[source] ?? audio[String(source).replace(/[^a-zA-Z0-9]/g, '')];
  return clamp01(value);
}

export function legacyMappingToModulations(mapping) {
  if (!mapping || typeof mapping !== 'object') return [];
  return Object.entries(mapping).flatMap(([index, spec]) => {
    const contributions = Array.isArray(spec?.[0]) ? spec : [spec];
    return contributions.filter(item => Array.isArray(item)).map(([source, amount]) => ({
      index: Number(index),
      target: ['scale', 'speed', 'shape', 'intensity'][Number(index)] || `param${index}`,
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
  if (Array.isArray(profile)) return profile.filter(Boolean).map(item => ({
    mode: 'add', amount: 1, curve: 'linear', min: 0, max: 1, enabled: true, ...item
  }));
  return legacyMappingToModulations(profile);
}

function applyMode(base, signal, modulation, context) {
  const amount = Math.max(0, finite(modulation.amount, 1) * finite(context?.__globalGain, 1));
  const min = clamp01(modulation.min);
  const max = clamp01(modulation.max == null ? 1 : modulation.max);
  const value = curveValue(signal, modulation.curve);
  const scaled = min + (Math.max(min, max) - min) * value;
  const beat = clamp01(context?.beatPulse ?? context?.downbeat);
  const bar = clamp01(context?.barPhase);
  switch (modulation.mode) {
    case 'multiply': return base * (1 + scaled * amount);
    case 'replace': return base * (1 - clamp01(amount)) + scaled * clamp01(amount);
    case 'pulse': return base + scaled * amount;
    case 'boost': return base + Math.max(0, scaled - base) * amount;
    case 'quantizeToBeat': return base + beat * scaled * amount;
    case 'quantizeToBar': return base + (bar < 0.08 ? scaled * amount : 0);
    case 'trigger': return base + (value >= 0.5 ? amount : 0);
    case 'add':
    default: return base + scaled * amount;
  }
}

export function applyAudioModulations(params, audio, profile, options = {}) {
  const source = Array.isArray(params) || ArrayBuffer.isView(params)
    ? Array.from(params).slice(0, 4) : [0.5, 0.5, 0.5, 0.5];
  const result = source.slice();
  const trace = [];
  for (const modulation of normalizeAudioModulationProfile(profile)) {
    if (modulation.enabled === false) continue;
    const index = Number.isInteger(Number(modulation.index)) ? Number(modulation.index)
      : ['scale', 'speed', 'shape', 'intensity'].indexOf(String(modulation.target || '').toLowerCase());
    if (index < 0 || index >= result.length) continue;
    const base = clamp01(result[index]);
    const signal = sourceValue(audio, modulation.source);
    const final = clamp01(applyMode(base, signal, modulation, audio));
    result[index] = final;
    trace.push({
      index,
      target: modulation.target || ['scale', 'speed', 'shape', 'intensity'][index],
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
