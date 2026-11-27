import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { getAudioBridgeStatus, isAudioBridgeFresh } from '../public/runtime/audio_bridge_status.js';
import { createAudioBridgeCommands } from '../public/runtime/audio_bridge_commands.js';

let now = 10000;
const payload = { type: 'audio-analysis-bridge', enabled: true, at: now, values: { 'Generator energy': 0.8 }, mappingPreset: 'ambient' };
assert.equal(isAudioBridgeFresh(payload, now + 750), true);
assert.equal(isAudioBridgeFresh(payload, now + 751), false);
for (const at of [undefined, 0, NaN, Infinity, 'invalid', now + 1]) {
  assert.equal(isAudioBridgeFresh({ ...payload, at }, now), false);
}
assert.equal(getAudioBridgeStatus(null, now), 'OFFLINE');
assert.equal(getAudioBridgeStatus({ ...payload, enabled: false }, now), 'OFF');

// Run the actual UI receiver and watchdog with a controllable clock.
const source = fs.readFileSync(new URL('../public/generator_redesign.js', import.meta.url), 'utf8');
const start = source.indexOf('  const renderAudio =');
const end = source.indexOf("  document.getElementById('generatorAudioOpen')", start);
assert.ok(start >= 0 && end > start);
const nodes = new Map();
const node = id => { if (!nodes.has(id)) nodes.set(id, {}); return nodes.get(id); };
const bars = Array.from({ length: 6 }, () => ({ style: {} }));
let receive, tick, storage;
const preset = { setAttribute() {} };
const context = vm.createContext({
  latestAudioPayload: null, renderedAudioStatus: null,
  confirmedMappingPreset: 'unknown', audioCommandPending: false,
  audioFeedback: {},
  audioToggle: { setAttribute() {} }, audioCommands: { receive() {}, tick() {} },
  getAudioBridgeStatus: value => getAudioBridgeStatus(value, now),
  audioState: { classList: { toggle: (_, value) => { node('badge').live = value; } }, querySelector: () => node('badge') },
  audioBars: bars, command: { querySelector: () => node('summary') },
  mappingPresetSelect: preset, document: { getElementById: node },
  audioChannel: { addEventListener: (_, fn) => { receive = fn; } },
  window: { addEventListener: (_, fn) => { storage = fn; }, setInterval: fn => { tick = fn; } },
  localStorage: { getItem: () => null }, updateMacroSources: () => {},
});
vm.runInContext(source.slice(start, end), context);
assert.equal(node('badge').textContent, 'OFFLINE');
receive({ data: payload });
assert.equal(node('badge').textContent, 'LIVE');
assert.equal(node('generatorAudioEnergy').textContent, '80%');
assert.equal(preset.value, 'ambient');
now += 751;
tick();
assert.equal(node('badge').textContent, 'WAITING');
assert.equal(node('summary').textContent, 'WAITING');
assert.equal(node('badge').live, false);
assert.equal(node('generatorAudioEnergy').textContent, '0%');
assert.ok(bars.every(bar => bar.style.height === '0%'));
receive({ data: { ...payload, at: now } });
assert.equal(node('badge').textContent, 'LIVE');
receive({ data: { ...payload, at: now, enabled: false } });
assert.equal(node('badge').textContent, 'OFF');
assert.equal(node('generatorAudioEnergy').textContent, '0%');
storage({ key: 'leddj.audioAnalysis.bridge.v1', newValue: JSON.stringify({ ...payload, at: now }) });
assert.equal(node('badge').textContent, 'LIVE');
storage({ key: 'leddj.audioAnalysis.bridge.v1', newValue: null });
assert.equal(node('badge').textContent, 'OFFLINE');
assert.equal(preset.value, 'unknown');

// Combine the real command controller with the UI notification callback.
const notifyStart = source.indexOf('    notify: ({ pending, message, command, preset, ok }) => {');
const notifyEnd = source.indexOf('\n  });', notifyStart);
assert.ok(notifyStart >= 0 && notifyEnd > notifyStart);
const notify = vm.runInContext(`({${source.slice(notifyStart, notifyEnd)}}).notify`, context);
let request;
context.audioCommands = createAudioBridgeCommands({ send: value => { request = value; }, notify, now: () => now, makeId: () => String(now) });
receive({ data: { ...payload, at: now } });
preset.value = 'wall';
context.audioCommands.request('set-mapping-preset', 'wall');
receive({ data: { ...payload, at: now } });
assert.equal(preset.value, 'wall', 'Telemetry must not overwrite an in-flight selection');
assert.equal(preset.disabled, true);
now += 2500;
tick();
assert.equal(preset.value, 'ambient', 'Timeout must restore the confirmed preset');
assert.equal(preset.disabled, false);
preset.value = 'minimal';
context.audioCommands.request('set-mapping-preset', 'minimal');
receive({ data: { type: 'audio-analysis-command-result', requestId: request.requestId, ok: true } });
assert.equal(preset.value, 'minimal', 'Successful acknowledgement must commit requested preset');
preset.value = 'wall';
context.audioCommands.request('set-mapping-preset', 'wall');
receive({ data: { type: 'audio-analysis-command-result', requestId: request.requestId, ok: false } });
assert.equal(preset.value, 'minimal', 'Rejected preset must restore the last confirmed selection');
console.log('Audio bridge status: PASS (timeout, recovery, storage, pending preset, rollback, confirmation).');
