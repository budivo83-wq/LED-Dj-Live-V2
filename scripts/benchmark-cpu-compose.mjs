import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createFrameComposer } from '../public/runtime/frame_composer.js';
import { createLayerRuntime } from '../public/layer_runtime.js';

// Offline composition benchmark: deterministic layer inputs, real composer,
// FX and correction table. Excludes animation shaders, DOM and transport.
const clamp01 = value => Math.max(0, Math.min(1, value));
// The layer runtime constructs an unused preview cache. Fail if this offline
// benchmark accidentally enters a DOM path.
globalThis.document = { createElement() { throw new Error('Unexpected DOM access'); } };
const state = { master: 0.8, blendMode: 'screen', l1: { master: 1 }, l2: { master: 0.7 } };
let beat = 0;
let transition = null;
const runtime = createLayerRuntime({ state, settings: { brightnessLimit: 0.9, gamma: 2.2 },
  transitions: {}, clamp01, clamp: value => Math.max(0, Math.min(255, value)),
  WRef: () => 300, HRef: () => 8, tRef: () => beat, RAW_PREVIEW_FPS: 30 });
const composer = createFrameComposer({ clamp01, easeInOut: t => t * t * (3 - 2 * t),
  // Keep both compositor variants on the same synthetic clock. Without this
  // explicit clock the composer samples performance.now(), so the benchmark
  // compares different visual times and falsely reports RGB mismatches.
  getVisualTime: () => beat,
  getBeatPosition: () => beat, getState: () => state,
  getLayerRuntime: () => runtime, getLayerState: key => state[key],
  getLayerVisibility: () => 1, getTransitions: () => ({ blend: transition }),
  getTransitionProgress: () => 0.4,
  getLayerColor: (key, x, y) => [(x * 7 + y) % 256, (y * 31 + x) % 256, key === 'l1' ? 72 : 180] });
const fx = mode => ({ mode, hold: true, amount: 0.45, rate: 0.65 });
const effects = ['pulse', 'shimmer', 'glitchMix', 'invert'].map(fx);
function compose(into, index) {
  beat = index / 13;
  composer.beginFrame();
  const frame = new Uint8Array(300 * 8 * 3);
  const scratch = Array.from({ length: 8 }, () => [0, 0, 0]);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 300; x++) {
    const apply = (color, slot) => into
      ? composer.applySingleFxInPlace(color, effects[slot], x, y, slot, scratch[slot])
      : composer.applySingleFx(color, effects[slot], x, y, slot);
    const aBase = into
      ? composer.renderPixelColorInPlace('l1', x, y, 0.6, scratch[6])
      : composer.renderPixelColor('l1', x, y, 0.6);
    const bBase = into
      ? composer.renderPixelColorInPlace('l2', x, y, 0.4, scratch[7])
      : composer.renderPixelColor('l2', x, y, 0.4);
    const a = apply(aBase, 0);
    const b = apply(bBase, 1);
    const blended = into ? composer.blendInPlace(a, b, scratch[4]) : composer.blend(a, b);
    const post = apply(apply(blended, 2), 3);
    const color = into ? composer.applyOutputCorrectionInPlace(post, scratch[5]) : composer.applyOutputCorrection(post);
    frame.set(color, (y * 300 + x) * 3);
  }
  return frame;
}
for (const mode of ['add', 'screen', 'multiply', 'mix', 'max', 'glitchMix', 'softlight']) {
  state.blendMode = mode;
  for (const fade of [null, { mode: 'difference' }]) {
    transition = fade;
    for (let i = 0; i < 8; i++) assert.deepEqual(compose(true, i), compose(false, i));
  }
}
console.log('PASS: 112 full RGB frames identical, including blend transitions');
transition = null;
state.blendMode = 'screen';
for (let i = 0; i < 50; i++) { compose(false, i); compose(true, i); }
const times = [[], []];
let checksum = 0;
for (let i = 0; i < 160; i++) {
  // Alternate order to reduce warmup/order bias.
  for (const variant of i % 2 ? [1, 0] : [0, 1]) {
    const start = performance.now();
    const frame = compose(Boolean(variant), i);
    times[variant].push(performance.now() - start);
    checksum += frame[i % frame.length];
  }
}
const summary = samples => {
  samples.sort((a, b) => a - b);
  return { medianMs: +samples[80].toFixed(3), p95Ms: +samples[152].toFixed(3) };
};
console.log(JSON.stringify({ scope: 'Node CPU composition, synthetic layers, four active FX, 300x8',
  legacy: summary(times[0]), scratch: summary(times[1]), checksum }, null, 2));
