import assert from 'node:assert/strict';
import { getAudioPerformanceFrame } from '../public/runtime/audio_frame.js';
import { saveAudioRouterConfig } from '../public/runtime/audio_router.js';
import { setAudioReactiveSnapshot } from '../public/runtime/audio_reactive_state.js';

const at = Date.now();
saveAudioRouterConfig({ active: true, routes: [{ source: 'bass', target: 'shaderParam0', mode: 'add', amount: 0.4, curve: 'linear' }] });
setAudioReactiveSnapshot({ enabled: true, at, values: { bass: 0.8 } });

const bases = { l1Level: 1, l2Level: 1, crossfader: 0.5 };
const first = getAudioPerformanceFrame(undefined, bases);
const second = getAudioPerformanceFrame(undefined, { ...bases });
assert.strictEqual(second, first, 'same audio snapshot and bases should reuse the frame');

const changedBases = getAudioPerformanceFrame(undefined, { ...bases, crossfader: 0.6 });
assert.notStrictEqual(changedBases, first, 'changed render bases must invalidate the frame');

saveAudioRouterConfig({ active: true, routes: [{ source: 'bass', target: 'shaderParam1', mode: 'add', amount: 0.4, curve: 'linear' }] });
const changedRouter = getAudioPerformanceFrame(undefined, { ...bases, crossfader: 0.5 });
assert.notStrictEqual(changedRouter, first, 'router revision must invalidate the frame');
assert.equal(changedRouter.targetBus.shaderParam1 > 0, true);

console.log('Audio frame cache: PASS (reuse and invalidation by bases/router revision).');
