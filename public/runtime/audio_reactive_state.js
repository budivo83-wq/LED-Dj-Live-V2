import { applyAudioModulations } from './audio_modulation_engine.js';
import { getAudioControlConfig } from './audio_control_profiles.js';
import { getAudioAnimationProfile } from './audio_animation_profiles.js';

const DEFAULT_AUDIO = Object.freeze({
  enabled: false, bass: 0, mid: 0, treble: 0, energy: 0,
  beatPulse: 0, onset: 0, lowAttack: 0, highAttack: 0,
  spectralFlux: 0, motion: 0, brightness: 0, pulse: 0,
  kick: 0, snare: 0, clap: 0, tom: 0, hihat: 0, vocal: 0, drop: 0,
  impact: 0, air: 0, groove: 0,
  beatPhase: 0, barPhase: 0, downbeat: 0,
  bpm: 0, confidence: 0, at: 0
});

let state = { ...DEFAULT_AUDIO };
let lastStorageSyncAt = -Infinity;
let lastAppliedPayloadAt = -Infinity;
let audioSnapshotCount = 0;
const audioDiagnostics = {
  raw: Object.create(null),
  normalized: Object.create(null),
  smoothed: Object.create(null),
  receivedAt: 0,
  payloadAt: 0,
  messageCount: 0,
  mappingPreset: 'unknown',
  source: 'unknown'
};
const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));
const smooth = (previous, next, elapsed, attackMs = 45, releaseMs = 180) => {
  const duration = next >= previous ? attackMs : releaseMs;
  const amount = duration > 0 ? -Math.expm1(-elapsed / duration) : 1;
  return previous + (next - previous) * amount;
};

export function setAudioReactiveSnapshot(payload = {}) {
  const payloadAt = Number(payload.at);
  // Storage recovery must not roll back a newer BroadcastChannel snapshot.
  if (Number.isFinite(payloadAt) && payloadAt < lastAppliedPayloadAt) return state;
  // A disable heartbeat can legitimately share the same millisecond as the
  // preceding enabled snapshot. Do not discard that state transition merely
  // because the producer timestamp is unchanged.
  if (Number.isFinite(payloadAt) && payloadAt === lastAppliedPayloadAt
    && Boolean(payload.enabled) === Boolean(state.enabled)) return state;
  const receivedAt = Number.isFinite(payloadAt) && payloadAt > 0 ? payloadAt : Date.now();
  const elapsed = state.enabled ? Math.max(0, Math.min(1500, receivedAt - state.at)) : 1000 / 30;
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
  const raw = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, clamp01(value)]));
  const next = enabled ? {
    bass: clamp01(read('bass', 'low', 'sub', 'lowEnergy')),
    mid: clamp01(read('mid', 'midEnergy')),
    treble: clamp01(read('treble', 'high', 'highEnergy')),
    energy: clamp01(read('energy', 'rms', 'level', 'Generator energy')),
    beatPulse: clamp01(read('beatPulse', 'beat', 'kick', 'Beat pulse')),
    onset: clamp01(read('onset', 'transient', 'Flash intensity')),
    lowAttack: clamp01(read('lowAttack', 'subAttack', 'bassAttack')),
    highAttack: clamp01(read('highAttack', 'highMidAttack', 'trebleAttack')),
    spectralFlux: clamp01(read('spectralFlux', 'flux', 'novelty')),
    motion: clamp01(read('motion', 'Layer motion', 'layerMotion')),
    brightness: clamp01(read('brightness', 'spectralBrightness', 'Palette brightness', 'paletteBrightness')),
    pulse: clamp01(read('pulse')),
    kick: clamp01(read('kick')),
    snare: clamp01(read('snare')),
    clap: clamp01(read('clap')),
    tom: clamp01(read('tom')),
    hihat: clamp01(read('hihat', 'hiHat')),
    vocal: clamp01(read('vocal')),
    drop: clamp01(read('drop', 'Scene transition', 'sceneTransition')),
    impact: clamp01(read('impact')),
    air: clamp01(read('air')),
    groove: clamp01(read('groove')),
    beatPhase: clamp01(read('beatPhase')),
    barPhase: clamp01(read('barPhase')),
    downbeat: clamp01(read('downbeat')),
    bpm: Number(payload.bpm) || 0,
    confidence: clamp01(payload.bpmConfidence ?? payload.confidence), enabled: true
  } : { ...DEFAULT_AUDIO };
  state = { ...state, ...next,
    bass: enabled ? smooth(state.bass, next.bass, elapsed) : 0,
    mid: enabled ? smooth(state.mid, next.mid, elapsed) : 0,
    treble: enabled ? smooth(state.treble, next.treble, elapsed) : 0,
    energy: enabled ? smooth(state.energy, next.energy, elapsed) : 0,
    beatPulse: enabled ? smooth(state.beatPulse, next.beatPulse, elapsed, 0, 100) : 0,
    onset: enabled ? smooth(state.onset, next.onset, elapsed, 0, 100) : 0,
    lowAttack: enabled ? smooth(state.lowAttack, next.lowAttack, elapsed, 25, 100) : 0,
    highAttack: enabled ? smooth(state.highAttack, next.highAttack, elapsed, 25, 120) : 0,
    spectralFlux: enabled ? smooth(state.spectralFlux, next.spectralFlux, elapsed) : 0,
    motion: enabled ? smooth(state.motion, next.motion, elapsed) : 0,
    brightness: enabled ? smooth(state.brightness, next.brightness, elapsed) : 0,
    pulse: enabled ? smooth(state.pulse, next.pulse, elapsed, 20, 120) : 0,
    kick: enabled ? smooth(state.kick, next.kick, elapsed, 15, 90) : 0,
    snare: enabled ? smooth(state.snare, next.snare, elapsed, 18, 100) : 0,
    clap: enabled ? smooth(state.clap, next.clap, elapsed, 18, 110) : 0,
    tom: enabled ? smooth(state.tom, next.tom, elapsed, 22, 120) : 0,
    hihat: enabled ? smooth(state.hihat, next.hihat, elapsed, 20, 90) : 0,
    vocal: enabled ? smooth(state.vocal, next.vocal, elapsed) : 0,
    drop: enabled ? smooth(state.drop, next.drop, elapsed, 12, 180) : 0,
    impact: enabled ? smooth(state.impact, next.impact, elapsed, 12, 100) : 0,
    air: enabled ? smooth(state.air, next.air, elapsed, 22, 100) : 0,
    groove: enabled ? smooth(state.groove, next.groove, elapsed) : 0,
    beatPhase: enabled ? next.beatPhase : 0,
    barPhase: enabled ? next.barPhase : 0,
    downbeat: enabled ? smooth(state.downbeat, next.downbeat, elapsed, 15, 140) : 0,
    at: receivedAt };
  audioSnapshotCount += 1;
  const normalized = {
    bass: next.bass, mid: next.mid, treble: next.treble, energy: next.energy,
    groove: next.groove, brightness: next.brightness, motion: next.motion,
    kick: next.kick, snare: next.snare, hihat: next.hihat, impact: next.impact,
    drop: next.drop, beatPulse: next.beatPulse, onset: next.onset,
    beatPhase: next.beatPhase, barPhase: next.barPhase, downbeat: next.downbeat
  };
  Object.assign(audioDiagnostics, {
    raw,
    normalized,
    smoothed: { ...normalized, ...state },
    receivedAt: Date.now(),
    payloadAt: receivedAt,
    messageCount: audioSnapshotCount,
    mappingPreset: payload.mappingPreset || 'unknown',
    source: payload.source || 'microphone'
  });
  try {
    globalThis.leddjAudioReactiveDiagnostics = audioDiagnostics;
    globalThis.dispatchEvent?.(new CustomEvent('leddj-audio-reactive-update', { detail: { state, diagnostics: audioDiagnostics } }));
  } catch {}
  try { globalThis.leddjAudioReactiveState = state; } catch {}
  return state;
}

export function getAudioReactiveState(now = Date.now()) {
  // A browser tab, microphone stream, or BroadcastChannel can stop without
  // delivering an explicit disable message. Never hold a stale modulation
  // value in the live render path.
  if (state.enabled && state.at > 0 && now - state.at > 1500) {
    // Start a new bridge epoch. Without clearing the timestamp guard, a
    // restarted audio tab with a fresh local clock could be rejected forever.
    state = DEFAULT_AUDIO;
    lastAppliedPayloadAt = -Infinity;
    Object.assign(audioDiagnostics, { normalized: Object.create(null), smoothed: Object.create(null), payloadAt: 0 });
    try { globalThis.dispatchEvent?.(new CustomEvent('leddj-audio-reactive-update', { detail: { state, diagnostics: audioDiagnostics } })); } catch {}
    try { globalThis.leddjAudioReactiveState = state; } catch {}
    return state;
  }
  return state;
}

export function getAudioReactiveDiagnostics(now = Date.now()) {
  const ageMs = audioDiagnostics.payloadAt > 0 ? Math.max(0, now - audioDiagnostics.payloadAt) : Infinity;
  const status = !state.enabled ? (audioDiagnostics.messageCount ? 'OFF' : 'NO SOURCE')
    : ageMs > 1500 ? 'STALE'
      : ageMs > 500 ? 'WAITING' : 'CONNECTED';
  return { ...audioDiagnostics, ageMs, status, state };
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
  // Each animation gets four lanes: slow shape/scale movement, tonal
  // structure, detail and a short transient lane.
  shader_sonic_spikes: { 0: ['bass', 0.28], 1: ['mid', 0.22], 2: ['energy', 0.35], 3: [['bass', 0.42], ['beatPulse', 0.38], ['onset', 0.18]] },
  shader_bass_pressure: { 0: ['bass', 0.3], 1: ['energy', 0.22], 2: ['beatPulse', 0.72], 3: [['bass', 0.5], ['onset', 0.24]] },
  shader_bass_choir: { 0: ['bass', 0.24], 1: ['mid', 0.2], 2: ['energy', 0.28], 3: ['bass', 0.58] },
  shader_subbass_waves: { 0: ['bass', 0.34], 1: ['energy', 0.18], 2: ['beatPulse', 0.36], 3: ['bass', 0.62] },
  shader_kick_mandala: { 0: ['bass', 0.2], 1: ['mid', 0.18], 2: [['kick', 0.42], ['onset', 0.18]], 3: [['beatPulse', 0.5], ['kick', 0.34]] },
  shader_kick_vortex: { 0: ['bass', 0.26], 1: ['energy', 0.2], 2: [['kick', 0.48], ['onset', 0.16]], 3: [['beatPulse', 0.46], ['kick', 0.38]] },
  shader_spectrum_tunnel: { 0: ['mid', 0.24], 1: ['treble', 0.2], 2: ['energy', 0.42], 3: [['mid', 0.3], ['onset', 0.2]] },
  shader_bloom_pulse: { 0: ['energy', 0.2], 1: ['mid', 0.18], 2: ['beatPulse', 0.64], 3: ['energy', 0.38] },
  shader_pulse_rings: { 0: ['bass', 0.22], 1: ['mid', 0.16], 2: [['energy', 0.24], ['barPhase', 0.18]], 3: [['bass', 0.48], ['downbeat', 0.28]] },
  shader_strobe_prism: { 0: ['treble', 0.18], 1: ['energy', 0.2], 2: [['onset', 0.38], ['beatPhase', 0.16]], 3: [['beatPulse', 0.56], ['downbeat', 0.22]] },
  shader_breakbeat_prism: { 0: ['bass', 0.18], 1: ['mid', 0.2], 2: [['onset', 0.42], ['beatPhase', 0.14]], 3: [['beatPulse', 0.32], ['downbeat', 0.3]] },
  shader_rhythm_matrix: { 0: [['energy', 0.16], ['barPhase', 0.2]], 1: ['mid', 0.2], 2: [['onset', 0.3], ['beatPhase', 0.18]], 3: [['beatPulse', 0.5], ['downbeat', 0.3]] },
  shader_syncopated_cells: { 0: ['bass', 0.16], 1: ['mid', 0.22], 2: ['onset', 0.44], 3: ['beatPulse', 0.4] },
  shader_offbeat_orbits: { 0: ['mid', 0.2], 1: ['energy', 0.2], 2: ['treble', 0.22], 3: [['beatPulse', 0.25], ['onset', 0.3]] },
  shader_euclidean_stars: { 0: [['energy', 0.14], ['barPhase', 0.18]], 1: ['treble', 0.22], 2: [['onset', 0.28], ['beatPhase', 0.16]], 3: [['beatPulse', 0.4], ['downbeat', 0.3]] },
  shader_polymeter_spiral: { 0: ['mid', 0.22], 1: ['energy', 0.2], 2: ['treble', 0.24], 3: ['beatPulse', 0.3] },
  shader_polyrhythm_orbit: { 0: ['bass', 0.18], 1: ['mid', 0.2], 2: ['energy', 0.24], 3: ['beatPulse', 0.44] },
  shader_polyrhythm_ribbons: { 0: ['mid', 0.22], 1: ['treble', 0.22], 2: ['energy', 0.38], 3: [['onset', 0.24], ['beatPulse', 0.22]] },
  shader_golden_arpeggio: { 0: ['mid', 0.2], 1: ['treble', 0.3], 2: ['energy', 0.24], 3: ['onset', 0.36] }
  ,shader_neon_tidal_field: { 0: ['bass', 0.24], 1: ['groove', 0.2], 2: ['mid', 0.24], 3: [['impact', 0.32], ['downbeat', 0.2]] }
  ,shader_rhythm_ribbons: { 0: ['groove', 0.24], 1: ['mid', 0.2], 2: ['beatPhase', 0.22], 3: [['beatPulse', 0.38], ['air', 0.2]] }
  ,shader_beat_fractal: { 0: ['mid', 0.2], 1: ['beatPhase', 0.2], 2: ['impact', 0.42], 3: ['downbeat', 0.35] }
  ,shader_bass_lattice: { 0: ['bass', 0.3], 1: ['energy', 0.18], 2: ['mid', 0.2], 3: [['bass', 0.4], ['impact', 0.3]] }
  ,shader_spectral_orbit: { 0: ['mid', 0.2], 1: ['groove', 0.2], 2: ['air', 0.35], 3: [['treble', 0.25], ['beatPhase', 0.15]] }
  ,shader_kick_comet: { 0: ['bass', 0.2], 1: ['kick', 0.28], 2: ['impact', 0.36], 3: [['kick', 0.48], ['beatPulse', 0.3]] }
  ,shader_air_shards: { 0: ['treble', 0.2], 1: ['air', 0.28], 2: ['hihat', 0.38], 3: [['highAttack', 0.3], ['onset', 0.2]] }
  ,shader_drop_mandala: { 0: ['bass', 0.2], 1: ['barPhase', 0.2], 2: ['impact', 0.34], 3: [['drop', 0.55], ['downbeat', 0.3]] }
  ,shader_phase_tunnel: { 0: ['groove', 0.18], 1: ['beatPhase', 0.26], 2: ['mid', 0.22], 3: [['impact', 0.28], ['air', 0.18]] }
  ,shader_groove_wormhole: { 0: ['groove', 0.3], 1: ['barPhase', 0.18], 2: ['mid', 0.24], 3: [['impact', 0.25], ['downbeat', 0.24]] }
};
const reactiveParamsCache = new WeakMap();
const resolvedMappings = new Map();
const modulationTraces = new Map();

function resolveMapping(name) {
  const key = String(name || '');
  if (resolvedMappings.has(key)) return resolvedMappings.get(key);
  const raw = key.toLowerCase().replace(/^builtin:/, '').replace(/\.js$/, '');
  const normalized = raw.startsWith('shader_') ? raw : `shader_${raw.replace(/[^a-z0-9]+/g, '_')}`;
  const mapping = AUDIO_MAPPINGS[normalized] || inferredAudioMapping(normalized);
  const entries = mapping ? Object.entries(mapping) : null;
  if (resolvedMappings.size >= 256) resolvedMappings.clear();
  resolvedMappings.set(key, entries);
  return entries;
}

function inferredAudioMapping(name) {
  const key = String(name || '');
  if (/(bass|subbass|sub_ripple|orbital_bass)/.test(key)) {
    return { 0: ['bass', 0.28], 1: ['energy', 0.18], 2: ['bass', 0.48], 3: [['bass', 0.38], ['beatPulse', 0.32]] };
  }
  if (/(kick|beat|rhythm|strobe|gate|rave|pulse)/.test(key)) {
    return { 0: ['energy', 0.16], 1: ['mid', 0.18], 2: ['onset', 0.42], 3: [['beatPulse', 0.55], ['onset', 0.22]] };
  }
  if (/(hihat|treble|spark|spectrum)/.test(key)) {
    return { 0: ['treble', 0.2], 1: ['mid', 0.2], 2: ['treble', 0.42], 3: [['energy', 0.24], ['onset', 0.2]] };
  }
  if (/(harmonic|melodic|chord|counterpoint|neuro|spectral)/.test(key)) {
    return { 0: ['mid', 0.22], 1: ['energy', 0.2], 2: ['treble', 0.24], 3: [['mid', 0.22], ['onset', 0.22]] };
  }
  return null;
}

export function registerAudioReactiveMapping(name, mapping) {
  const rawName = String(name || '').toLowerCase().replace(/^builtin:/, '').replace(/\.js$/, '');
  const normalizedName = rawName.startsWith('shader_') ? rawName : `shader_${rawName.replace(/[^a-z0-9]+/g, '_')}`;
  if (!normalizedName || !mapping || typeof mapping !== 'object') return false;
  AUDIO_MAPPINGS[normalizedName] = mapping;
  resolvedMappings.clear();
  return true;
}

export function audioReactiveParams(name, params, audio = getAudioReactiveState()) {
  const mapping = resolveMapping(name);
  if (!mapping || !audio?.enabled) return params;
  if (params && typeof params === 'object') {
    const cached = reactiveParamsCache.get(params);
    if (cached?.audio === audio && cached.mapping === mapping
      && cached.source.every((value, index) => Object.is(value, params[index]))) return cached.result;
  }
  const config = globalThis.leddjAudioControlConfig || getAudioControlConfig();
  const profile = getAudioAnimationProfile(name, mapping);
  const modulationProfile = config.allowSpeed === false
    ? profile.filter(item => String(item.target || '').toLowerCase() !== 'speed' && Number(item.index) !== 1) : profile;
  const result = applyAudioModulations(params, { ...audio, __globalGain: config.globalGain }, modulationProfile);
  modulationTraces.set(String(name || ''), { at: Date.now(), trace: result.trace });
  if (modulationTraces.size > 256) modulationTraces.clear();
  try { globalThis.leddjAudioModulationTraces = modulationTraces; } catch {}
  const source = Array.isArray(params) || ArrayBuffer.isView(params) ? Array.from(params).slice(0, 4) : [0.5, 0.5, 0.5, 0.5];
  if (params && typeof params === 'object') reactiveParamsCache.set(params, { audio, mapping, source, result: result.params });
  return result.params;
}

export function getAudioModulationTrace(name) {
  return modulationTraces.get(String(name || '')) || null;
}

export function audioReactiveMaster(audio = getAudioReactiveState()) {
  if (!audio?.enabled) return 1;
  const config = globalThis.leddjAudioControlConfig || getAudioControlConfig();
  if (config.allowMaster === false) return 1;
  // Keep the output responsive to musical impact while limiting the global
  // gain. Continuous groove prevents a dead flat image; transient lanes add
  // punch without letting one beat overdrive the LED brightness limit.
  const continuous = clamp01(audio.energy) * 0.08
    + clamp01(audio.bass) * 0.08
    + clamp01(audio.groove) * 0.06;
  const transient = Math.max(clamp01(audio.beatPulse), clamp01(audio.impact)) * 0.28
    * Math.max(0, Math.min(1, Number(config.kickBoost ?? 1)))
    + clamp01(audio.downbeat) * 0.1;
  return Math.min(1 + Math.max(0, Number(config.masterGain) || 0.7), 1 + (continuous + transient) * (Number(config.masterGain) || 0.7));
}
