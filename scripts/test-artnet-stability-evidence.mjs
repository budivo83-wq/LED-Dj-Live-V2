import assert from 'node:assert/strict';
import { createStep22DqLiveSender } from '../src/output/artnet_sync_live_sender_22dq.js';

const sender = createStep22DqLiveSender();
const initial = sender.stabilityGate();
assert.notEqual(initial.verdict, 'PASS_LIVE_READY', 'empty/manual snapshot must not pass live readiness');
assert.match(initial.issues.join(' '), /Insufficient long-run evidence/);
assert.equal(initial.thresholds.minimumEvidenceSec, 60);
assert.equal(initial.thresholds.minimumSentFrames, 16);

console.log('Art-Net stability evidence: PASS (empty gate cannot claim live readiness).');
