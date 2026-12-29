import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Exercise the actual UI handlers and mapping calculation without a microphone.
const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
function between(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `Missing source boundary: ${start}`);
  return source.slice(from, to);
}
const initial = { energy: 'Energy', motion: 'Layer motion', brightness: 'Palette brightness', pulse: 'Beat pulse', kick: 'Flash intensity', drop: 'Scene transition' };
const selects = Object.entries(initial).map(([signal, value]) => ({ dataset: { mappingSignal: signal }, value }));
const settings = Object.fromEntries(selects.map(({ dataset }) => [dataset.mappingSignal,
  Object.fromEntries(Object.entries({ curve: 'linear', min: '0', max: '1', smoothing: '0' }).map(([key, value]) => [key, { value }]))]));
const handlers = {};
const presetNode = { value: 'beat', addEventListener: (_, fn) => { handlers.preset = fn; } };
const panel = {
  querySelectorAll: () => selects,
  querySelector: selector => selects.find(select => selector === `[data-mapping-signal="${select.dataset.mappingSignal}"]`),
  addEventListener: (_, fn) => { handlers.manual = fn; },
};
const context = vm.createContext({
  audioProfile: { mappings: { ...initial } }, mappingPresetNode: presetNode,
  mappingPanel: panel, mappingSettings: settings, mappingSignals: Object.keys(initial),
  mappingTargets: ['None', ...Object.values(initial), 'Master intensity'],
  profileSelect: null, $: () => null, eventThresholds: {},
  mappedSmoothingState: {}, audioBridgeMaxOutput: 1, testPulseUntil: 0,
  isAudioUiVisible: () => false,
  clamp01: value => Math.min(1, Math.max(0, value)),
  smooth: (a, b, amount) => a + (b - a) * amount,
  performance: { now: () => 100 }, window: {}, publishAudioBridge: () => {},
});
vm.runInContext(between('const mappingPresets = {', 'let replayFile = null;'), context);
vm.runInContext(between('function applyProfile(profile)', 'const builtInAnalysisProfiles ='), context);
vm.runInContext(between('function applyMappings(now, signals, analysis = {})', 'function recordAnalysisSample'), context);
const signals = { energy: 0.8, motion: 0.6, brightness: 0.4, pulse: 1, kick: 1, drop: 1 };
const calculate = () => context.applyMappings(100, signals);

presetNode.value = 'ambient';
handlers.preset();
assert.equal(presetNode.value, 'ambient');
assert.ok(!('Beat pulse' in calculate()), 'Ambient must stop routing pulse immediately, without Save');
presetNode.value = 'wall';
handlers.preset();
assert.ok(calculate()['Master intensity'] > 0);
assert.ok(!('Energy' in calculate()));

selects[0].value = 'None';
handlers.manual({ target: { matches: () => true } });
assert.equal(presetNode.value, 'custom');
assert.ok(!('Master intensity' in calculate()), 'Manual route changes must reach runtime immediately');

context.applyProfile({ mappings: initial });
assert.equal(presetNode.value, 'beat');
assert.ok(calculate().Energy > 0, 'Loaded profile must update active routes');
context.applyProfile({ mappings: { energy: 'invalid target' } });
assert.equal(selects[0].value, 'Energy');
presetNode.value = 'custom';
assert.doesNotThrow(() => handlers.preset());
console.log('Audio mapping controls: PASS (presets, manual edits, profile restore, invalid target).');
