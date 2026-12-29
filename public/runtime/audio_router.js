import { applyAudioModulations } from './audio_modulation_engine.js';

export const AUDIO_ROUTER_VERSION = 'AUDIO-ROUTER-V3-LAYERED';
export const AUDIO_ROUTER_LAYERS = Object.freeze([
  ['l1', 'Layer 1'], ['l2', 'Layer 2'], ['both', 'Both layers']
]);
export const AUDIO_ROUTER_SOURCES = Object.freeze([
  ['bass', 'Bass'], ['mid', 'Mid'], ['treble', 'Treble'], ['energy', 'Energy'],
  ['groove', 'Groove'], ['kick', 'Kick'], ['snare', 'Snare'], ['hihat', 'Hi-hat'],
  ['beatPulse', 'Beat pulse'], ['onset', 'Onset'], ['impact', 'Impact'], ['drop', 'Drop'],
  ['downbeat', 'Downbeat'], ['brightness', 'Brightness'], ['air', 'Air'], ['spectralFlux', 'Flux'],
  ['lowAttack', 'Low attack'], ['highAttack', 'High attack'], ['clap', 'Clap'], ['tom', 'Tom'],
  ['vocal', 'Vocal'], ['motion', 'Motion'], ['pulse', 'Pulse'], ['beatPhase', 'Beat phase'],
  ['barPhase', 'Bar phase'], ['confidence', 'Confidence'], ['bpm', 'BPM']
]);
export const AUDIO_ROUTER_TARGETS = Object.freeze([
  ['shaderParam0', 'Shader P1'], ['shaderParam1', 'Shader P2'],
  ['shaderParam2', 'Shader P3'], ['shaderParam3', 'Shader P4'],
  ['master', 'Master'],
  ['l1Level', 'L1 level'], ['l2Level', 'L2 level'], ['crossfader', 'Crossfader'],
  ['fx1Amount', 'FX1 amount'], ['fx1Rate', 'FX1 rate'], ['fx2Amount', 'FX2 amount'], ['fx2Rate', 'FX2 rate'],
  ['masterFxAmount', 'Master FX amount'], ['masterFxRate', 'Master FX rate'],
  ['allowDropScenes', 'Allow drop scenes'], ['stepDensity', 'StepSeq density']
]);
export const AUDIO_ROUTER_MODES = Object.freeze([
  ['add', 'ADD'], ['multiply', 'MULTIPLY'], ['replace', 'REPLACE'],
  ['pulse', 'PULSE'], ['trigger', 'TRIGGER'], ['quantizeToBeat', 'BEAT'], ['quantizeToBar', 'BAR']
]);
export const AUDIO_ROUTER_CURVES = Object.freeze([
  ['linear', 'Linear'], ['smoothstep', 'Smooth'], ['exponential', 'Exponential'],
  ['logarithmic', 'Logarithmic'], ['pulse', 'Pulse']
]);
const ROUTER_CALIBRATED_SOURCES = new Set(AUDIO_ROUTER_SOURCES.map(([key]) => key));

const STORAGE_KEY = 'leddj.audioRouter.v1';
let cachedAudioRouterConfig = null;
let preparedAudioCache = null;
let preparedAudioCacheRevision = null;
let preparedAudioCacheConfig = null;
const routeSelectionCache = new WeakMap();
const DEFAULT_LAYER_PARAM_ROUTES = [
  { layer: 'l1', source: 'bass', target: 'shaderParam0', mode: 'add', amount: 0.30, curve: 'smoothstep' },
  { layer: 'l1', source: 'groove', target: 'shaderParam1', mode: 'add', amount: 0.18, curve: 'smoothstep' },
  { layer: 'l1', source: 'beatPulse', target: 'shaderParam2', mode: 'pulse', amount: 0.50, curve: 'pulse' },
  { layer: 'l1', source: 'impact', target: 'shaderParam3', mode: 'add', amount: 0.42, curve: 'exponential' },
  { layer: 'l2', source: 'treble', target: 'shaderParam0', mode: 'add', amount: 0.30, curve: 'smoothstep' },
  { layer: 'l2', source: 'air', target: 'shaderParam1', mode: 'add', amount: 0.18, curve: 'smoothstep' },
  { layer: 'l2', source: 'onset', target: 'shaderParam2', mode: 'pulse', amount: 0.50, curve: 'pulse' },
  { layer: 'l2', source: 'spectralFlux', target: 'shaderParam3', mode: 'add', amount: 0.42, curve: 'exponential' }
].map(route => ({ ...route, min: 0, max: 1, enabled: true }));
const DEFAULT_ROUTES = DEFAULT_LAYER_PARAM_ROUTES;
export const AUDIO_ROUTER_PRESETS = Object.freeze({
  // Keep the compact preset useful for the shader gallery: all four
  // programmable shader lanes are present instead of silently exposing only
  // P1. Operators can still disable individual rows or choose a custom patch.
  minimal: { label: 'Layered · 8 PARAM', routes: DEFAULT_ROUTES },
  ambient: { label: 'Ambient', routes: [
    { source: 'mid', target: 'shaderParam2', mode: 'add', amount: .18, curve: 'smoothstep' },
    { source: 'groove', target: 'shaderParam1', mode: 'add', amount: .12, curve: 'smoothstep' },
    { source: 'energy', target: 'shaderParam3', mode: 'add', amount: .16, curve: 'linear' }
  ]},
  'bass-impact': { label: 'Bass Impact', routes: [
    { source: 'bass', target: 'shaderParam0', mode: 'add', amount: .38, curve: 'exponential' },
    { source: 'kick', target: 'shaderParam3', mode: 'pulse', amount: .62, curve: 'pulse' },
    { source: 'impact', target: 'shaderParam2', mode: 'add', amount: .32, curve: 'exponential' }
  ]},
  club: { label: 'Club', routes: [
    { source: 'bass', target: 'shaderParam0', mode: 'add', amount: .34, curve: 'smoothstep' },
    { source: 'groove', target: 'shaderParam1', mode: 'add', amount: .24, curve: 'smoothstep' },
    { source: 'kick', target: 'shaderParam3', mode: 'pulse', amount: .55, curve: 'pulse' },
    { source: 'beatPulse', target: 'master', mode: 'pulse', amount: .18, curve: 'pulse' }
  ]},
  'full-reactive': { label: 'Full Reactive', routes: [
    { source: 'bass', target: 'shaderParam0', mode: 'add', amount: .38, curve: 'smoothstep' },
    { source: 'groove', target: 'shaderParam1', mode: 'add', amount: .28, curve: 'smoothstep' },
    { source: 'treble', target: 'shaderParam2', mode: 'add', amount: .28, curve: 'linear' },
    { source: 'impact', target: 'shaderParam3', mode: 'add', amount: .45, curve: 'exponential' },
    { source: 'drop', target: 'master', mode: 'trigger', amount: .35, curve: 'pulse' }
  ]}
});
const PROFILE_PRESETS = Object.freeze({ subtle: 'minimal', ambient: 'ambient', beat: 'club', club: 'club', bass: 'bass-impact', 'full-impact': 'full-reactive', cinematic: 'ambient' });

const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));
const valid = (list, value, fallback) => list.some(([key]) => key === value) ? value : fallback;
const LEGACY_TARGET_ALIASES = Object.freeze({ scale: 'shaderParam0', speed: 'shaderParam1', shape: 'shaderParam2', intensity: 'shaderParam3' });

export function normalizeAudioRouterRoute(route = {}) {
  const min = clamp01(route.min ?? 0);
  const max = Math.max(min, clamp01(route.max ?? 1));
  return {
    layer: valid(AUDIO_ROUTER_LAYERS, route.layer, 'both'),
    source: valid(AUDIO_ROUTER_SOURCES, route.source, 'bass'),
    target: valid(AUDIO_ROUTER_TARGETS, LEGACY_TARGET_ALIASES[route.target] || route.target, 'shaderParam0'),
    mode: valid(AUDIO_ROUTER_MODES, route.mode, 'add'),
    amount: Math.max(0, Math.min(3, Number(route.amount ?? 0.3) || 0)),
    limiter: Math.max(0.05, Math.min(3, Number(route.limiter ?? 1) || 1)),
    threshold: clamp01(route.threshold ?? 0),
    attackMs: Math.max(0, Math.min(2000, Number(route.attackMs) || 0)),
    releaseMs: Math.max(0, Math.min(4000, Number(route.releaseMs) || 0)),
    // null means inherit the global router Smooth value; a number is a
    // per-route override, including 0 for an intentionally immediate route.
    smoothing: route.smoothing == null ? null : clamp01(route.smoothing),
    min,
    max,
    curve: valid(AUDIO_ROUTER_CURVES, route.curve, 'linear'),
    enabled: route.enabled !== false,
    solo: route.solo === true,
    muted: route.muted === true,
    invert: route.invert === true,
    bipolar: route.bipolar === true
  };
}

export function getDefaultAudioRouterRoutes() {
  return DEFAULT_ROUTES.map(route => ({ ...route }));
}

export function listAudioRouterPresets() {
  return Object.entries(AUDIO_ROUTER_PRESETS).map(([id, preset]) => ({ id, label: preset.label }));
}

export function getAudioRouterPresetRoutes(id = 'minimal') {
  const preset = AUDIO_ROUTER_PRESETS[id] || AUDIO_ROUTER_PRESETS.minimal;
  return preset.routes.map(route => normalizeAudioRouterRoute(route));
}

export function getAudioRouterPresetForProfile(profile = 'beat') {
  return PROFILE_PRESETS[profile] || 'club';
}

export function getAudioRouterConfig(storage = globalThis.localStorage) {
  if (storage === globalThis.localStorage && cachedAudioRouterConfig) return cachedAudioRouterConfig;
  let saved = null;
  try { saved = JSON.parse(storage?.getItem(STORAGE_KEY) || 'null'); } catch {}
  const preset = saved?.preset || 'minimal';
  const routes = Array.isArray(saved?.routes) && saved.routes.length
    ? saved.routes.slice(0, 64).map(normalizeAudioRouterRoute)
    : getAudioRouterPresetRoutes(preset);
  const config = { version: AUDIO_ROUTER_VERSION, active: saved?.active === true, mode: saved?.mode || 'preset', preset, inputGate: clamp01(saved?.inputGate ?? 0), inputGain: Math.max(0, Math.min(3, Number(saved?.inputGain ?? 1) || 1)), smoothing: clamp01(saved?.smoothing ?? .55), noiseFloor: clamp01(saved?.noiseFloor ?? 0), sourceSensitivity: { ...(saved?.sourceSensitivity || {}) }, transientHoldMs: Math.max(0, Math.min(1500, Number(saved?.transientHoldMs) || 0)), hysteresis: Math.max(0, Math.min(.5, Number(saved?.hysteresis) || 0)), globalLimiter: Math.max(.05, Math.min(3, Number(saved?.globalLimiter ?? 1) || 1)), routes };
  if (storage === globalThis.localStorage) cachedAudioRouterConfig = config;
  return config;
}

export function saveAudioRouterConfig(config = {}, storage = globalThis.localStorage) {
  const next = {
    version: AUDIO_ROUTER_VERSION,
    active: config.active === true,
    mode: config.mode || 'custom',
    preset: config.preset || 'custom',
    inputGate: clamp01(config.inputGate ?? 0),
    inputGain: Math.max(0, Math.min(3, Number(config.inputGain ?? 1) || 1)),
    smoothing: clamp01(config.smoothing ?? .55),
    noiseFloor: clamp01(config.noiseFloor ?? 0),
    sourceSensitivity: { ...(config.sourceSensitivity || {}) },
    transientHoldMs: Math.max(0, Math.min(1500, Number(config.transientHoldMs) || 0)),
    hysteresis: Math.max(0, Math.min(.5, Number(config.hysteresis) || 0)),
    globalLimiter: Math.max(.05, Math.min(3, Number(config.globalLimiter ?? 1) || 1)),
    routes: (Array.isArray(config.routes) ? config.routes : DEFAULT_ROUTES).slice(0, 64).map(normalizeAudioRouterRoute)
  };
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
  if (storage === globalThis.localStorage) cachedAudioRouterConfig = next;
  try { globalThis.leddjAudioRouterRevision = (globalThis.leddjAudioRouterRevision || 0) + 1; } catch {}
  try { globalThis.leddjAudioRouterConfig = next; globalThis.dispatchEvent?.(new CustomEvent('leddj-audio-router-change', { detail: next })); } catch {}
  return next;
}

function effectiveRoutes(config) {
  // Plain route objects used by integrations/tests keep legacy immediate
  // semantics. Persisted/UI router configs carry `smoothing` explicitly.
  const globalSmoothing = clamp01(config?.smoothing ?? 0);
  const soloActive = config.routes.some(route => route.solo === true && route.muted !== true && route.enabled !== false);
  return config.routes.map(route => {
    const inactiveBySolo = soloActive && route.solo !== true;
    if (route.muted === true || inactiveBySolo || route.attackMs || route.releaseMs) {
      return inactiveBySolo || route.muted === true ? { ...route, enabled: false } : route;
    }
    const smoothing = route.smoothing == null ? globalSmoothing : clamp01(route.smoothing);
    if (!smoothing) return route;
    return {
      ...route,
      attackMs: Math.round(35 + smoothing * 125),
      releaseMs: Math.round(140 + smoothing * 560)
    };
  });
}

export function saveAudioRouterPreset(preset, storage = globalThis.localStorage) {
  return saveAudioRouterConfig({ active: true, mode: 'preset', preset, routes: getAudioRouterPresetRoutes(preset) }, storage);
}

export function saveAudioRouterProfile(name, routes, storage = globalThis.localStorage) {
  const key = String(name || '').trim().slice(0, 40);
  if (!key || !Array.isArray(routes) || !routes.length) return false;
  let profiles = {};
  try { profiles = JSON.parse(storage?.getItem(`${STORAGE_KEY}.profiles`) || '{}'); } catch {}
  profiles[key] = routes.map(normalizeAudioRouterRoute);
  try { storage?.setItem(`${STORAGE_KEY}.profiles`, JSON.stringify(profiles)); } catch {}
  return key;
}

export function listAudioRouterProfiles(storage = globalThis.localStorage) {
  try { return Object.keys(JSON.parse(storage?.getItem(`${STORAGE_KEY}.profiles`) || '{}')); } catch { return []; }
}

export function loadAudioRouterProfile(name, storage = globalThis.localStorage) {
  try { const profiles = JSON.parse(storage?.getItem(`${STORAGE_KEY}.profiles`) || '{}'); return Array.isArray(profiles?.[name]) ? profiles[name].map(normalizeAudioRouterRoute) : null; } catch { return null; }
}

export function getAudioRouterRoutesForParams(config = getAudioRouterConfig()) {
  if (!config.active) return [];
  const cached = routeSelectionCache.get(config);
  if (cached?.routes === config.routes && cached.params) return cached.params;
  const params = effectiveRoutes(config).filter(route => route.target !== 'master');
  routeSelectionCache.set(config, { routes: config.routes, params });
  return params;
}

export function getAudioRouterRoutesForMaster(config = getAudioRouterConfig()) {
  if (!config.active) return [];
  const cached = routeSelectionCache.get(config);
  if (cached?.routes === config.routes && cached.master) return cached.master;
  const master = effectiveRoutes(config).filter(route => route.target === 'master').map(route => ({ ...route, index: 0 }));
  routeSelectionCache.set(config, { ...(cached || {}), routes: config.routes, master });
  return master;
}

export function applyAudioRouter(params, audio, config = getAudioRouterConfig()) {
  return applyAudioModulations(params, prepareAudioRouterAudio(audio, config), getAudioRouterRoutesForParams(config));
}

export function prepareAudioRouterAudio(audio = {}, config = getAudioRouterConfig()) {
  const revision = globalThis.leddjAudioRouterRevision || 0;
  if (preparedAudioCache
    && preparedAudioCache.audio === audio
    && preparedAudioCacheRevision === revision
    && preparedAudioCacheConfig === config) {
    return preparedAudioCache.value;
  }
  const gate = Math.max(clamp01(config.inputGate ?? 0), clamp01(config.noiseFloor ?? 0));
  const gain = Math.max(0, Math.min(3, Number(config.inputGain ?? 1) || 1));
  const sensitivity = config.sourceSensitivity || {};
  const prepared = { ...audio };
  prepared.__audioRouterGlobalLimiter = Math.max(.05, Math.min(3, Number(config.globalLimiter ?? 1) || 1));
  prepared.__audioRouterTransientHoldMs = Math.max(0, Math.min(1500, Number(config.transientHoldMs) || 0));
  prepared.__audioRouterHysteresis = Math.max(0, Math.min(.5, Number(config.hysteresis) || 0));
  for (const source of ROUTER_CALIBRATED_SOURCES) {
    const raw = source === 'bpm'
      ? clamp01((Number(audio[source]) - 60) / 140)
      : clamp01(audio[source]);
    const sourceGain = Math.max(.1, Math.min(4, Number(sensitivity[source] ?? 1) || 1));
    prepared[source] = raw <= gate ? 0 : Math.min(1, ((raw - gate) / Math.max(0.001, 1 - gate)) * gain * sourceGain);
  }
  preparedAudioCache = { audio, value: prepared };
  preparedAudioCacheRevision = revision;
  preparedAudioCacheConfig = config;
  return prepared;
}

const SHADER_ROUTE_TARGETS = new Set([
  'shaderParam0', 'shaderParam1', 'shaderParam2', 'shaderParam3',
  'master'
]);
const SHADER_PARAM_INDEX = Object.freeze({
  shaderParam0: 0, shaderParam1: 1, shaderParam2: 2, shaderParam3: 3
});
const AUDIO_ROUTER_TARGET_RANGES = Object.freeze({
  master: Object.freeze([0, 2]),
  stepDensity: Object.freeze([0, 1.5])
});

function clampAudioRouterTarget(target, value) {
  const range = AUDIO_ROUTER_TARGET_RANGES[target] || [0, 1];
  const numeric = Number(value);
  return Math.max(range[0], Math.min(range[1], Number.isFinite(numeric) ? numeric : range[0]));
}
function routedContribution(route, audio, config, prepared = prepareAudioRouterAudio(audio, config)) {
  // A multiply envelope needs a unit reference, while additive envelopes
  // start at zero. Use the same gate, curve and smoothing as u_params.
  const base = route.mode === 'multiply' ? 1 : 0;
  const result = applyAudioModulations([base], prepared, [{ ...route, index: 0 }], { unclamped: true });
  return clamp01(result.params[0] - base);
}

export function getAudioRouterShaderState(audio = {}, config = getAudioRouterConfig(), preparedAudio = null) {
  const output = {
    shaderParam0: 0, shaderParam1: 0, shaderParam2: 0, shaderParam3: 0,
    master: 0
  };
  const shader = {};
  const layerTargets = {
    l1: { shaderParam0: 0, shaderParam1: 0, shaderParam2: 0, shaderParam3: 0 },
    l2: { shaderParam0: 0, shaderParam1: 0, shaderParam2: 0, shaderParam3: 0 }
  };
  if (!config.active) return { shader, targetBus: output, layerTargets };
  const prepared = preparedAudio || prepareAudioRouterAudio(audio, config);
  for (const route of effectiveRoutes(config).filter(item => item.enabled !== false && SHADER_ROUTE_TARGETS.has(item.target))) {
    const contribution = routedContribution(route, audio, config, prepared);
    shader[route.source] = Math.max(Number(shader[route.source] || 0), contribution);
    output[route.target] = Math.max(output[route.target], contribution);
    if (route.target !== 'master') {
      const layers = route.layer === 'l1' || route.layer === 'l2' ? [route.layer] : ['l1', 'l2'];
      for (const layer of layers) layerTargets[layer][route.target] = Math.max(layerTargets[layer][route.target], contribution);
    }
  }
  return { shader, targetBus: output, layerTargets };
}

export function getAudioRouterShaderUniforms(audio = {}, config = getAudioRouterConfig()) {
  return getAudioRouterShaderState(audio, config).shader;
}

export function getAudioRouterTargetBus(audio = {}, config = getAudioRouterConfig()) {
  return getAudioRouterShaderState(audio, config).targetBus;
}

export function getAudioRouterRouteTrace(audio = {}, bases = {}, config = getAudioRouterConfig(), preparedAudio = null) {
  if (!config.active) return [];
  const prepared = preparedAudio || prepareAudioRouterAudio(audio, config);
  return effectiveRoutes(config)
    .map((route, index) => {
      if (route.enabled === false) return null;
      const base = Number(bases[route.target] ?? (
        route.mode === 'multiply' || route.target === 'master' ? 1 : 0
      ));
      // The trace must evaluate the same shader parameter that the route
      // targets.  Using index 0 for every route made P2–P4 diagnostics look
      // wrong even though the render path itself used the correct target.
      const targetIndex = SHADER_PARAM_INDEX[route.target];
      const modulation = Number.isInteger(targetIndex)
        ? { ...route, index: targetIndex }
        : { ...route, index: 0 };
      const traceParams = [0, 0, 0, 0];
      if (Number.isInteger(targetIndex)) traceParams[targetIndex] = base;
      else traceParams[0] = base;
      const evaluated = applyAudioModulations(traceParams, prepared, [modulation], { unclamped: true })
        .params[Number.isInteger(targetIndex) ? targetIndex : 0];
      const final = route.target === 'allowDropScenes'
        ? evaluated > base
        : clampAudioRouterTarget(route.target, evaluated);
      return Object.freeze({
        index,
        layer: route.layer || 'both',
        source: route.source,
        target: route.target,
        mode: route.mode,
        input: clamp01(prepared[route.source]),
        base,
        contribution: route.target === 'allowDropScenes'
          ? (final ? 1 : 0) - (base > 0 ? 1 : 0)
          : (() => {
            const range = AUDIO_ROUTER_TARGET_RANGES[route.target] || [0, 1];
            const delta = Number(evaluated) - base;
            return Math.max(-range[1], Math.min(range[1], Number.isFinite(delta) ? delta : 0));
          })(),
        final,
        amount: Number(route.amount || 0),
        curve: route.curve
      });
    })
    .filter(Boolean);
}

export function getAudioRouterPerformanceTargets(audio, bases = {}, config = getAudioRouterConfig(), preparedAudio = null) {
  const targets = { ...bases };
  if (!config.active) return targets;
  const prepared = preparedAudio || prepareAudioRouterAudio(audio, config);
  for (const route of effectiveRoutes(config).filter(item => item.enabled !== false && AUDIO_ROUTER_TARGETS.some(([key]) => key === item.target))) {
    if (['shaderParam0', 'shaderParam1', 'shaderParam2', 'shaderParam3', 'master'].includes(route.target)) continue;
    const base = route.target === 'stepDensity'
      ? clampAudioRouterTarget(route.target, targets[route.target] ?? 0)
      : clamp01(targets[route.target] ?? 0);
    const routed = applyAudioModulations(
      [base],
      prepared,
      [{ ...route, index: 0 }],
      { unclamped: route.target === 'stepDensity' }
    ).params[0];
    targets[route.target] = route.target === 'allowDropScenes'
      ? routed > base
      : clampAudioRouterTarget(route.target, routed);
  }
  return targets;
}

// Classic runtime modules (StepSeq and legacy panels) cannot import ES
// modules directly. Expose read-only router accessors so they use the same
// evaluator as CPU/GPU rendering instead of UI-maintained mirror globals.
try {
  globalThis.leddjGetAudioRouterConfig = getAudioRouterConfig;
  globalThis.leddjGetAudioRouterPerformanceTargets = getAudioRouterPerformanceTargets;
} catch {}
