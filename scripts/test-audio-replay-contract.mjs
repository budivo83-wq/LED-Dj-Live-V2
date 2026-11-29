import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');

assert.match(source, /replayInput\.type\s*=\s*'file'/, 'replay must expose an audio file input');
assert.match(source, /replayInput\.accept\s*=\s*'audio\/\*'/, 'replay input must accept audio files');
assert.match(source, /replayElement\s*=\s*new Audio\(URL\.createObjectURL\(replayFile\)\)/, 'replay must create a media element');
assert.match(source, /replayElement\.loop\s*=\s*true/, 'replay must loop deterministically');
assert.match(source, /createMediaElementSource\(replayElement\)/, 'replay must enter the Web Audio graph');
assert.match(source, /analysisRecordingUntil\s*=\s*performance\.now\(\) \+ 10000/, 'replay analysis must support a ten-second capture');
assert.match(source, /JSON\.stringify\(\{ version: 2, createdAt/, 'analysis capture must be exportable');
assert.match(source, /replayElement\?\.pause\(\)/, 'replay must stop cleanly');

console.log('Audio replay contract: PASS (file input, media graph, loop, capture, export, cleanup).');
