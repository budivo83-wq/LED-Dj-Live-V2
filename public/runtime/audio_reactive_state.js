const DEFAULT_AUDIO = Object.freeze({
  enabled: false, bass: 0, mid: 0, treble: 0, energy: 0,
  beatPulse: 0, onset: 0, bpm: 0, confidence: 0, at: 0
});

let state = { ...DEFAULT_AUDIO };
let lastStorageSyncAt = -Infinity;
let lastAppliedPayloadAt = -Infinity;
const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));
const smooth = (previous, next, attack = 0.28, release = 0.08) => {
  const amount = next >= previous ? attack : release;
  return previous + (next - previous) * amount;
};

export function setAudioReactiveSnapshot(payload = {}) {
  const payloadAt = Number(payload.at);
  if (Number.isFinite(payloadAt) && payloadAt === lastAppliedPayloadAt) return state;
  if (Number.isFinite(payloadAt)) lastAppliedPayloadAt = payloadAt;
  const values = payload.values && typeof payload.values === "object" ? payload.values : {};
  // Normalize the bridge keys once per payload. The audio snapshot is read
  // several times below; repeatedly scanning Object.keys(values) for every
  // alias added avoidable work on the audio update path.
  const normalizedValues = Object.create(null);
  for (const [key, value] of Object.entries(values)) {
    const normalized = String(key).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalized && normalizedValues[normalized] == null) normalizedValues[normalized] = value;
  }
  const read = (...keys) => {
    for (const key of keys) {
      if (values[key] != null) return values[key];
      const normalized = String(key).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normalizedValues[normalized] != null) return normalizedValues[normalized];
    }
    return 0;
  };
  const enabled = payload.enabled === true;
  const next = enabled ? {
    bass: clamp01(read('bass', 'low', 'sub', 'lowEnergy')),
    mid: clamp01(read('mid', 'midEnergy')),
    treble: clamp01(read('treble', 'high', 'highEnergy')),
    energy: clamp01(read('energy', 'rms', 'level', 'Generator energy')),
    beatPulse: clamp01(read('beatPulse', 'beat', 'kick', 'Beat pulse')),
    onset: clamp01(read('onset', 'transient', 'Flash intensity')),
    bpm: Number(payload.bpm) || 0,
    confidence: clamp01(payload.bpmConfidence ?? payload.confidence), enabled: true
  } : { ...DEFAULT_AUDIO };
  state = { ...state, ...next,
    bass: smooth(state.bass, next.bass), mid: smooth(state.mid, next.mid),
    treble: smooth(state.treble, next.treble), energy: smooth(state.energy, next.energy),
    beatPulse: smooth(state.beatPulse, next.beatPulse, 0.5, 0.12),
    onset: smooth(state.onset, next.onset, 0.5, 0.12), at: Number(payload.at) || Date.now() };
  try { globalThis.leddjAudioReactiveState = state; } catch {}
  return state;
}

export function getAudioReactiveState(now = Date.now()) {
  // A browser tab, microphone stream, or BroadcastChannel can stop without
  // delivering an explicit disable message. Never hold a stale modulation
  // value in the live render path.
  if (state.enabled && state.at > 0 && now - state.at > 1500) return DEFAULT_AUDIO;
  return state;
}

function syncAudioReactiveStorage(now = Date.now()) {
  if (now - lastStorageSyncAt < 250) return;
  lastStorageSyncAt = now;
  try {
    const stored = globalThis.localStorage?.getItem('leddj.audioAnalysis.bridge.v1');
    if (!stored) return;
    const payload = JSON.parse(stored);
    const at = Number(payload?.at);
    if (Number.isFinite(at) && now - at <= 1500) setAudioReactiveSnapshot(payload);
  } catch {}
}

if (typeof window !== 'undefined' && typeof globalThis.setInterval === 'function') {
  syncAudioReactiveStorage();
  // The audio page publishes through localStorage. React to that cross-window
  // event immediately and keep a slower poll only as a recovery path for
  // browsers that suppress storage events in embedded documents.
  try {
    window.addEventListener('storage', (event) => {
      if (event?.key !== 'leddj.audioAnalysis.bridge.v1' || !event.newValue) return;
      try {
        const payload = JSON.parse(event.newValue);
        if (Number.isFinite(Number(payload?.at))) setAudioReactiveSnapshot(payload);
      } catch {}
    });
  } catch {}
  globalThis.setInterval(syncAudioReactiveStorage, 500);
}

const AUDIO_MAPPINGS = {
  shader_sonic_spikes: { 3: ['bass', 0.72], 2: ['energy', 0.35] },
  shader_bass_pressure: { 2: ['beatPulse', 0.8], 3: ['bass', 0.8] },
  shader_bass_choir: { 3: ['bass', 0.65] },
  shader_subbass_waves: { 3: ['bass', 0.75] },
  shader_kick_mandala: { 3: ['beatPulse', 0.85] },
  shader_kick_vortex: { 3: ['beatPulse', 0.8] },
  shader_spectrum_tunnel: { 2: ['mid', 0.55], 3: ['energy', 0.45] },
  shader_bloom_pulse: { 2: ['beatPulse', 0.65], 3: ['energy', 0.4] },
  shader_pulse_rings: { 3: ['bass', 0.65] },
  shader_strobe_prism: { 3: ['beatPulse', 0.7] },
  shader_breakbeat_prism: { 3: ['onset', 0.55] },
  shader_rhythm_matrix: { 3: ['beatPulse', 0.65] },
  shader_syncopated_cells: { 3: ['onset', 0.45] },
  shader_offbeat_orbits: { 3: ['energy', 0.35] },
  shader_euclidean_stars: { 3: ['beatPulse', 0.45] },
  shader_polymeter_spiral: { 3: ['energy', 0.3] },
  shader_polyrhythm_orbit: { 3: ['beatPulse', 0.4] },
  shader_polyrhythm_ribbons: { 2: ['energy', 0.35] },
  shader_golden_arpeggio: { 3: ['treble', 0.35] }
};
const reactiveParamsCache = new WeakMap();

export function registerAudioReactiveMapping(name, mapping) {
  const rawName = String(name || '').toLowerCase().replace(/^builtin:/, '').replace(/\.js$/, '');
  const normalizedName = rawName.startsWith('shader_') ? rawName : `shader_${rawName.replace(/[^a-z0-9]+/g, '_')}`;
  if (!normalizedName || !mapping || typeof mapping !== 'object') return false;
  AUDIO_MAPPINGS[normalizedName] = mapping;
  return true;
}

export function audioReactiveParams(name, params, audio = state) {
  const rawName = String(name || '').toLowerCase().replace(/^builtin:/, '').replace(/\.js$/, '');
  const normalizedName = rawName.startsWith('shader_') ? rawName : `shader_${rawName.replace(/[^a-z0-9]+/g, '_')}`;
  const mapping = AUDIO_MAPPINGS[normalizedName];
  if (!mapping || !audio?.enabled) return params;
  if (params && typeof params === 'object') {
    const cached = reactiveParamsCache.get(params);
    if (cached?.audio === audio && cached.name === normalizedName) return cached.result;
  }
  const result = Array.isArray(params) ? params.slice(0, 4) : [0.5, 0.5, 0.5, 0.5];
  for (const [index, [signal, amount]] of Object.entries(mapping)) {
    result[index] = clamp01((Number(result[index]) || 0) + clamp01(audio[signal]) * amount);
  }
  if (params && typeof params === 'object') reactiveParamsCache.set(params, { audio, name: normalizedName, result });
  return result;
}

export function audioReactiveMaster(audio = state) {
  if (!audio?.enabled) return 1;
  return 1 + clamp01(audio.energy) * 0.12 + clamp01(audio.bass) * 0.12 + clamp01(audio.beatPulse) * 0.55;
}
