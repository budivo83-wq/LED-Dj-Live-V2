import assert from 'node:assert/strict';
import { createPhasePreservingTime } from '../public/runtime/phase_preserving_time.js';

const resolve = createPhasePreservingTime();
const owner = {};
const initial = resolve(owner, 10, [0.2, 0.25, 0.4, 0.5], 'shader');
const beforeChange = resolve(owner, 10.1, [0.2, 0.25, 0.4, 0.5], 'shader');
const afterChange = resolve(owner, 10.1, [0.2, 0.85, 0.4, 0.5], 'shader');
assert.equal(initial, 10);
const oldSpeed = 0.2 + 0.25 * 2.8;
const newSpeed = 0.2 + 0.85 * 2.8;
assert.ok(Math.abs(afterChange * newSpeed - beforeChange * oldSpeed) < 1e-10, 'speed change preserves visible phase');
const next = resolve(owner, 10.2, [0.2, 0.85, 0.4, 0.5], 'shader');
assert.ok(next > afterChange, 'new speed advances after the adjustment');
const otherAnimation = resolve(owner, 10.2, [0.2, 0.85, 0.4, 0.5], 'other');
assert.equal(otherAnimation, 10.2, 'animation changes reset phase intentionally');
const seek = resolve(owner, 100, [0.2, 0.85, 0.4, 0.5], 'other');
assert.equal(seek, 100, 'large seeks reset the time base');
console.log('Phase-preserving time: PASS (speed continuity, advancement, animation reset, seek reset).');
