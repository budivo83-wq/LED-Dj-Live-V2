import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { getAudioBridgeStatus, isAudioBridgeFresh } from '../public/runtime/audio_bridge_status.js';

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
const preset = {};
const context = vm.createContext({
  latestAudioPayload: null, renderedAudioStatus: null,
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
console.log('Audio bridge status: PASS (timeout, recovery, disabled, storage, invalid timestamps).');
