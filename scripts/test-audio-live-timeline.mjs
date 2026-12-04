import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf('function updateEventTimeline(');
const end = source.indexOf('function renderImportedAnalysis(', start);
assert.ok(start >= 0 && end > start);
const colors = ['#ffad65', '#9d7cff', '#f3d36b', '#e77cff', '#36d9e8', '#ff5a78'];
const context = vm.createContext({
  isAudioUiVisible: () => true,
  eventKinds: ['kick', 'snare', 'clap', 'tom', 'hihat', 'drop'],
  eventColors: colors,
  eventHistoryValues: [], eventHistoryColors: [],
  eventMarkers: Array.from({ length: 64 }, () => ({ style: {} }))
});
vm.runInContext(source.slice(start, end), context);
const expected = [];
function check(values) {
  context.updateEventTimeline(...values);
  let strength = 0;
  let color = '#1b283b';
  values.forEach((value, index) => {
    if (value > strength) { strength = value; color = colors[index]; }
  });
  expected.push({ strength, color });
  if (expected.length > 64) expected.shift();
  assert.equal(context.eventHistoryValues.length, expected.length);
  assert.equal(context.eventHistoryColors.length, expected.length);
  context.eventMarkers.forEach((marker, index) => {
    const item = expected[index];
    assert.equal(marker.style.background, item?.color || '#1b283b');
    assert.equal(Number(marker.style.opacity), item ? Math.max(.25, Math.min(1, .28 + item.strength * .72)) : .35);
  });
}
check([0, 0, 0, 0, 0, 0]); // Silence is a recorded sample, not an unused marker.
check([1, 1, 1, 1, 1, 1]); // Ties preserve the first event's priority.
for (let i = 0; i < 150; i += 1) {
  const values = [0, 0, 0, 0, 0, 0];
  values[i % 6] = (i % 10 + 1) / 10;
  check(values);
}
const previousMarkers = JSON.stringify(context.eventMarkers);
context.isAudioUiVisible = () => false;
for (let i = 0; i < 80; i++) context.updateEventTimeline(0, 0, 0.7, 0, 0, 0);
assert.equal(JSON.stringify(context.eventMarkers), previousMarkers, 'hidden timeline must not write DOM');
assert.ok(context.eventHistoryValues.every(value => value === 0.7), 'hidden history must keep recording');
context.isAudioUiVisible = () => true;
context.updateEventTimeline(0, 0, 0.7, 0, 0, 0);
assert.ok(context.eventMarkers.every(marker => marker.style.background === colors[2]), 'show must render current history');
console.log('Audio live timeline: PASS (silence, ties, rollover, hidden history and restoration).');
