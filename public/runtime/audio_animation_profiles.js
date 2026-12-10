import { legacyMappingToModulations } from './audio_modulation_engine.js';

export const AUDIO_ANIMATION_PROFILE_VERSION = 'AUDIO-ANIMATION-PROFILES-V1';

const DEFAULT_PROFILES = Object.freeze({
  shader_bass_pressure: [
    { target: 'scale', source: 'bass', mode: 'add', amount: 0.35 },
    { target: 'speed', source: 'groove', mode: 'add', amount: 0.18 },
    { target: 'shape', source: 'beatPulse', mode: 'pulse', amount: 0.55 },
    { target: 'intensity', source: 'impact', mode: 'add', amount: 0.42 }
  ],
  shader_kick_mandala: [
    { target: 'scale', source: 'bass', mode: 'add', amount: 0.25 },
    { target: 'speed', source: 'beatPhase', mode: 'quantizeToBeat', amount: 0.2 },
    { target: 'shape', source: 'kick', mode: 'replace', amount: 0.5 },
    { target: 'intensity', source: 'impact', mode: 'pulse', amount: 0.72 }
  ],
  shader_drop_mandala: [
    { target: 'scale', source: 'bass', mode: 'add', amount: 0.28 },
    { target: 'speed', source: 'barPhase', mode: 'add', amount: 0.22 },
    { target: 'shape', source: 'impact', mode: 'add', amount: 0.4 },
    { target: 'intensity', source: 'drop', mode: 'trigger', amount: 0.75 }
  ],
  shader_rhythm_ribbons: [
    { target: 'scale', source: 'groove', mode: 'add', amount: 0.22 },
    { target: 'speed', source: 'barPhase', mode: 'add', amount: 0.2 },
    { target: 'shape', source: 'mid', mode: 'add', amount: 0.25 },
    { target: 'intensity', source: 'beatPulse', mode: 'pulse', amount: 0.48 }
  ]
});

const STORAGE_KEY = 'leddj.audioAnimationProfiles.v1';
const normalizeName = name => {
  const raw = String(name || '').toLowerCase().replace(/^builtin:/, '').replace(/\.js$/, '');
  return raw.startsWith('shader_') ? raw : `shader_${raw.replace(/[^a-z0-9]+/g, '_')}`;
};

export function listAudioAnimationProfiles() {
  return Object.keys(DEFAULT_PROFILES);
}

export function getAudioAnimationProfile(name, fallbackMapping = null, storage = globalThis.localStorage) {
  const key = normalizeName(name);
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) || '{}');
    if (Array.isArray(saved?.[key])) return saved[key];
  } catch {}
  if (DEFAULT_PROFILES[key]) return DEFAULT_PROFILES[key].map(item => ({ ...item }));
  return fallbackMapping ? legacyMappingToModulations(Array.isArray(fallbackMapping) ? Object.fromEntries(fallbackMapping) : fallbackMapping) : [];
}

export function saveAudioAnimationProfile(name, profile, storage = globalThis.localStorage) {
  const key = normalizeName(name);
  let saved = {};
  try { saved = JSON.parse(storage?.getItem(STORAGE_KEY) || '{}'); } catch {}
  saved[key] = Array.isArray(profile) ? profile.map(item => ({ ...item })) : [];
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch {}
  try { globalThis.dispatchEvent?.(new CustomEvent('leddj-audio-animation-profile', { detail: { name: key, profile: saved[key] } })); } catch {}
  return saved[key];
}
