import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createLayerSwitching } from '../public/runtime/layer_switching.js';

const transitions = { l1: null, l2: null, blend: null };
const state = { blendMode: 'mix' };
const modules = { l1: { anim: { id: 'old' }, palette: { id: 'palette' } }, l2: { anim: {}, palette: {} } };
let clock = 1000;
const runtime = createLayerSwitching({
  state, modules, transitions, transitionSettings: { enabled: true, seconds: 1.5 },
  blendModes: ['mix', 'add'], syncControls() {}, commitState() {}, now: () => clock
});
runtime.startLayerTransition('l1', modules.l1, { params: [0.2] });
assert.equal(transitions.l1.duration, 350);
assert.equal(transitions.l1.startedAt, 1000);
const firstOrigin = transitions.l1.state;
clock = 1100;
runtime.startLayerTransition('l1', modules.l1, { params: [0.8] });
assert.equal(transitions.l1.startedAt, 1100);
assert.equal(transitions.l1.state, firstOrigin);
runtime.stepBlend(1);
assert.equal(transitions.blend.mode, 'mix');

const quickStepSource = fs.readFileSync(new URL('../public/runtime/quick_step_automator.js', import.meta.url), 'utf8');
const animSection = quickStepSource.slice(quickStepSource.indexOf('function performAnim'), quickStepSource.indexOf('function performPalette'));
const paletteSection = quickStepSource.slice(quickStepSource.indexOf('function performPalette'), quickStepSource.indexOf('function callFastApiMethod'));
assert.doesNotMatch(animSection, /transition:\s*false/);
assert.doesNotMatch(paletteSection, /transition:\s*false/);

const uiStateSyncSource = fs.readFileSync(new URL('../public/runtime/ui_state_sync.js', import.meta.url), 'utf8');
assert.match(uiStateSyncSource, /transitionSettings\?\.seconds/);
assert.doesNotMatch(uiStateSyncSource, /transitionSettings\?\.duration/);

const navigationSource = fs.readFileSync(new URL('../public/runtime/layer_module_navigation.js', import.meta.url), 'utf8');
assert.match(navigationSource, /queueAll\s*=\s*options\.queueAll\s*===\s*true/);
assert.match(navigationSource, /lane\.queue\.push/);
assert.match(quickStepSource, /queueAll:\s*false,\s*coalesce:\s*true,\s*debounceMs:\s*12/);

const renderPipelineSource = fs.readFileSync(new URL('../public/runtime/render_pipeline.js', import.meta.url), 'utf8');
assert.match(renderPipelineSource, /previewFrameInvalidated\s*\|\|\s*fadeTransitionActive/);
const uiBindingsSource = fs.readFileSync(new URL('../public/ui_bindings.js', import.meta.url), 'utf8');
const stepperSection = uiBindingsSource.slice(uiBindingsSource.indexOf('function bindStepper'), uiBindingsSource.indexOf('function bindLayerTools'));
assert.match(stepperSection, /transition:\s*true/);
assert.match(stepperSection, /queueAll:\s*true/);
assert.doesNotMatch(quickStepSource, /beginLayerTransition\(layer, \{ transition: true \}\)/);
const appBridgeSource = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
assert.match(appBridgeSource, /const beginLayerTransition\s*=\s*\(layer, options = \{\}\)/);
assert.match(appBridgeSource, /beginLayerTransition, randomizeParams/);
assert.doesNotMatch(appBridgeSource, /if \(transitionScene\) return null/);
assert.match(appBridgeSource, /renderer:\s*transitionScene\s*\?\s*"gpu-transition-readback"/);
assert.match(renderPipelineSource, /acceptedAuthoritativeFrame/);
assert.match(renderPipelineSource, /!shellLiveMonitorOnly\s*\|\|\s*!acceptedAuthoritativeFrame/);
assert.match(renderPipelineSource, /const projectionActive = detachedProjectionClockActive\(\)/);
console.log('Transition contract: PASS (GPU fades enabled and shell preview reuses authoritative frames).');
