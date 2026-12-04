import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
assert.match(source, /audioWindowMode/, 'audio window mode must be recognized');
assert.match(source, /data-close-audio/, 'audio window must expose a hide action');

const hideStart = source.indexOf("mainNavigation.querySelector('[data-close-audio]')");
const hideEnd = source.indexOf("window.addEventListener('message'", hideStart);
assert.ok(hideStart >= 0 && hideEnd > hideStart, 'hide handler boundary must exist');
const hide = source.slice(hideStart, hideEnd);
assert.match(hide, /document\.body\.classList\.add\('audio-ui-hidden'\)/, 'hide must only apply the UI hidden state');
assert.doesNotMatch(hide, /stopAudioAnalysis\(\)/, 'hide must not stop the audio session');
assert.doesNotMatch(hide, /analysisScheduler\.stop/, 'hide must not stop the analysis scheduler');
assert.match(hide, /window\.opener\?\.focus/, 'hide must return focus to the owner window');

const showStart = source.indexOf("window.addEventListener('message'");
const showEnd = source.indexOf('const bpmNode', showStart);
const show = source.slice(showStart, showEnd);
assert.match(show, /event\.data\?\.type !== 'audio-analysis-show'/, 'show handler must use a dedicated message type');
assert.match(show, /document\.body\.classList\.remove\('audio-ui-hidden'\)/, 'show must restore the UI');
assert.match(show, /window\.focus/, 'show must restore window focus');

console.log('Audio visibility contract: PASS (hide UI only, preserve session/scheduler, restore on show message).');
