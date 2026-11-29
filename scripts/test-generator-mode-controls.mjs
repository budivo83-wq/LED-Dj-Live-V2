import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function section(file, startText, endText) {
  const source = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
  const start = source.indexOf(startText), end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start);
  return source.slice(start, end);
}
function button(action) {
  const classes = new Set(), attributes = new Map();
  return {
    dataset: { action }, disabled: false,
    classList: { contains: value => classes.has(value), toggle: (key, on) => on ? classes.add(key) : classes.delete(key) },
    setAttribute: (key, value) => attributes.set(key, value),
    getAttribute: key => attributes.get(key) ?? null,
    removeAttribute: key => attributes.delete(key),
  };
}
const quickActions = { preview: 'generatorPreview', live: 'generatorLive', release: 'generatorRelease', blackout: 'generatorBlackoutFrame' };
const originals = Object.fromEntries(['generatorOff', ...Object.values(quickActions)].map(id => [id, button(id)]));
originals.generatorRelease.textContent = 'RELEASE';
originals.generatorBlackoutFrame.textContent = 'BLACKOUT FRAME';
const quick = Object.keys(quickActions).map(button);
const context = vm.createContext({
  mode: 'off', transitionBusy: false, pendingReleaseMode: '', $: id => originals[id], quickActions,
  document: { getElementById: id => originals[id] }, command: { querySelectorAll: () => quick },
});
vm.runInContext(section('../public/generator.js', 'function renderStaticUiModeButtons()', 'function renderStaticUi()'), context);
vm.runInContext(section('../public/generator_redesign.js', '  const syncQuickActions =', '  const quickActionObserver =') + '\nglobalThis.sync = syncQuickActions;', context);
for (const mode of ['off', 'preview', 'live', 'off']) {
  context.mode = mode;
  context.renderStaticUiModeButtons();
  context.sync();
  for (const control of quick) {
    const original = originals[quickActions[control.dataset.action]];
    assert.equal(control.textContent, original.textContent);
    assert.equal(control.title, original.title);
    assert.equal(control.getAttribute('aria-pressed'), original.getAttribute('aria-pressed'));
    assert.equal(control.classList.contains('active'), original.classList.contains('active'));
  }
  assert.equal(originals.generatorLive.textContent, mode === 'live' ? 'VYPNOUT LIVE' : 'LIVE MASTER');
  assert.equal(originals.generatorLive.getAttribute('aria-pressed'), String(mode === 'live'));
  assert.equal(originals.generatorPreview.getAttribute('aria-pressed'), String(mode === 'preview'));
  assert.equal(quick.find(item => item.dataset.action === 'blackout').getAttribute('aria-pressed'), null);
}
originals.generatorLive.disabled = true;
context.sync();
assert.equal(quick.find(item => item.dataset.action === 'live').disabled, true);
context.transitionBusy = true;
context.renderStaticUiModeButtons();
context.sync();
assert.equal(quick.find(item => item.dataset.action === 'live').textContent, 'PŘÍPRAVA LIVE…');
assert.equal(quick.find(item => item.dataset.action === 'live').getAttribute('aria-busy'), 'true');
context.transitionBusy = false;
context.pendingReleaseMode = 'off';
context.renderStaticUiModeButtons();
context.sync();
assert.equal(quick.find(item => item.dataset.action === 'release').textContent, 'UVOLŇOVÁNÍ…');
assert.equal(quick.find(item => item.dataset.action === 'release').disabled, true);
context.pendingReleaseMode = '';
context.renderStaticUiModeButtons();
context.sync();
assert.equal(quick.find(item => item.dataset.action === 'release').disabled, false);
console.log('Generator mode controls: PASS (OFF, PREVIEW, LIVE, synchronized labels, pressed and disabled states).');
