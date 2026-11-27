import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createAudioBridgeCommands } from '../public/runtime/audio_bridge_commands.js';

let now = 100, sequence = 0;
const sent = [], states = [];
const commands = createAudioBridgeCommands({ send: value => sent.push(value), notify: state => states.push(state), now: () => now, makeId: () => String(++sequence) });
assert.equal(commands.request('enable'), true);
assert.equal(commands.request('disable'), false, 'Prevent duplicate pending commands');
commands.receive({ type: 'audio-analysis-command-result', requestId: 'other', ok: true });
assert.equal(states.at(-1).pending, true);
commands.receive({ type: 'audio-analysis-command-result', requestId: sent.at(-1).requestId, ok: true });
assert.equal(states.at(-1).pending, false);
assert.match(states.at(-1).message, /zapnuto/);
commands.request('disable');
now += 2500;
commands.tick();
assert.equal(states.at(-1).pending, false);
assert.match(states.at(-1).message, /neodpověděla/);
commands.receive({ type: 'audio-analysis-command-result', requestId: sent.at(-1).requestId, ok: true });
assert.match(states.at(-1).message, /neodpověděla/, 'Ignore late acknowledgement');
commands.request('set-mapping-preset', 'ambient');
assert.equal(sent.at(-1).preset, 'ambient');
commands.receive({ type: 'audio-analysis-command-result', requestId: sent.at(-1).requestId, ok: false });
assert.match(states.at(-1).message, /odmítla/);
const unavailable = createAudioBridgeCommands({ send() { throw new Error(); }, notify: state => states.push(state), makeId: () => 'unavailable' });
assert.equal(unavailable.request('enable'), false);
assert.equal(states.at(-1).pending, false);

// Verify the analyzer's actual receiver acknowledges only applied commands.
const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf("audioBridgeChannel?.addEventListener('message', (event) => {");
const end = source.indexOf('const beatPanel =', start);
assert.ok(start >= 0 && end > start);
let receive, applied = 0;
const replies = [], publishes = [];
const context = vm.createContext({
  audioBridgeChannel: { addEventListener: (_, handler) => { receive = handler; }, postMessage: message => replies.push(message) },
  audioBridgeEnabled: false, audioBridgeToggle: {},
  mappingPresetNode: { dispatchEvent() { applied++; } }, mappingPresets: { ambient: {} },
  Event: class {}, performance: { now: () => now }, window: {},
  publishAudioBridge: (...args) => publishes.push(args),
});
vm.runInContext(source.slice(start, end), context);
const request = (command, preset) => receive({ data: { type: 'audio-analysis-command', requestId: 'test', command, preset } });
request('enable');
assert.equal(context.audioBridgeEnabled, true);
assert.equal(publishes.at(-1)[2], true, 'Publish changed state immediately');
assert.equal(replies.at(-1).ok, true);
request('disable');
assert.equal(context.audioBridgeEnabled, false);
assert.equal(context.audioBridgeToggle.checked, false);
request('set-mapping-preset', 'ambient');
assert.equal(applied, 1);
assert.equal(replies.at(-1).ok, true);
request('set-mapping-preset', 'toString');
assert.equal(applied, 1);
assert.equal(replies.at(-1).ok, false);
console.log('Audio bridge commands: PASS (acknowledgement, timeout, rejection, unavailable channel, analyzer receiver).');
