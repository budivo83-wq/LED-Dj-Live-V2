import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf('async function switchAudioInput()');
const end = source.indexOf("startButton.addEventListener('pointerdown'", start);
assert.ok(start >= 0 && end > start, 'input switch function boundary must exist');
const block = source.slice(start, end);

assert.match(block, /!audioContext \|\| !inputGainNode/, 'input switch must require an active audio graph');
assert.match(block, /navigator\.mediaDevices\?\.getUserMedia/, 'input switch must request a new input stream');
assert.match(block, /deviceId = \{ exact: selectedDeviceId \}/, 'input switch must honor the selected device');
assert.match(block, /createMediaStreamSource\(nextStream\)/, 'input switch must create a source for the new stream');
assert.match(block, /nextSource\.connect\(inputGainNode\)/, 'new source must feed the existing analysis graph');
assert.match(block, /const previousSource = sourceNode/, 'input switch must retain the previous source for cleanup');
assert.match(block, /const previousStream = stream/, 'input switch must retain the previous stream for cleanup');
assert.match(block, /previousSource\?\.disconnect\(\)/, 'previous source must be disconnected');
assert.match(block, /previousStream\?\.getTracks\(\)\.forEach\(\(track\) => track\.stop\(\)\)/, 'previous stream tracks must be stopped');
assert.match(block, /sourceNode = nextSource/, 'new source must become active');
assert.match(block, /stream = nextStream/, 'new stream must become active');
assert.match(block, /MICROPHONE · INPUT SWITCHED/, 'input switch must expose a visible status');

const replay = source.slice(source.indexOf("replayElement = new Audio"), source.indexOf("replayElement = new Audio") + 500);
assert.match(replay, /URL\.createObjectURL\(replayFile\)/, 'replay must use the selected audio file');
assert.match(replay, /replayElement\.loop = true/, 'replay must loop continuously');
assert.match(replay, /await replayElement\.play\(\)/, 'replay must start before analysis begins');

console.log('Audio input switch contract: PASS (device replacement, cleanup, replay source).');
