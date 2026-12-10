import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const analysis = readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');

assert.match(app, /const hasBroadcastChannel = typeof BroadcastChannel === "function";/,
  'app must detect BroadcastChannel before starting a polling fallback');
assert.match(app, /new BroadcastChannel\("leddj-audio-analysis-v1"\)/,
  'app must subscribe to the shared realtime audio channel');
assert.match(app, /window\.addEventListener\('storage', \(event\) =>/,
  'app must accept storage events as a compatibility path');
assert.match(app, /if \(!hasBroadcastChannel && !audioBpmPollTimer\)/,
  'localStorage polling must only run when BroadcastChannel is unavailable');
assert.match(app, /const stored = localStorage\.getItem\("leddj\.audioAnalysis\.bridge\.v1"\);/,
  'app must restore the last audio snapshot once at startup');
assert.match(analysis, /new BroadcastChannel\('leddj-audio-analysis-v1'\)/,
  'analysis page must publish on the shared realtime audio channel');
assert.match(analysis, /localStorage\.setItem\('leddj\.audioAnalysis\.bridge\.v1'/,
  'analysis page must retain a recovery snapshot');
assert.match(analysis, /now - lastAudioBridgeSnapshotAt >= 560/,
  'audio snapshot writes must stay throttled independently of realtime cadence');

console.log('Audio transport contract: PASS (BroadcastChannel primary, storage event/snapshot fallback, conditional polling).');
