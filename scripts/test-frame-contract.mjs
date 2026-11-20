import assert from 'node:assert/strict';
import {
  FRAME_CONTRACT_VERSION,
  expectedFrameByteLength,
  isValidFrameBytes,
  normalizeFrameInput,
  normalizeFrameDimensions,
  normalizeFrameSource
} from '../public/runtime/frame_contract.js';
import { createOutputTransportAdapter } from '../public/runtime/output_transport_adapter.js';
import { applySingleFxRuntime, applySingleFxRuntimeInto, blendWithModeRuntimeInto } from '../public/fx_controls.js';

assert.equal(FRAME_CONTRACT_VERSION, '1.0.0');
assert.deepEqual(normalizeFrameDimensions({ width: '300.4', height: 8.6 }), { width: 300, height: 9 });
assert.deepEqual(normalizeFrameDimensions({ width: -4, height: Number.NaN }), { width: 0, height: 0 });
assert.equal(expectedFrameByteLength({ width: 4, height: 2 }), 24);
assert.equal(isValidFrameBytes(new Uint8Array(24), { width: 4, height: 2 }), true);
assert.equal(isValidFrameBytes(new Uint8Array(23), { width: 4, height: 2 }), false);
assert.equal(normalizeFrameSource(' generator-live '), 'generator-live');
assert.equal(normalizeFrameSource('', 'fallback'), 'fallback');
assert.deepEqual(normalizeFrameInput(new Uint8Array([1, 2])), {
  frame: new Uint8Array([1, 2]), frameId: 0, timestamp: 0, source: 'unknown', legacyBytes: true
});
assert.equal(normalizeFrameInput({ frame: new Uint8Array(3), frameId: 9, source: 'generator' }).frameId, 9);
assert.equal(normalizeFrameInput({ frame: [] }), null);

let transported = null;
const adapter = createOutputTransportAdapter({
  name: 'test',
  sendFrame: (frame, packet) => { transported = { frame, packet }; }
});
const adapterFrame = new Uint8Array([7]);
assert.equal(adapter.send({ frame: adapterFrame, frameId: 3 }), true);
assert.equal(transported.frame, adapterFrame);
assert.equal(transported.packet.frameId, 3);

const blendDeps = { clamp01: (value) => Math.max(0, Math.min(1, Number(value) || 0)), getBeatPosition: () => 0, state: {} };
for (const mode of ['add', 'fade', 'screen', 'multiply', 'mix', 'max', 'lighten']) {
  const a = [32, 96, 220];
  const b = [220, 64, 16];
  const target = [0, 0, 0];
  const expected = mode === 'multiply'
    ? [(a[0] * b[0]) / 255, (a[1] * b[1]) / 255, (a[2] * b[2]) / 255]
    : mode === 'screen'
    ? [255 - ((255 - a[0]) * (255 - b[0])) / 255, 255 - ((255 - a[1]) * (255 - b[1])) / 255, 255 - ((255 - a[2]) * (255 - b[2])) / 255]
    : mode === 'mix'
    ? [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5]
    : mode === 'max' || mode === 'lighten'
    ? [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])]
    : [Math.min(255, a[0] + b[0]), Math.min(255, a[1] + b[1]), Math.min(255, a[2] + b[2])];
  assert.deepEqual(blendWithModeRuntimeInto(blendDeps, a, b, mode, target), expected, `in-place blend matches ${mode}`);
  assert.notEqual(target, a);
  assert.notEqual(target, b);
}

const fxDeps = { clamp01: (value) => Math.max(0, Math.min(1, Number(value) || 0)), getBeatPosition: () => 2.75 };
for (const mode of ['pulse', 'strobe', 'shimmer', 'spark', 'gate', 'wave', 'crush', 'invert', 'strobeGate', 'beatCut', 'glitchMix']) {
  const color = [24, 128, 232];
  const fx = { flash: true, hold: false, mode, rate: 0.65, amount: 0.45 };
  const target = [0, 0, 0];
  assert.deepEqual(
    applySingleFxRuntimeInto(fxDeps, color, fx, 7, 3, 1, target),
    applySingleFxRuntime(fxDeps, color, fx, 7, 3, 1),
    `in-place FX matches ${mode}`
  );
}

console.log('PASS shared frame contract');
