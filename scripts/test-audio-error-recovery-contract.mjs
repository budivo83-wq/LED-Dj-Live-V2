import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const refreshStart = source.indexOf('async function refreshAudioInputs()');
const refreshEnd = source.indexOf("inputSelect.addEventListener('change'", refreshStart);
assert.ok(refreshStart >= 0 && refreshEnd > refreshStart, 'device refresh boundary must exist');
const refresh = source.slice(refreshStart, refreshEnd);
assert.match(refresh, /navigator\.mediaDevices\?\.enumerateDevices/, 'device refresh must tolerate unavailable media devices');
assert.match(refresh, /devices\.filter\(\(device\) => device\.kind === 'audioinput'\)/, 'device refresh must keep audio inputs only');
assert.match(refresh, /try \{/, 'device refresh must isolate enumeration errors');
assert.match(refresh, /console\.warn\('\[audio-analysis\] cannot enumerate audio inputs'/, 'enumeration failures must be diagnosable');

const changeStart = source.indexOf("inputSelect.addEventListener('change'");
const changeEnd = source.indexOf('navigator.mediaDevices?.addEventListener', changeStart);
const change = source.slice(changeStart, changeEnd);
assert.match(change, /selectedDeviceId = inputSelect\.value/, 'device changes must update the selected id');
assert.match(change, /localStorage\.setItem\(AUDIO_SESSION_KEY/, 'device choice must persist for the next session');
assert.match(change, /switchAudioInput\(\)\.catch/, 'switch failures must be caught');
assert.match(change, /INPUT SWITCH ERROR/, 'switch failures must be visible');

const start = source.indexOf("startButton.addEventListener('click'");
const end = source.indexOf("window.addEventListener('resize'", start);
const handler = source.slice(start, end);
assert.match(handler, /if \(!AudioContextCtor\) throw new Error/, 'unsupported Web Audio must become a recoverable error');
assert.match(handler, /OverconstrainedError.*NotFoundError/, 'invalid selected devices must use fallback input');
assert.match(handler, /selectedDeviceId = ''/, 'fallback must clear the invalid device selection');
assert.match(handler, /MICROPHONE ERROR/, 'start failures must update the visible status');
assert.match(handler, /ERROR · CHECK PERMISSION/, 'start failures must explain the likely permission issue');
assert.match(handler, /startButton\.disabled = false/, 'start must be retryable after a failure');
assert.match(handler, /Retry microphone/, 'start must expose a retry action');
assert.match(handler, /console\.warn\('\[audio-analysis\] microphone start failed'/, 'start failures must be logged for diagnosis');

console.log('Audio error recovery contract: PASS (enumeration, device fallback, visible errors, retry).');
