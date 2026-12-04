import assert from 'node:assert/strict';
import express from 'express';
import dgram from 'node:dgram';
import { WebSocket } from 'ws';
import { setTimeout as sleep } from 'node:timers/promises';
import { createHttpWsTransport } from '../src/server/transport_factory.js';
import { attachWsController } from '../src/server/ws_controller.js';
import { registerArtNetSyncLiveRoutes22DQ } from '../src/server/artnet_sync_live_routes_22dq.js';
import { registerArtNetMasterFrameRoutes22EJ } from '../src/server/artnet_master_frame_routes_22ej.js';
import { createStep22DqLiveSender } from '../src/output/artnet_sync_live_sender_22dq.js';
import { artnetMasterFrameStore22EJ as store } from '../src/output/artnet_master_frame_store_22ej.js';

const sender = createStep22DqLiveSender();
const app = express();
registerArtNetSyncLiveRoutes22DQ(app, { expressRef: express, liveSender22DQ: sender });
registerArtNetMasterFrameRoutes22EJ(app, { expressRef: express, liveSender22DQ: sender });
const { server, wss } = createHttpWsTransport(app);
attachWsController({ wss, isAuthenticated: () => true, getState: () => ({}),
  artnetMasterFrameStore: store, onMasterFrameWs: detail => sender.sendLatestMasterEvent(detail), logger: { warn() {}, log() {} } });
const receiver = dgram.createSocket('udp4');
const packets = [];
receiver.on('message', bytes => packets.push(Buffer.from(bytes)));
await new Promise(resolve => receiver.bind(0, '127.0.0.1', resolve));
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let ws;
async function post(route, body) {
  const response = await fetch(base + '/api/artnet/' + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(2000) });
  assert.equal(response.status, 200);
  return response.json();
}
async function until(predicate, label) {
  const end = Date.now() + 2000;
  while (!predicate() && Date.now() < end) await sleep(10);
  assert.ok(predicate(), label);
}
try {
  const patch = { width: 2, height: 1, routes: [{ outputIp: '127.0.0.1', port: receiver.address().port, universe: 9, stripIndex: 0, pixelCount: 2 }] };
  await post('master-mirror/patch', patch);
  await post('sync-live/start', { mode: 'udp-armed', armed: true, bindIp: '127.0.0.1', outputIp: '127.0.0.1',
    stripCount: 1, pixelsPerStrip: 2, artSyncMode: 'off', blackoutAfterHold: false });
  await until(() => sender.status().network.socketReady, 'socket ready');
  await post('master-mirror/frame', { frameId: 10, width: 2, height: 1, rgb: [11, 12, 13, 14, 15, 16] });
  await until(() => packets.some(p => p[18] === 11), 'HTTP JSON reaches UDP');
  const response = await fetch(base + '/api/artnet/master-mirror/frame-bin?frameId=11&width=2&height=1', {
    method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: Uint8Array.of(21, 22, 23, 24, 25, 26), signal: AbortSignal.timeout(2000) });
  assert.equal(response.status, 204);
  await until(() => packets.some(p => p[18] === 21), 'HTTP binary reaches UDP');
  ws = new WebSocket(base.replace('http:', 'ws:'));
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const frame = Buffer.alloc(30);
  frame.write('MF22'); frame.writeUInt32LE(12, 4);
  frame.writeUInt16LE(2, 8); frame.writeUInt16LE(1, 10);
  frame.writeUInt16LE(1, 12); frame.writeUInt16LE(2, 14);
  frame.writeUInt32LE(6, 20); frame.set([31, 32, 33, 34, 35, 36], 24);
  ws.send(frame);
  await until(() => packets.some(p => p[18] === 31), 'WebSocket MF22 reaches UDP');
  const received = packets.find(p => p[18] === 31);
  assert.equal(received.readUInt16LE(14), 9);
  assert.deepEqual([...received.subarray(18)], [31, 32, 33, 34, 35, 36]);
  const solid = await post('sync-live/send-one', { operatorIntent: true, rgb: [41, 42, 43, 44, 45, 46], visualPattern: 'solid', source: 'settings-solid-test' });
  assert.equal(solid.sent, true);
  await until(() => packets.some(p => p[18] === 41), 'operator solid allowed during master live');
  await post('sync-live/stop', {});
  console.log('ARTNET_HTTP_WS_LOOPBACK: PASS (HTTP JSON/binary, WebSocket, operator frame → UDP)');
} finally {
  sender.stop(); ws?.terminate();
  for (const client of wss.clients) client.terminate();
  await new Promise(resolve => wss.close(resolve));
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  receiver.close();
}
