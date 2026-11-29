import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const start = source.indexOf('function renderImportedAnalysis(');
const end = source.indexOf('function setBeatOne(', start);
assert.ok(start >= 0 && end > start);
const eventMarkers = Array.from({ length: 64 }, () => ({ style: {} }));
const structureBars = Array.from({ length: 32 }, () => ({ style: {} }));
const structureEvent = { textContent: '' };
const context = vm.createContext({ eventMarkers, structureBars, structureEvent,
  clamp01: value => Math.max(0, Math.min(1, value)) });
vm.runInContext(source.slice(start, end), context);

// A short import after a full one must clear every stale marker and update structure.
context.renderImportedAnalysis(Array.from({ length: 80 }, () => ({ kick: 1, energy: 1, section: 'DROP' })));
for (const count of [1, 17, 63, 0]) {
  context.renderImportedAnalysis(Array.from({ length: count }, () => ({ clap: 1, energy: 0.5, section: 'GROOVE' })));
  for (let i = 0; i < 64; i += 1) {
    assert.equal(eventMarkers[i].style.background, i < count ? '#f3d36b' : '#1b283b');
    assert.equal(eventMarkers[i].style.opacity, i < count ? '1' : '.35');
  }
  assert.ok(structureBars.every(bar => bar.style.height === (count ? '50%' : '8%')));
  assert.match(structureEvent.textContent, new RegExp(`${count} samples$`));
}
console.log('Audio import rendering: PASS (short and empty imports clear stale graphs).');
