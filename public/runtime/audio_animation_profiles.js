import { legacyMappingToModulations } from "./audio_modulation_engine.js";

export const AUDIO_ANIMATION_PROFILE_VERSION = "AUDIO-ANIMATION-PROFILES-V2";
const DEFAULT_PROFILES = Object.freeze({
  shader_prism_field: [
    { target: "shaderParam0", source: "bass", mode: "add", amount: 0.35 },
    { target: "shaderParam1", source: "energy", mode: "add", amount: 0.2 },
    { target: "shaderParam2", source: "mid", mode: "add", amount: 0.25 },
    { target: "shaderParam3", source: "impact", mode: "add", amount: 0.45 }
  ],
  shader_pulse_grid: [
    { target: "shaderParam0", source: "energy", mode: "add", amount: 0.2 },
    { target: "shaderParam1", source: "beatPhase", mode: "add", amount: 0.2 },
    { target: "shaderParam2", source: "kick", mode: "pulse", amount: 0.55 },
    { target: "shaderParam3", source: "beatPulse", mode: "pulse", amount: 0.5 }
  ],
  shader_orbit_bloom: [
    { target: "shaderParam0", source: "energy", mode: "add", amount: 0.25 },
    { target: "shaderParam1", source: "groove", mode: "add", amount: 0.3 },
    { target: "shaderParam2", source: "barPhase", mode: "add", amount: 0.2 },
    { target: "shaderParam3", source: "impact", mode: "add", amount: 0.4 }
  ],
  shader_liquid_ribbons: [
    { target: "shaderParam0", source: "mid", mode: "add", amount: 0.25 },
    { target: "shaderParam1", source: "treble", mode: "add", amount: 0.25 },
    { target: "shaderParam2", source: "air", mode: "add", amount: 0.3 },
    { target: "shaderParam3", source: "spectralFlux", mode: "add", amount: 0.35 }
  ],
  shader_stellar_gate: [
    { target: "shaderParam0", source: "treble", mode: "add", amount: 0.2 },
    { target: "shaderParam1", source: "groove", mode: "add", amount: 0.2 },
    { target: "shaderParam2", source: "air", mode: "add", amount: 0.35 },
    { target: "shaderParam3", source: "onset", mode: "pulse", amount: 0.5 }
  ],
  shader_nebula_rift: [
    { target: "shaderParam0", source: "bass", mode: "add", amount: 0.42 },
    { target: "shaderParam1", source: "energy", mode: "add", amount: 0.24 },
    { target: "shaderParam2", source: "mid", mode: "add", amount: 0.28 },
    { target: "shaderParam3", source: "onset", mode: "pulse", amount: 0.48 }
  ],
  shader_chromatic_tunnel: [
    { target: "shaderParam0", source: "beatPhase", mode: "add", amount: 0.3 },
    { target: "shaderParam1", source: "groove", mode: "add", amount: 0.2 },
    { target: "shaderParam2", source: "treble", mode: "add", amount: 0.34 },
    { target: "shaderParam3", source: "impact", mode: "pulse", amount: 0.52 }
  ],
  shader_electric_flower: [
    { target: "shaderParam0", source: "energy", mode: "add", amount: 0.28 },
    { target: "shaderParam1", source: "groove", mode: "add", amount: 0.22 },
    { target: "shaderParam2", source: "treble", mode: "add", amount: 0.4 },
    { target: "shaderParam3", source: "kick", mode: "pulse", amount: 0.58 }
  ],
  shader_fractal_wave: [
    { target: "shaderParam0", source: "mid", mode: "add", amount: 0.34 },
    { target: "shaderParam1", source: "groove", mode: "add", amount: 0.26 },
    { target: "shaderParam2", source: "beatPulse", mode: "pulse", amount: 0.42 },
    { target: "shaderParam3", source: "energy", mode: "add", amount: 0.3 }
  ],
  shader_holographic_city: [
    { target: "shaderParam0", source: "bass", mode: "add", amount: 0.3 },
    { target: "shaderParam1", source: "beatPhase", mode: "add", amount: 0.18 },
    { target: "shaderParam2", source: "impact", mode: "add", amount: 0.36 },
    { target: "shaderParam3", source: "energy", mode: "add", amount: 0.38 }
  ],
  shader_resonant_kaleidoscope: [
    { target: "shaderParam0", source: "energy", mode: "add", amount: 0.28 },
    { target: "shaderParam1", source: "beatPhase", mode: "add", amount: 0.22 },
    { target: "shaderParam2", source: "mid", mode: "add", amount: 0.3 },
    { target: "shaderParam3", source: "beatPulse", mode: "pulse", amount: 0.48 }
  ],
  shader_bass_cathedral: [
    { target: "shaderParam0", source: "bass", mode: "add", amount: 0.5 },
    { target: "shaderParam1", source: "kick", mode: "pulse", amount: 0.4 },
    { target: "shaderParam2", source: "groove", mode: "add", amount: 0.22 },
    { target: "shaderParam3", source: "energy", mode: "add", amount: 0.38 }
  ],
  shader_spectral_rain: [
    { target: "shaderParam0", source: "treble", mode: "add", amount: 0.32 },
    { target: "shaderParam1", source: "spectralFlux", mode: "add", amount: 0.38 },
    { target: "shaderParam2", source: "air", mode: "add", amount: 0.28 },
    { target: "shaderParam3", source: "onset", mode: "pulse", amount: 0.44 }
  ],
  shader_rhythm_mosaic: [
    { target: "shaderParam0", source: "energy", mode: "add", amount: 0.3 },
    { target: "shaderParam1", source: "groove", mode: "add", amount: 0.25 },
    { target: "shaderParam2", source: "beatPulse", mode: "pulse", amount: 0.52 },
    { target: "shaderParam3", source: "impact", mode: "pulse", amount: 0.46 }
  ],
  shader_quantum_bloom: [
    { target: "shaderParam0", source: "barPhase", mode: "add", amount: 0.24 },
    { target: "shaderParam1", source: "energy", mode: "add", amount: 0.28 },
    { target: "shaderParam2", source: "onset", mode: "pulse", amount: 0.42 },
    { target: "shaderParam3", source: "impact", mode: "add", amount: 0.4 }
  ]
});

const STORAGE_KEY = "leddj.audioAnimationProfiles.v1";
const profileCache = new WeakMap();
const profileSourceCache = new WeakMap();
const normalizeName = (name) => {
  const raw = String(name || "").toLowerCase().replace(/^builtin:/, "").replace(/\.js$/, "");
  return raw.startsWith("shader_") ? raw : `shader_${raw.replace(/[^a-z0-9]+/g, "_")}`;
};

export function listAudioAnimationProfiles() { return Object.keys(DEFAULT_PROFILES); }

export function getAudioAnimationProfile(name, fallbackMapping = null, storage = globalThis.localStorage) {
  const key = normalizeName(name);
  const cached = storage && profileCache.get(storage)?.get(key);
  if (cached) return cached;
  let profile = null; let source = "none";
  try { const saved = JSON.parse(storage?.getItem(STORAGE_KEY) || "{}"); if (Array.isArray(saved?.[key])) { profile = saved[key]; source = "custom-profile"; } } catch {}
  if (!profile && DEFAULT_PROFILES[key]) { profile = DEFAULT_PROFILES[key].map((item) => ({ ...item })); source = "semantic-profile"; }
  if (!profile) { profile = fallbackMapping ? legacyMappingToModulations(Array.isArray(fallbackMapping) ? Object.fromEntries(fallbackMapping) : fallbackMapping) : []; source = fallbackMapping ? "legacy-fallback" : "none"; }
  if (storage && (typeof storage === "object" || typeof storage === "function")) {
    const cache = profileCache.get(storage) || new Map(); cache.set(key, profile); profileCache.set(storage, cache);
    const sources = profileSourceCache.get(storage) || new Map(); sources.set(key, source); profileSourceCache.set(storage, sources);
  }
  return profile;
}

export function getAudioAnimationProfileSource(name, fallbackMapping = null, storage = globalThis.localStorage) {
  const key = normalizeName(name);
  const source = storage && profileSourceCache.get(storage)?.get(key);
  return source || (DEFAULT_PROFILES[key] ? "semantic-profile" : (fallbackMapping ? "legacy-fallback" : "none"));
}

export function saveAudioAnimationProfile(name, profile, storage = globalThis.localStorage) {
  const key = normalizeName(name); let saved = {};
  try { saved = JSON.parse(storage?.getItem(STORAGE_KEY) || "{}"); } catch {}
  saved[key] = Array.isArray(profile) ? profile.map((item) => ({ ...item })) : [];
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch {}
  if (storage && (typeof storage === "object" || typeof storage === "function")) {
    const cache = profileCache.get(storage) || new Map(); cache.set(key, saved[key]); profileCache.set(storage, cache);
    const sources = profileSourceCache.get(storage) || new Map(); sources.set(key, "custom-profile"); profileSourceCache.set(storage, sources);
  }
  return saved[key];
}
