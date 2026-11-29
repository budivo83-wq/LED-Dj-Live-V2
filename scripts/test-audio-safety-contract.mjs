import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf("startButton.addEventListener('click'");
const end = source.indexOf("window.addEventListener('resize'", start);
assert.ok(start >= 0 && end > start, 'audio start block boundary must exist');
const block = source.slice(start, end);

assert.match(block, /echoCancellation: false/, 'microphone input must not add browser echo cancellation');
assert.match(block, /noiseSuppression: false/, 'microphone input must keep the analyzer signal predictable');
assert.match(block, /autoGainControl: false/, 'microphone input must not add hidden automatic gain');
assert.match(block, /inputFilterNode\.type = 'highpass'/, 'input must use a high-pass filter');
assert.match(block, /inputFilterNode\.frequency\.value = 22/, 'high-pass cutoff must remove DC/subsonic rumble');
assert.match(block, /inputFilterNode\.Q\.value = 0\.7/, 'high-pass filter Q must remain bounded');
assert.match(block, /silentOutputNode = audioContext\.createGain\(\)/, 'analysis output must use a dedicated silent output node');
assert.match(block, /silentOutputNode\.gain\.value = 0/, 'analysis output must be muted by default');
assert.match(block, /analyser\.connect\(silentOutputNode\)\.connect\(audioContext\.destination\)/, 'analysis graph must terminate through the muted node');
assert.match(block, /inputGainNode\.gain\.value = dbToGain/, 'input gain must be explicit and user-controlled');

assert.match(source, /const audioBridgeMaxOutput = 0\.85|let audioBridgeMaxOutput = 0\.85/, 'bridge must have a conservative default output limit');
assert.match(source, /Math\.min\(audioBridgeMaxOutput,/, 'mapped output must respect the safety limit');

console.log('Audio safety contract: PASS (input constraints, high-pass filter, muted monitor, bridge limiter).');
