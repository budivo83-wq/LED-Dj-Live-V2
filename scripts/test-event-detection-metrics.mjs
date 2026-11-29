import assert from 'node:assert/strict';
import { adaptiveEventThreshold, cooldownReady, gateEvent, updateConfidenceTrend } from './event-detection-metrics.mjs';

const quietThreshold = adaptiveEventThreshold(0.25, 0.02, 0.72);
const noisyThreshold = adaptiveEventThreshold(0.25, 0.45, 0.72);
assert.ok(noisyThreshold > quietThreshold, 'noise floor must raise the event threshold');
assert.ok(adaptiveEventThreshold(0.25, 0.1, 1) < adaptiveEventThreshold(0.25, 0.1, 0), 'higher sensitivity must lower the threshold');
assert.ok(quietThreshold >= 0 && noisyThreshold <= 1, 'adaptive threshold must remain normalized');

assert.equal(gateEvent(0.2, 0.3, true), 0, 'weak event must be suppressed below threshold');
assert.equal(gateEvent(0.9, 0.3, false), 0, 'inaudible signal must suppress event');
assert.ok(gateEvent(0.9, 0.3, true) > 0.8, 'strong audible event must pass the gate');

const confidenceAttack = updateConfidenceTrend(0.1, 0.9, 0.4, 0.1);
const confidenceRelease = updateConfidenceTrend(0.9, 0.1, 0.4, 0.1);
assert.ok(confidenceAttack > 0.1 && confidenceAttack < 0.9, 'confidence attack must be smoothed');
assert.ok(confidenceRelease > 0.1 && confidenceRelease < 0.9, 'confidence release must be smoothed');
assert.ok(confidenceAttack - 0.1 > 0.9 - confidenceRelease, 'attack must be faster than release');

assert.equal(cooldownReady(1000, 900), true, 'expired cooldown must allow detection');
assert.equal(cooldownReady(800, 900), false, 'active cooldown must suppress detection');

console.log('Event detection metrics: PASS (adaptive threshold, noise gate, confidence smoothing, cooldown).');
