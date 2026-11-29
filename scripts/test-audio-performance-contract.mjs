import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const paintStart = source.indexOf('function paint(now)');
const paintEnd = source.indexOf("startButton.addEventListener('pointerdown'", paintStart);
assert.ok(paintStart >= 0 && paintEnd > paintStart, 'paint boundary must exist');
const paint = source.slice(paintStart, paintEnd);

assert.match(paint, /now - lastPaintAt < 33/, 'analysis must be throttled near 30 FPS');
assert.match(paint, /lastPaintAt = now/, 'paint throttle timestamp must be updated');
assert.match(paint, /const analysisStartedAt = performance\.now\(\)/, 'analysis work must have a start timestamp');
assert.match(paint, /performance\.now\(\) - analysisStartedAt/, 'analysis work cost must be measured');
assert.match(paint, /updateDiagnostics\(now, rmsDb, analysisConfidence/, 'measured cost must reach diagnostics');
assert.match(paint, /requestAnimationFrame\(paint\)/, 'throttling must preserve the RAF loop');
assert.match(source, /const spectrumBars = \[\.\.\.spectrum\.children\]/, 'spectrum bars must be cached outside the paint loop');
assert.match(source, /const signalUi = Object\.fromEntries/, 'signal UI nodes must be cached outside the paint loop');
assert.match(source, /if \(ui\.lastWidth !== width\)/, 'signal bar writes must be change-gated');
assert.match(source, /const paintControls = \{/, 'paint controls must be cached outside the paint loop');
assert.match(paint, /paintControls\.gate/, 'paint must use cached gate control');
assert.match(paint, /paintControls\.sensitivity/, 'paint must use cached sensitivity control');
assert.match(source, /const detectorConfigs = \{/, 'detector configurations must be allocated once');
assert.match(source, /const mappingSignals = Object\.keys\(audioProfile\.mappings\)/, 'mapping signal list must be cached');
assert.doesNotMatch(paint, /const effectiveThresholds = \{/, 'paint must not allocate threshold object per frame');
assert.match(source, /const bandNames = \['sub', 'low', 'lowMid', 'mid', 'highMid', 'high'\]/, 'band names must be cached');
assert.doesNotMatch(source.slice(source.indexOf('function updateBandUi('), source.indexOf('function updateDiagnostics(')), /Object\.entries\(values\)|Object\.values\(activeValues\)/, 'band UI must avoid per-frame object enumeration');
assert.match(paint, /recentOnsetStart = Math\.max\(0, onsetHistory\.length - 3\)/, 'onset peak window must avoid per-frame slice allocation');
assert.doesNotMatch(paint, /onsetHistory\.slice\(-3\)/, 'paint must not slice onset history per frame');
const bandUiStart = source.indexOf('function updateBandUi(');
const bandUiEnd = source.indexOf('function updateDiagnostics(', bandUiStart);
assert.doesNotMatch(source.slice(bandUiStart, bandUiEnd), /\.forEach\(/, 'band UI must use allocation-free loops');
assert.doesNotMatch(paint, /spectrumBars\.forEach\(/, 'spectrum paint must use an allocation-free loop');
assert.match(source, /const structureBars = \[\.\.\.structureTimeline\.children\]/, 'structure timeline nodes must be cached');
assert.match(source, /const eventMarkers = \[\.\.\.eventTimeline\.children\]/, 'event timeline nodes must be cached');
assert.doesNotMatch(source.slice(source.indexOf('function updateEventTimeline('), source.indexOf('function renderImportedAnalysis(')), /\[\.\.\.eventTimeline\.children\]/, 'event timeline must avoid per-update child array allocation');

const diagnosticsStart = source.indexOf('function updateDiagnostics(');
const diagnosticsEnd = source.indexOf('function updateStableEventValue', diagnosticsStart);
assert.ok(diagnosticsStart >= 0 && diagnosticsEnd > diagnosticsStart, 'diagnostics boundary must exist');
const diagnostics = source.slice(diagnosticsStart, diagnosticsEnd);
assert.match(diagnostics, /diagnosticFrameCount \+= 1/, 'diagnostics must count analysis frames');
assert.match(diagnostics, /now - diagnosticLastAt < 500/, 'diagnostics UI must update at a bounded rate');
assert.match(diagnostics, /diagnosticValues\.fps\.textContent/, 'diagnostics must publish FPS');
assert.match(diagnostics, /diagnosticValues\.latency\.textContent/, 'diagnostics must publish latency');
assert.match(diagnostics, /diagnosticValues\.cost\.textContent/, 'diagnostics must publish analysis cost');
assert.match(diagnostics, /Analysis heavy/, 'diagnostics must advise when analysis is too expensive');

console.log('Audio performance contract: PASS (30 FPS throttle, cost measurement, bounded diagnostics).');
