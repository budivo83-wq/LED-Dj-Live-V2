import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
assert.match(source, /detectorMode = 'balanced'/, 'balanced detector must remain the default');
assert.match(source, /value="stable"/, 'stable detector profile must remain available');
assert.match(source, /value="balanced" selected/, 'balanced detector profile must remain selectable');
assert.match(source, /value="precise"/, 'precise detector profile must remain available');
assert.match(source, /const detectorConfig = \{.*stable: \{ floor: 1\.55, gain: 18 \}.*balanced: \{ floor: 1\.35, gain: 22 \}.*precise: \{ floor: 1\.15, gain: 27 \}.*\}\[detectorMode\]/, 'profiles must change transient floor and gain');

const thresholdStart = source.indexOf('function applyEventThreshold(');
const thresholdEnd = source.indexOf('function bandEnergy(', thresholdStart);
assert.ok(thresholdStart >= 0 && thresholdEnd > thresholdStart, 'threshold helper boundary must exist');
const context = vm.createContext({ clamp01: (value) => Math.max(0, Math.min(1, Number(value) || 0)) });
vm.runInContext(source.slice(thresholdStart, thresholdEnd), context);
assert.equal(context.applyEventThreshold(0.1, 0.2), 0, 'values below threshold must be suppressed');
assert.ok(context.applyEventThreshold(0.8, 0.2) > 0.8, 'strong events must pass threshold shaping');
assert.ok(context.applyEventThreshold(0.2, 0.2) >= 0, 'threshold boundary must be safe');

const paintStart = source.indexOf('function paint(now)');
const paintEnd = source.indexOf("startButton.addEventListener('pointerdown'", paintStart);
const paint = source.slice(paintStart, paintEnd);
for (const name of ['kick', 'snare', 'clap', 'tom', 'hihat']) {
  assert.match(paint, new RegExp(`const ${name} = applyEventThreshold`), `${name} must use its configurable threshold`);
}
assert.match(paint, /now >= kickCooldownUntil/, 'kick must have a cooldown guard');
assert.match(paint, /now >= snareCooldownUntil/, 'snare must have a cooldown guard');
assert.match(paint, /kickCooldownUntil = now \+ 95/, 'kick cooldown must be advanced after detection');
assert.match(paint, /snareCooldownUntil = now \+ 80/, 'snare cooldown must be advanced after detection');
assert.match(paint, /renderEventConfidence\(eventConfidence\)/, 'event confidence must remain visible');
assert.match(paint, /Math\.min\(0\.35, clamp01\(\(lowFluxFloor \+ midFluxFloor \+ highFluxFloor\) \* 2\.5\)\)/, 'adaptive event noise floor must stay conservative');
assert.match(paint, /const kickEvidence = clamp01\(relativeSub/, 'kick must use low-band evidence');
assert.match(paint, /const snareEvidence = clamp01\(relativeHighMid/, 'snare must use high-mid/noise evidence');
assert.match(paint, /const tomEvidence = clamp01\(relativeLowMid/, 'tom must use low-mid evidence');
assert.match(paint, /const hihatEvidence = clamp01\(clamp01\(high/, 'hi-hat must use high-band evidence');
assert.match(paint, /rawKick[^\n]*kickEvidence/, 'kick output must be gated by kick evidence');
assert.match(paint, /rawSnare[^\n]*snareEvidence/, 'snare output must be gated by snare evidence');

assert.match(source, /compareDetectorProfiles\(analysisRecording\)/, 'detector comparison must use recorded analysis');
assert.match(source, /recommendDetectorProfile\(analysisRecording\)/, 'detector recommendation must use recorded analysis');

console.log('Audio event tuning contract: PASS (profiles, thresholds, shaping, cooldowns, confidence, comparison).');
