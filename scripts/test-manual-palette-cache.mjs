import assert from 'node:assert/strict';
import { createLayerRuntime } from '../public/layer_runtime.js';

globalThis.document = { createElement() { throw new Error('Unexpected DOM access'); } };
let paletteReads = 0;
let hexReads = 0;
const fallback = ['#ff003c', '#12d6ff', '#ffe600'];
const normalize = palette => fallback.map((color, index) => /^#[0-9a-f]{6}$/i.test(palette?.colors?.[index] || '')
  ? palette.colors[index].toLowerCase() : color);
const activeColors = palette => {
  paletteReads += 1;
  const colors = normalize(palette);
  const active = Array.isArray(palette?.active)
    ? [0, 1, 2].map(index => palette.active[index] !== false)
    : [true, false, false];
  if (!active.some(Boolean)) active[0] = true;
  return colors.filter((_, index) => active[index]);
};
const hexToRgb = hex => {
  hexReads += 1;
  return [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16));
};
const runtime = createLayerRuntime({
  state: { master: 1 }, settings: { brightnessLimit: 1, gamma: 1 }, transitions: {},
  RAW_PREVIEW_FPS: 30, clamp01: value => Math.max(0, Math.min(1, value)),
  clamp: value => Math.max(0, Math.min(255, value)), WRef: () => 300, HRef: () => 8,
  tRef: () => 0, activeManualPaletteColors: activeColors, hexToRgb,
  mixColor: () => { throw new Error('manual palette hotpath should interpolate directly'); }
});
const palette = { colors: ['#000000', '#ff0000', '#ffffff'], active: [true, true, false] };
assert.deepEqual(runtime.manualPaletteColor(palette, 0.5), [127.5, 0, 0]);
for (let index = 0; index < 100; index += 1) runtime.manualPaletteColor(palette, index / 99);
assert.equal(paletteReads, 1, 'stable palette should normalize once');
assert.equal(hexReads, 2, 'stable active colors should parse once');

palette.colors[1] = '#00ff00';
assert.deepEqual(runtime.manualPaletteColor(palette, 0.5), [0, 127.5, 0]);
assert.equal(paletteReads, 2, 'in-place color mutation should invalidate cache');
palette.active = [false, false, true];
assert.deepEqual(runtime.manualPaletteColor(palette, 0.25), [255, 255, 255]);
assert.equal(paletteReads, 3, 'active slot mutation should invalidate cache');

console.log('MANUAL_PALETTE_CACHE: PASS');
