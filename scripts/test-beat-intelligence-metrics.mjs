import assert from 'node:assert/strict';
import { normalizeBeatInterval, robustBeatEstimate } from './beat-intelligence-metrics.mjs';

assert.equal(normalizeBeatInterval(250), 500, 'half-time intervals must normalize upward');
assert.equal(normalizeBeatInterval(1000), 500, 'double-time intervals must normalize downward');
assert.equal(normalizeBeatInterval(500), 500, 'normal beat interval must remain unchanged');
assert.equal(normalizeBeatInterval(0), 0, 'empty interval must be rejected');

const stable = robustBeatEstimate([500, 502, 498, 501, 499]);
assert.equal(stable.periodMs, 500, 'median period must reject small jitter');
assert.equal(Math.round(stable.bpm), 120, 'median period must produce 120 BPM');
assert.ok(stable.confidence > 0.98, 'stable intervals must produce high confidence');

const bounded = robustBeatEstimate([500, 500, 750], 500);
assert.equal(bounded.periodMs, 500, 'single outlier must not move the established beat clock');
assert.ok(bounded.candidates.includes(80), 'normalized candidates must remain inspectable');

console.log('Beat intelligence metrics: PASS (median, half/double normalization, jitter rejection, hysteresis bound).');
