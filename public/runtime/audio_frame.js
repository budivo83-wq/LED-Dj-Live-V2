import { audioReactiveMaster, getAudioReactiveState, getEffectiveAudioReactiveState } from './audio_reactive_state.js';
import { getAudioRouterConfig, getAudioRouterPerformanceTargets, getAudioRouterRouteTrace, getAudioRouterShaderState, prepareAudioRouterAudio } from './audio_router.js';

export const AUDIO_FRAME_VERSION = 'AUDIO-FRAME-V1';

let lastAudio = null;
let lastRouterRevision = null;
let lastBaseKey = '';
let lastFrame = null;

function audioBaseKey(bases) {
  return ['l1Level', 'l2Level', 'crossfader', 'fx1Amount', 'fx1Rate', 'fx2Amount', 'fx2Rate', 'masterFxAmount', 'masterFxRate', 'allowDropScenes', 'stepDensity']
    .map(key => `${key}:${Number.isFinite(Number(bases?.[key])) ? Number(bases[key]) : String(bases?.[key] ?? '')}`)
    .join('|');
}

// One authoritative audio evaluation for a render tick. Consumers may add
// their own animation-specific params, but must reuse this frame for shared
// Performance targets, shader uniforms and diagnostics.
export function getAudioPerformanceFrame(audio = getAudioReactiveState(), bases = {}) {
  const config = getAudioRouterConfig();
  const routerRevision = globalThis.leddjAudioRouterRevision || 0;
  const baseKey = audioBaseKey(bases);
  if (lastFrame && lastAudio === audio && lastRouterRevision === routerRevision && lastBaseKey === baseKey) {
    try { globalThis.leddjAudioPerformanceFrame = lastFrame; } catch {}
    return lastFrame;
  }
  const effectiveAudio = getEffectiveAudioReactiveState(audio);
  const preparedAudio = prepareAudioRouterAudio(effectiveAudio, config);
  const targets = getAudioRouterPerformanceTargets(effectiveAudio, bases, config, preparedAudio);
  const shaderState = getAudioRouterShaderState(effectiveAudio, config, preparedAudio);
  const activeRoutes = config.active ? config.routes.filter(route => route.enabled !== false) : [];
  const frame = {
    version: AUDIO_FRAME_VERSION,
    timestamp: Date.now(),
    routerActive: config.active === true,
    routeCount: activeRoutes.length,
    rawAudio: audio,
    audio: effectiveAudio,
    targets: Object.freeze({ ...targets }),
    shader: Object.freeze({ ...shaderState.shader }),
    targetBus: Object.freeze({ ...shaderState.targetBus }),
    layerTargets: Object.freeze({
      l1: Object.freeze({ ...(shaderState.layerTargets?.l1 || {}) }),
      l2: Object.freeze({ ...(shaderState.layerTargets?.l2 || {}) })
    }),
    routeTrace: Object.freeze(getAudioRouterRouteTrace(effectiveAudio, bases, config, preparedAudio)),
    masterMultiplier: audioReactiveMaster(effectiveAudio, preparedAudio, config),
    diagnostics: Object.freeze({
      routerActive: config.active === true,
      routeCount: activeRoutes.length,
      audioEnabled: effectiveAudio?.enabled === true,
      sourceTimestamp: Number(effectiveAudio?.at || 0),
      sourceAgeMs: effectiveAudio?.at ? Math.max(0, Date.now() - Number(effectiveAudio.at)) : Infinity,
      activeTargets: [...new Set(activeRoutes.map(route => route.target))]
    })
  };
  lastAudio = audio;
  lastRouterRevision = routerRevision;
  lastBaseKey = baseKey;
  lastFrame = Object.freeze(frame);
  try { globalThis.leddjAudioPerformanceFrame = lastFrame; } catch {}
  return lastFrame;
}
