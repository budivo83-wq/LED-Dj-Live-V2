import assert from 'node:assert/strict';
import { createGpuSceneCandidateRuntime, refreshGpuSceneRuntime } from '../public/runtime/gpu_scene_orchestration.js';
import { setAudioReactiveSnapshot, audioReactiveParams } from '../public/runtime/audio_reactive_state.js';
import { saveAudioRouterConfig } from '../public/runtime/audio_router.js';

const layer = () => ({ params: [0.2, 0.2, 0.2, 0.2], master: 1 });
const anim = { name: 'Bass Pressure', gpu: { functionName: 'testBass' } };
let normalizations = 0;
const deps = {
  state: { enabled: true, cross: 0.5, master: 1, l1: layer(), l2: layer(), fx1: {}, fx2: {} },
  modules: { l1: { anim }, l2: { anim } },
  previewRenderer: { drawShaderScene() {} },
  transitions: { l1: { state: layer(), modules: { anim } } },
  transitionProgress: () => 0.4, easeInOut: value => value,
  normalizedParams: params => { normalizations++; return Float32Array.from(params); },
  getLayerVisibility: () => 1,
  settings: { brightnessLimit: 1, gamma: 1 }, time: 12.5, width: 16, height: 16
};
const at = Date.now();
saveAudioRouterConfig({ active: true, routes: [{ source: 'bass', target: 'shaderParam3', mode: 'add', amount: 0.5, curve: 'linear' }] });
setAudioReactiveSnapshot({ enabled: true, at, values: { bass: 1, beatPulse: 1 } });
const first = createGpuSceneCandidateRuntime(deps);
assert.ok(first.layers[0].params[3] > 0.2);
assert.deepEqual(first.layers[0].params, first.layers[0].transition.params);
assert.equal(first.layers[0].time, 12.5);
assert.equal(first.layers[0].transition.progress, 0.4);
const silent = { enabled: false };
const held = refreshGpuSceneRuntime(first, 13.75, silent);
assert.equal(held.master, 1, 'held scene removes old master modulation when audio stops');
assert.deepEqual(held.layers[0].params, first.layers[0].baseParams);
assert.deepEqual(held.layers[0].transition.params, first.layers[0].transition.baseParams);
assert.equal(held.layers[0].time, 13.75);
assert.equal(held.layers[0].transition.time, 13.75);
assert.equal(held.layers[0].gpu, first.layers[0].gpu, 'refresh keeps the compiled shader');
assert.equal(held.layers[0].transition.progress, 0.4, 'refresh preserves fade state');
const restored = refreshGpuSceneRuntime(held, 14.5, first.audio);
const repeated = refreshGpuSceneRuntime(restored, 14.75, first.audio);
assert.deepEqual(restored.layers[0].params, first.layers[0].params);
assert.deepEqual(repeated.layers[0].params, first.layers[0].params, 'audio modulation must not accumulate');
assert.equal(repeated.master, first.master);
assert.equal(first.layers[0].time, 12.5, 'refresh does not mutate the source scene');
const quantized = refreshGpuSceneRuntime({ ...first, layers: [{ ...first.layers[0], beatSync: true }] }, 15.75, silent);
assert.equal(quantized.layers[0].time, 15);
const second = createGpuSceneCandidateRuntime(deps);
assert.equal(normalizations, 3, 'unchanged layer and transition parameters reuse normalization');
assert.equal(second.layers[0].params, first.layers[0].params);
deps.state.l1.params[0] = 0.7;
assert.ok(createGpuSceneCandidateRuntime(deps).layers[0].params[0] > 0.69);
assert.equal(normalizations, 4, 'only edited parameters are normalized again');

// Even if a dependency updates audio while constructing a scene, all layers
// must use the snapshot captured at the start of that scene.
deps.normalizedParams = params => {
  setAudioReactiveSnapshot({ enabled: false, at: at + 1 });
  return Float32Array.from(params);
};
const consistent = createGpuSceneCandidateRuntime(deps);
assert.equal(consistent.audio.enabled, true);
assert.deepEqual(consistent.layers[1].params,
  audioReactiveParams(anim.name, Float32Array.from(deps.state.l2.params), consistent.audio));
const disabled = createGpuSceneCandidateRuntime(deps);
assert.equal(disabled.audio.enabled, false);
assert.equal(disabled.master, 1);
assert.deepEqual(Array.from(disabled.layers[1].params), Array.from(Float32Array.from(deps.state.l2.params)));
deps.transitions.l1 = null;
assert.equal(createGpuSceneCandidateRuntime(deps).layers[0].transition, null);
console.log('GPU scene audio: PASS (frame consistency, transitions, mutable params, disable, cache invalidation).');
