import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Exercise the production expand/close handlers on the redesigned nested DOM.
const source = fs.readFileSync(new URL('../public/generator.js', import.meta.url), 'utf8');
const start = source.indexOf('function setupGeneratorShellControls() {');
const end = source.indexOf("  $('generatorOff')", start);
assert.ok(start >= 0 && end > start);
const handlers = {};
const classes = new Set();
const document = { activeElement: null, addEventListener: (event, fn) => { handlers[event] = fn; } };
function node(parent = null) {
  const item = {
    parentElement: parent, children: [], inert: false, isConnected: true, tabIndex: 0,
    attributes: {},
    setAttribute(key, value) { this.attributes[key] = value; },
    removeAttribute(key) { delete this.attributes[key]; },
    focus() { document.activeElement = this; },
    getClientRects: () => [1],
    contains(target) { return this === target || this.children.some(child => child.contains(target)); },
  };
  parent?.children.push(item);
  return item;
}
document.body = node();
document.body.classList = { contains: name => classes.has(name), toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name) };
const navigation = node(document.body);
const workbench = node(document.body);
const sidebar = node(workbench);
sidebar.inert = true;
const previewCard = node(workbench);
const heading = node(previewCard);
const preview = node(previewCard);
const button = node(preview);
button.closest = () => preview;
button.addEventListener = (event, fn) => { handlers[event] = fn; };
preview.querySelectorAll = () => [button];
const context = vm.createContext({ document, $: () => button });
vm.runInContext(source.slice(start, end) + '\n}\nsetupGeneratorShellControls();', context);
navigation.focus();
handlers.click();
assert.equal(preview.attributes.role, 'dialog');
assert.equal(preview.attributes['aria-modal'], 'true');
assert.equal(button.attributes['aria-expanded'], 'true');
assert.equal(document.activeElement, button);
assert.ok(navigation.inert && heading.inert && sidebar.inert);
assert.equal(preview.inert, false);
for (const shiftKey of [false, true]) {
  let prevented = false;
  handlers.keydown({ key: 'Tab', shiftKey, preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(document.activeElement, button);
}
handlers.keydown({ key: 'Escape', preventDefault() {} });
assert.equal(classes.has('generator-preview-expanded'), false);
assert.equal(preview.attributes.role, undefined);
assert.equal(document.activeElement, navigation);
assert.equal(navigation.inert, false);
assert.equal(heading.inert, false);
assert.equal(sidebar.inert, true, 'Preserve pre-existing inert state');
handlers.click();
handlers.click();
assert.equal(navigation.inert, false, 'Repeated open/close must restore background controls');
assert.equal(button.attributes['aria-expanded'], 'false');
console.log('Generator preview dialog: PASS (focus, keyboard loop, Escape, background isolation, repeated open/close).');
