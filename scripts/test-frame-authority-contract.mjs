import assert from 'node:assert/strict';
import { createFrameAuthority, FRAME_CONSUMERS, FRAME_PRODUCERS } from '../public/runtime/frame_authority.js';
import { createFrameBus } from '../public/runtime/frame_bus.js';

const bus = createFrameBus({ statsPublishIntervalMs: 0, frameEventIntervalMs: 0 });
const authority = createFrameAuthority({ frameBus: bus, statsPublishIntervalMs: 0, frameEventIntervalMs: 0 });
const sourceFrame = new Uint8Array([10, 20, 30, 40, 50, 60]);
const packet = authority.publishFrame({
  frame: sourceFrame,
  width: 2,
  height: 1,
  source: FRAME_PRODUCERS.PREVIEW_RENDER,
  outputEnabled: false
});

assert.ok(packet, 'valid preview frame must be accepted');
assert.equal(packet.frameId, 1, 'first authoritative frame must receive frame id 1');
assert.deepEqual(Array.from(packet.frame), [10, 20, 30, 40, 50, 60]);
sourceFrame[0] = 255;
assert.equal(packet.frame[0], 10, 'preview-only authority packet must own a stable frame snapshot');
assert.equal(authority.peekLatestFrame(), packet, 'peek must return the latest packet without changing consumer read state');

const beforeReads = authority.getConsumerStats()[FRAME_CONSUMERS.OUTPUT_LOOP]?.readCount || 0;
assert.equal(authority.getLatestFrame({ consumer: FRAME_CONSUMERS.OUTPUT_LOOP }), packet);
const afterReads = authority.getConsumerStats()[FRAME_CONSUMERS.OUTPUT_LOOP];
assert.equal(afterReads.readCount, beforeReads + 1, 'output read must update only the output consumer diagnostics');
assert.equal(afterReads.lastFrameId, packet.frameId);

const rejected = authority.publishFrame({
  frame: new Uint8Array([1, 2, 3]),
  width: 2,
  height: 1,
  source: FRAME_PRODUCERS.RENDER_PIPELINE
});
assert.equal(rejected, null, 'invalid byte length must be rejected at the authority boundary');
assert.equal(authority.getLatestFrameId(), packet.frameId, 'rejected frame must not replace the authoritative frame');

const stats = authority.getStats();
assert.equal(stats.publishCount, 1);
assert.equal(stats.rejectedCount, 1);
assert.equal(stats.consumers[FRAME_CONSUMERS.OUTPUT_LOOP].readCount, 1);

console.log('Frame authority contract: PASS (validation, stable snapshot, read-only peek, consumer accounting).');
