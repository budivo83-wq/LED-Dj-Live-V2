import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: key => store.get(key) || null,
  setItem: (key, value) => store.set(key, String(value))
};

const router = await import('../public/runtime/audio_router.js');
const state = await import('../public/runtime/audio_reactive_state.js');
const profiles = await import('../public/runtime/audio_control_profiles.js');
const engine = await import('../public/runtime/audio_modulation_engine.js');

const freshStore = new Map();
const freshStorage = { getItem: key => freshStore.get(key) || null, setItem: (key, value) => freshStore.set(key, String(value)) };
assert.equal(router.getAudioRouterConfig(freshStorage).active, false, 'fresh install must leave audio routing disabled');
assert.equal(router.getAudioRouterPerformanceTargets({ bass: 1 }, { l1Level: .5 }, { active: false, routes: [{ source: 'bass', target: 'l1Level', mode: 'replace', amount: 1 }] }).l1Level, .5, 'disabled router must not change Performance targets');

profiles.saveAudioControlConfig({ profile: 'club' });
router.saveAudioRouterConfig({
  active: true,
  routes: [{ source: 'bass', target: 'shaderParam1', mode: 'add', amount: 0.5, curve: 'linear' }]
});
state.setAudioReactiveSnapshot({ enabled: true, at: Date.now(), values: { bass: 1 } });
router.saveAudioRouterConfig({ active: false, routes: [{ source: 'bass', target: 'shaderParam1', mode: 'add', amount: 0.5 }] });
assert.equal(state.getEffectiveAudioReactiveState(state.getAudioReactiveState()).bass, 0, 'analysis snapshot must be isolated from output while router is disabled');
assert.deepEqual(state.audioReactiveParams('unknown_animation', [0.2, 0.2, 0.2, 0.2], state.getAudioReactiveState()), [0.2, 0.2, 0.2, 0.2], 'disabled router must leave animation parameters untouched');
router.saveAudioRouterConfig({ active: true, routes: [{ source: 'bass', target: 'shaderParam1', mode: 'add', amount: 0.5, curve: 'linear' }] });
const params = state.audioReactiveParams('unknown_animation', [0.2, 0.2, 0.2, 0.2], state.getAudioReactiveState());
assert.ok(params[1] > 0.2, 'custom Bass → Speed route was not applied');
assert.equal(params[0], 0.2);
const route = { source: 'bass', target: 'shaderParam1', mode: 'add', amount: 1, attackMs: 1000, releaseMs: 1000 };
engine.applyAudioModulations([0, 0, 0, 0], { bass: 0, at: 1000 }, [route]);
const attack = engine.applyAudioModulations([0, 0, 0, 0], { bass: 1, at: 1100 }, [route]).params[1];
assert.ok(attack > 0 && attack < 1, 'attack smoothing must limit a sudden rise');
const targets = router.getAudioRouterPerformanceTargets({ bass: 1 }, { l1Level: .5 }, { active: true, routes: [{ source: 'bass', target: 'l1Level', mode: 'replace', amount: .5, curve: 'linear' }] });
assert.equal(targets.l1Level, .75, 'performance target route must reach L1 level');
router.saveAudioRouterConfig({ active: true, routes: [
  { source: 'kick', target: 'shaderParam2', mode: 'replace', amount: 1, curve: 'linear' },
  { source: 'confidence', target: 'shaderParam3', mode: 'add', amount: .5, curve: 'linear' }
] });
const mappedShaderParams = state.audioReactiveParams('unknown_animation', [0.2, 0.2, 0.2, 0.2], { enabled: true, kick: 1, confidence: 1, at: Date.now() });
assert.equal(mappedShaderParams[2], 1, 'Kick → Shader P3 route was not applied');
assert.ok(mappedShaderParams[3] > 0.2, 'Confidence → Shader P4 route was not applied');

// Every source exposed by the Audio Router must survive normalization and
// produce a usable modulation value. BPM is intentionally supplied in its
// native range because the router normalizes it to 0..1 internally.
const sourceAudio = Object.fromEntries(router.AUDIO_ROUTER_SOURCES.map(([source]) => [
  source,
  source === 'bpm' ? 120 : 1
]));
const sourceRoutes = router.AUDIO_ROUTER_SOURCES.map(([source]) => ({
  source, target: 'shaderParam0', mode: 'add', amount: 1, curve: 'linear', enabled: true
}));
const sourceConfig = { active: true, routes: sourceRoutes };
const sourceTrace = router.getAudioRouterRouteTrace(sourceAudio, {}, sourceConfig);
assert.equal(sourceTrace.length, router.AUDIO_ROUTER_SOURCES.length, 'not every source reaches the route trace');
for (const entry of sourceTrace) {
  assert.ok(entry.input > 0, `${entry.source} is exposed but has no normalized input`);
  assert.ok(entry.contribution > 0, `${entry.source} is exposed but produces no route contribution`);
}

// Every target shown by the control-plane dropdown must have a live consumer.
// Shader targets use the shader bus, Master uses the master multiplier, and
// the remaining targets use the shared Performance target snapshot.
for (const [target] of router.AUDIO_ROUTER_TARGETS) {
  const config = { active: true, routes: [{ source: 'bass', target, mode: 'add', amount: 1, min: 0, max: 1, curve: 'linear', enabled: true }] };
  const audio = { enabled: true, bass: 1, at: Date.now() };
  if (/^shaderParam[0-3]$/.test(target)) {
    assert.ok(router.getAudioRouterShaderState(audio, config).targetBus[target] > 0, `${target} has no shader consumer`);
  } else if (target === 'master') {
    assert.ok(state.audioReactiveMaster(audio, null, config) > 1, 'master has no output consumer');
  } else {
    const base = target === 'stepDensity' ? 1 : (target === 'allowDropScenes' ? false : 0);
    const routed = router.getAudioRouterPerformanceTargets(audio, { [target]: base }, config)[target];
    assert.notEqual(routed, base, `${target} has no Performance consumer`);
  }
}
console.log(`Audio router: PASS (custom routes plus ${router.AUDIO_ROUTER_TARGETS.length} live targets).`);
