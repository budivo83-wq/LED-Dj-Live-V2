import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createStep22DqLiveSender } from '../src/output/artnet_sync_live_sender_22dq.js';
const sender = createStep22DqLiveSender();
try {
  assert.throws(() => sender.primeSocket(), /BIND_IP_REQUIRED/);
  assert.doesNotThrow(() => sender.stop());
  const patch = { routes: [{ outputIp: '127.0.0.1', pixelCount: 1 }] };
  assert.throws(() => sender.start({ mode: 'udp-armed', armed: false, bindIp: '127.0.0.1', outputIp: '127.0.0.1', artnetPatch: patch }), /armed=true/);
  assert.equal(sender.status().running, false);
  sender.start({ mode: 'udp-armed', armed: true, bindIp: '192.0.2.222', outputIp: '127.0.0.1', artnetPatch: patch });
  const deadline = Date.now() + 2000;
  while (sender.status().running && Date.now() < deadline) await sleep(10);
  assert.equal(sender.status().running, false, 'failed bind stops sender');
  assert.ok(sender.status().lastError, 'bind failure remains visible');
  assert.equal(sender.status().network.socketReady, false);
  assert.doesNotThrow(() => sender.stop());
  sender.start({ mode: 'udp-armed', armed: true, bindIp: '127.0.0.1', outputIp: '127.0.0.1', artnetPatch: patch, blackoutAfterHold: false });
  await sleep(50);
  assert.equal(sender.status().network.socketReady, true, 'restart after failed bind recovers');
  sender.stop();
  sender.start({ mode: 'dry-run', sendImmediately: false });
  await sleep(120);
  assert.equal(sender.status().frameCount, 0, 'old timers do not write into new session');
  console.log('ARTNET_LIFECYCLE: PASS');
} finally { sender.stop(); }
