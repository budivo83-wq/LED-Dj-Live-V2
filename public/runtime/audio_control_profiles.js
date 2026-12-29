export const AUDIO_CONTROL_PROFILES = Object.freeze({
  off: { label: 'OFF', audioReactiveEnabled: false, globalGain: 0, masterGain: 0, kickBoost: 0, maxBrightness: 1, maxStrobeRate: 0, allowSpeed: false, allowMaster: false, allowDropScenes: false },
  subtle: { label: 'SUBTLE', audioReactiveEnabled: true, globalGain: 0.45, masterGain: 0.4, kickBoost: 0.35, maxBrightness: 0.7, maxStrobeRate: 0.25, allowSpeed: true, allowMaster: false, allowDropScenes: false },
  ambient: { label: 'AMBIENT', audioReactiveEnabled: true, globalGain: 0.55, masterGain: 0.25, kickBoost: 0.25, maxBrightness: 0.75, maxStrobeRate: 0.2, allowSpeed: true, allowMaster: false, allowDropScenes: false },
  beat: { label: 'BEAT REACTIVE', audioReactiveEnabled: true, globalGain: 0.9, masterGain: 0.7, kickBoost: 0.7, maxBrightness: 0.9, maxStrobeRate: 0.5, allowSpeed: true, allowMaster: true, allowDropScenes: false },
  club: { label: 'CLUB', audioReactiveEnabled: true, globalGain: 1.1, masterGain: 0.9, kickBoost: 1, maxBrightness: 1, maxStrobeRate: 0.75, allowSpeed: true, allowMaster: true, allowDropScenes: true },
  bass: { label: 'BASS HEAVY', audioReactiveEnabled: true, globalGain: 1.15, masterGain: 0.8, kickBoost: 0.95, maxBrightness: 0.95, maxStrobeRate: 0.55, allowSpeed: true, allowMaster: true, allowDropScenes: true },
  'full-impact': { label: 'FULL IMPACT', audioReactiveEnabled: true, globalGain: 1.3, masterGain: 1, kickBoost: 1, maxBrightness: 1, maxStrobeRate: 1, allowSpeed: true, allowMaster: true, allowDropScenes: true },
  cinematic: { label: 'CINEMATIC', audioReactiveEnabled: true, globalGain: 0.7, masterGain: 0.5, kickBoost: 0.45, maxBrightness: 0.8, maxStrobeRate: 0.3, allowSpeed: false, allowMaster: true, allowDropScenes: false }
});

const STORAGE_KEY = 'leddj.audioControl.profile.v1';
let cachedAudioControlConfig = null;

function readStoredAudioControlConfig(storage) {
  const fallback = { profile: 'beat', ...AUDIO_CONTROL_PROFILES.beat };
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) || 'null');
    const profile = AUDIO_CONTROL_PROFILES[saved?.profile] ? saved.profile : fallback.profile;
    return { profile, ...AUDIO_CONTROL_PROFILES[profile], ...(saved || {}) };
  } catch { return fallback; }
}

export function getAudioControlConfig(storage = globalThis.localStorage) {
  if (storage === globalThis.localStorage && cachedAudioControlConfig) return cachedAudioControlConfig;
  const config = readStoredAudioControlConfig(storage);
  if (storage === globalThis.localStorage) {
    cachedAudioControlConfig = config;
    try { globalThis.leddjAudioControlConfig = config; } catch {}
  }
  return config;
}

export function saveAudioControlConfig(config = {}, storage = globalThis.localStorage) {
  const profile = AUDIO_CONTROL_PROFILES[config.profile] ? config.profile : 'beat';
  const next = { profile, ...AUDIO_CONTROL_PROFILES[profile], ...config };
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
  if (storage === globalThis.localStorage) cachedAudioControlConfig = next;
  try { globalThis.leddjAudioControlConfig = next; globalThis.dispatchEvent?.(new CustomEvent('leddj-audio-control-config', { detail: next })); } catch {}
  return next;
}
