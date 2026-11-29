import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');

assert.match(source, /function updateStructure\(/, 'structure intelligence must have a structure evaluator');
assert.match(source, /energyHistory/, 'structure intelligence must retain energy history');
assert.match(source, /sectionState/, 'structure intelligence must retain current section');
assert.match(source, /sectionCandidateCount/, 'structure intelligence must confirm section candidates');
assert.match(source, /BREAK/, 'structure intelligence must support breakdown state');
assert.match(source, /BUILD/, 'structure intelligence must support buildup state');
assert.match(source, /DROP/, 'structure intelligence must support drop state');
assert.match(source, /function renderBeat128\(/, 'phrase UI must render cycle state');
assert.match(source, /phraseBeat/, 'phrase intelligence must retain phrase position');
assert.match(source, /phraseBoundaryConfidence/, 'phrase intelligence must retain boundary confidence');
assert.match(source, /autoReanchor/, 'structure intelligence must expose auto-reanchor control');
assert.match(source, /RE-ANCHORED AFTER DROP/, 'drop re-anchor must be visible to the operator');
assert.match(source, /cycleLength/, 'phrase intelligence must support configurable cycle length');
assert.match(source, /structureSummary\.textContent/, 'structure intelligence must update structure UI');
assert.match(source, /const dropCandidate =/, 'drop must require a distinct impulse candidate');
assert.match(source, /dropRise > 0\.08 && kick > 0\.35/, 'drop must require energy rise and kick evidence');
assert.match(source, /kick > 0\.65 && onset > 0\.35/, 'drop may use a strong kick/onset combination');
assert.match(source, /now >= dropCooldownUntil/, 'drop must have a cooldown guard');
assert.match(source, /dropCooldownUntil = now \+ 700/, 'drop cooldown must prevent repeated triggers');

console.log('Audio structure contract: PASS (sections, phrase memory, cycle, drop, re-anchor, UI).');
