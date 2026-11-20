import { createFrameComposer } from '../public/runtime/frame_composer.js';
import { easeInOut } from '../public/core/math.js';

const state = { blendMode: 'screen' };
const transitions = { blend: null };
const fade = { mode: 'multiply' };
let progress = 0;
const composer = createFrameComposer({
  getState: () => state, getTransitions: () => transitions,
  getTransitionProgress: () => progress, easeInOut,
  getLayerState: () => null, getLayerRuntime: () => null,
  getLayerVisibility: () => 1, getBeatPosition: () => 0
});
const pixels = Array.from({length: 2400}, (_, i) => [i % 256, i * 7 % 256, i * 11 % 256]);
for (const active of [false, true]) {
  transitions.blend = active ? fade : null;
  const samples = [];
  let checksum = 0;
  for (let n = 0; n < 1200; n++) {
    progress = (n % 60) / 60;
    const start = performance.now();
    composer.beginFrame();
    for (let i = 0; i < pixels.length; i++) {
      checksum += composer.blend(pixels[i], pixels[pixels.length - 1 - i])[0];
    }
    if (n >= 200) samples.push(performance.now() - start);
  }
  samples.sort((a,b) => a-b);
  console.log(active ? 'fade' : 'steady', {p50_ms:samples[499], p95_ms:samples[949], p99_ms:samples[989], checksum});
}
