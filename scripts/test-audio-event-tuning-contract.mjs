import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
assert.match(source, /detectorMode = 'stable'/, 'stable detector must be the default');
assert.match(source, /value="stable"/, 'stable detector profile must remain available');
assert.match(source, /value="stable" selected/, 'stable detector profile must be selected by default');
assert.match(source, /value="precise"/, 'precise detector profile must remain available');
assert.match(source, /const detectorConfigs = \{[\s\S]*stable: \{ floor: 1\.7, gain: 17 \}[\s\S]*balanced: \{ floor: 1\.45, gain: 21 \}[\s\S]*precise: \{ floor: 1\.18, gain: 26 \}[\s\S]*\};/, 'profiles must change transient floor and gain');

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
assert.match(paint, /kickCooldownUntil = now \+ 120/, 'kick cooldown must be advanced after detection');
assert.match(paint, /snareCooldownUntil = now \+ 140/, 'snare cooldown must be advanced after detection');
assert.match(source, /eventRefractoryMs = \{ kick: 120, snare: 140, clap: 90, tom: 110, hihat: 55/, 'event refractory intervals must be explicit');
assert.match(source, /function resolveEventPulse\(/, 'event output must use a candidate and pulse state machine');
const pulseStart = source.indexOf('function resolveEventPulse(');
const pulseEnd = source.indexOf('function ensureBandRanges(', pulseStart);
const pulseContext = vm.createContext({
  clamp01: (value) => Math.max(0, Math.min(1, Number(value) || 0)),
  eventMachines: { kick: { previous: 0, candidate: null, refractoryUntil: 0 } },
  eventRefractoryMs: { kick: 120 }
});
vm.runInContext(source.slice(pulseStart, pulseEnd), pulseContext);
assert.equal(pulseContext.resolveEventPulse('kick', 0.2, 0, 0.34), 0, 'sub-threshold values must not create candidates');
assert.equal(pulseContext.resolveEventPulse('kick', 0.6, 33, 0.34), 0, 'candidate must wait for a local maximum');
assert.equal(pulseContext.resolveEventPulse('kick', 0.9, 66, 0.34), 0, 'candidate must track the local maximum');
assert.equal(pulseContext.resolveEventPulse('kick', 0.1, 99, 0.34), 0.9, 'falling edge must emit the confirmed pulse at full amplitude');
assert.equal(pulseContext.resolveEventPulse('kick', 0.8, 120, 0.34), 0, 'refractory interval must suppress the next candidate');
assert.match(paint, /renderEventConfidence\(eventConfidence\)/, 'event confidence must remain visible');
assert.match(paint, /Math\.min\(0\.35, clamp01\(\(lowFluxFloor \+ midFluxFloor \+ highFluxFloor\) \* 2\.5\)\)/, 'adaptive event noise floor must stay conservative');
assert.match(paint, /const kickEvidence = clamp01\(relativeSub/, 'kick must use low-band evidence');
assert.match(paint, /const snareEvidence = clamp01\(relativeHighMid/, 'snare must use high-mid/noise evidence');
assert.match(paint, /const tomEvidence = clamp01\(relativeLowMid/, 'tom must use low-mid evidence');
assert.match(paint, /const hihatEvidence = clamp01\(clamp01\(relativeHigh/, 'hi-hat must use high-band evidence');
assert.match(paint, /rawKick[^\n]*kickEvidence/, 'kick output must be gated by kick evidence');
assert.match(paint, /rawSnare[^\n]*snareEvidence/, 'snare output must be gated by snare evidence');

assert.match(source, /compareDetectorProfiles\(analysisRecording\)/, 'detector comparison must use recorded analysis');
assert.match(source, /recommendDetectorProfile\(analysisRecording\)/, 'detector recommendation must use recorded analysis');

console.log('Audio event tuning contract: PASS (profiles, thresholds, shaping, cooldowns, confidence, comparison).');
