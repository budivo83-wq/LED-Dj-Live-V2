import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync('public/app.js', 'utf8');
assert.match(source, /const hasBroadcastChannel = typeof BroadcastChannel === ["']function["']/);
assert.match(source, /if \(hasBroadcastChannel\) \{[\s\S]*new BroadcastChannel/);
assert.match(source, /if \(!hasBroadcastChannel && !audioBpmPollTimer\)/);
assert.match(source, /window\.addEventListener\('storage'/);

console.log('Audio bridge polling contract: PASS (realtime channel first, legacy polling fallback only).');
