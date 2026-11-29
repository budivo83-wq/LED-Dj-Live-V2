import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
assert.match(source, /for \(let i = 0; i < 64; i \+= 1\)/, 'event timeline must have a bounded 64-marker view');
assert.match(source, /eventHistory\.length > 64/, 'event history must stay bounded');
assert.match(source, /const strongest = entries\.reduce/, 'timeline must choose the strongest event');
for (const color of ['#ffad65', '#9d7cff', '#f3d36b', '#e77cff', '#36d9e8', '#ff5a78']) {
  assert.match(source, new RegExp(color.replace('#', '\\#')), `timeline color ${color} must remain available`);
}
assert.match(source, /Math\.max\(\.25, Math\.min\(1, \.28 \+ item\[1\] \* \.72\)\)/, 'timeline opacity must be bounded');
assert.match(source, /function renderImportedAnalysis\(samples\)/, 'imported recordings must render into the timeline');
assert.match(source, /const recent = samples\.slice\(-64\)/, 'imported timeline must use the same bounded history');

const structureStart = source.indexOf('function updateStructure(');
const structureEnd = source.indexOf('function updateEventTimeline(', structureStart);
assert.ok(structureStart >= 0 && structureEnd > structureStart, 'structure function boundary must exist');
const structure = source.slice(structureStart, structureEnd);
assert.match(structure, /energyHistory\.length > 120/, 'structure history must be bounded');
assert.match(source, /function classifySection\(\{ recentEnergy, previousEnergy, motion, novelty, kick \}\)/, 'structure must use the shared section classifier');
assert.match(source, /if \(recent < 0\.14\) return 'BREAK'/, 'structure must detect breaks');
assert.match(source, /if \(rise > 0\.12 && \(motion > 0\.24 \|\| novelty > 0\.24\)\) return 'BUILD'/, 'structure must detect builds');
assert.match(source, /if \(rise > 0\.18 && kick > 0\.48 && novelty > 0\.2\) return 'DROP'/, 'structure must detect drops');
assert.match(structure, /sectionCandidateCount >= 6/, 'structure transitions must require confirmation');
assert.match(structure, /structureSummary\.textContent/, 'structure confidence must be visible');
assert.match(structure, /structureTimeline\.children/, 'structure timeline must be updated');

console.log('Audio timeline contract: PASS (bounded event history, strongest-event colors, import render, confirmed structure).');
