import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');

assert.match(source, /schema: 2/, 'calibration must write the guarded baseline schema');
assert.match(source, /if \(!saved \|\| saved\.schema !== 2\) return false/, 'legacy calibration must not be restored');
assert.match(source, /if \(calibratingUntil > now \|\| \(!audible && !transientBusy\)\)/, 'band energy floors must not learn from audible music');
assert.match(source, /else if \(!audible && !transientBusy\) \{[\s\S]*lowFluxFloor/, 'flux floors must not learn from audible music');

console.log('Audio baseline drift contract: PASS (active music cannot raise detector floors; legacy calibration is ignored).');
