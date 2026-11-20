import assert from 'node:assert/strict';
import { createStagePreviewRenderer } from '../public/runtime/stage_preview.js';
import { buildSerialFrame } from '../public/runtime/mapping_transform.js';
import { splitRgbByArtnetPatch } from '../src/output/artnet_core.js';

// Capture the actual RGBA scanline submitted to the Stage canvas.
let stageRgb;
const ctx = {
  fillRect() {}, strokeRect() {}, fillText() {}, drawImage() {},
  createImageData(w) { return {data: new Uint8ClampedArray(w * 4)}; },
  putImageData(image) { stageRgb = [...image.data].filter((_, i) => i % 4 !== 3); }
};
const canvas = {getContext: () => ctx};
globalThis.document = {createElement: () => canvas};
for (const length of [1, 159, 160, 201, 300]) {
  for (const reverse of [false, true]) {
    const width = 300;
    const direction = reverse ? 'reverse' : 'forward';
    const physical = {pixelCount: length, direction};
    const stage = createStagePreviewRenderer({canvas, storage: {
      getItem: () => JSON.stringify({segments:[{physical}]})
    }});
    // Symmetric red, asymmetric green and blue catch both axis and direction errors.
    const rgb = Uint8Array.from({length:width * 3}, (_, i) => {
      const x = Math.floor(i / 3);
      return [Math.min(x, width - 1 - x), x % 251, x % 17][i % 3];
    });
    const expected = [];
    for (let i = 0; i < length; i++) {
      const x = (width - 1) / 2 + (reverse ? -1 : 1) * (i - (length - 1) / 2);
      for (let c = 0; c < 3; c++) {
        expected.push(Math.round((rgb[3*Math.floor(x)+c] + rgb[3*Math.ceil(x)+c]) / 2));
      }
    }
    stage.draw(rgb, width, 1);
    assert.deepEqual(stageRgb, expected);
    const serial = buildSerialFrame(rgb, width, 1, {pixelLimit:[length], reversed:[reverse]}, 'serial');
    assert.deepEqual([...serial.subarray(0,length*3)], expected);
    assert.ok(serial.subarray(length*3).every(v => v === 0));
    const routes = [];
    for (let start = 0; start < length; start += 170) {
      routes.push({universe: routes.length, sourcePixelOffset:start, physicalPixelCount:length,
        pixelCount:Math.min(170,length-start), stripIndex:0, direction});
    }
    for (const fastPath of [false, true]) {
      const packets = splitRgbByArtnetPatch({rgb,width,height:1,patch:{routes},fastPath});
      const actual = packets.flatMap((p,i) => [...p.packet.subarray(18,18+routes[i].pixelCount*3)]);
      assert.deepEqual(actual, expected);
    }
  }
}
// Unequal physical strips in the same Stage must share one screen axis,
// even with old saved source rectangles and after resizing the preview.
const lengths = [300, 160, 159];
const segments = lengths.map((pixelCount, i) => ({
  physical: {pixelCount}, source: {x: i * 20, y: i, width: 300}
}));
const stage = createStagePreviewRenderer({canvas, storage: {
  getItem: () => JSON.stringify({segments})
}});
for (const w of [701, 1200]) {
  const bounds = [];
  ctx.drawImage = (_, x, y, width) => bounds.push({x, width});
  stage.resize(w, 240);
  stage.draw(new Uint8Array(300 * 3 * 3), 300, 3);
  assert.equal(bounds.length, 3);
  for (const [i, strip] of bounds.entries()) {
    assert.ok(Math.abs(strip.x + strip.width / 2 - w / 2) < 1e-8);
    assert.ok(Math.abs(strip.width / bounds[0].width - lengths[i] / 300) < 1e-8);
  }
}
console.log('Stage geometry and Stage/Serial/Art-Net sampling are centered.');
