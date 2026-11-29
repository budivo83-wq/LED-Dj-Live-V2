import assert from 'node:assert/strict';
import { classifySection, structureConfidence, updateSectionCandidate } from './structure-intelligence-metrics.mjs';

assert.equal(classifySection({ recentEnergy: 0.08, previousEnergy: 0.3, motion: 0.1, novelty: 0.1, kick: 0.1 }), 'BREAK');
assert.equal(classifySection({ recentEnergy: 0.5, previousEnergy: 0.25, motion: 0.4, novelty: 0.3, kick: 0.2 }), 'BUILD');
assert.equal(classifySection({ recentEnergy: 0.65, previousEnergy: 0.4, motion: 0.4, novelty: 0.3, kick: 0.8 }), 'DROP');
assert.equal(classifySection({ recentEnergy: 0.5, previousEnergy: 0.48, motion: 0.15, novelty: 0.1, kick: 0.2 }), 'GROOVE');

const candidate = updateSectionCandidate('GROOVE', 'BUILD', 5, 6);
assert.equal(candidate.section, 'BUILD', 'candidate must confirm at the required count');
assert.equal(candidate.count, 6);
assert.equal(candidate.confidence, 1);
const reset = updateSectionCandidate('GROOVE', 'DROP', 2, 6, 'BUILD');
assert.equal(reset.count, 1, 'different candidate must restart confirmation');
assert.equal(reset.section, 'GROOVE', 'unconfirmed candidate must not change current section');

assert.ok(structureConfidence(0.8, 0.8, 0.7, 0.9) > structureConfidence(0.1, 0.1, 0.1, 0.1), 'strong structure evidence must raise confidence');
assert.ok(structureConfidence(2, 2, 2, 2) <= 1, 'structure confidence must stay normalized');

console.log('Structure intelligence metrics: PASS (classification, confirmation hysteresis, confidence).');
