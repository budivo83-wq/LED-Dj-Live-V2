import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf("audioBridgeChannel?.addEventListener('message'");
const end = source.indexOf("const beatPanel", start);
assert.ok(start >= 0 && end > start, 'bridge command handler boundary must exist');
const handler = source.slice(start, end);

assert.match(handler, /event\.data\?\.type === 'audio-analysis-command'/, 'bridge must accept only audio-analysis commands');
assert.match(handler, /requestId/, 'bridge commands must support request correlation');
assert.match(handler, /audio-analysis-command-result/, 'bridge must acknowledge handled commands');
assert.match(handler, /set-mapping-preset/, 'bridge must support mapping preset changes');
assert.match(handler, /Object\.hasOwn\(mappingPresets, event\.data\?\.preset\)/, 'bridge must reject unknown mapping presets');
assert.match(handler, /mappingPresetNode\.dispatchEvent\(new Event\('change'\)\)/, 'accepted preset changes must use the normal UI path');
assert.match(handler, /\['enable', 'disable', 'toggle'\]\.includes\(command\)/, 'bridge must whitelist enable commands');
assert.match(handler, /audioBridgeEnabled = command === 'toggle' \? !audioBridgeEnabled : command === 'enable'/, 'bridge must apply enable/disable/toggle semantics');
assert.match(handler, /audioBridgeToggle\.checked = audioBridgeEnabled/, 'bridge must synchronize the visible toggle');
assert.match(handler, /publishAudioBridge\(performance\.now\(\), window\.leddjMappedAudioState \|\| \{\}, true\)/, 'bridge commands must publish an immediate state update');

assert.match(source, /new BroadcastChannel\('leddj-audio-analysis-v1'\)/, 'audio bridge channel name must remain stable');
assert.match(source, /type: 'audio-analysis-bridge'/, 'bridge payload type must remain stable');

console.log('Audio bridge command contract: PASS (whitelist, presets, acknowledgements, immediate publish).');
