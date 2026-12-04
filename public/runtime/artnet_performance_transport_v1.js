/* Direct Performance -> Art-Net transport.
   One browser writer, one binary WebSocket, latest-frame backpressure. */
(function () {
  const VERSION = 'ARTNET_PERFORMANCE_TRANSPORT_V1';
  const FLAG = 'budilightArtNetPerformanceTransportV1';
  const STATS = '__ledArtNetPerformanceTransportV1';
  const MAGIC = [0x41, 0x50, 0x46, 0x31]; // APF1
  const state = window[STATS] = {
    version: VERSION, enabled: true, connected: false, sent: 0,
    dropped: 0, errors: 0, lastFrameId: 0, lastBytes: 0,
    lastError: '', lastStatus: null, pending: false, buffered: 0
  };
  try { state.enabled = localStorage.getItem(FLAG) !== '0'; } catch {}
  try { if (new URLSearchParams(location.search).get('headless') === '1') return; } catch {}

  let socket = null;
  let connecting = false;
  let pending = null;
  let httpInFlight = false;
  let reconnectTimer = 0;

  function scheduleReconnect() {
    if (reconnectTimer || !state.enabled) return;
    reconnectTimer = setTimeout(() => { reconnectTimer = 0; connect(); }, 500);
  }
  function connect() {
    if (!state.enabled || connecting || (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING))) return;
    if (typeof WebSocket === 'undefined') return;
    connecting = true;
    try {
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${location.host}`);
      ws.binaryType = 'arraybuffer';
      socket = ws;
      ws.onopen = () => { connecting = false; state.connected = true; state.lastError = ''; flush(); };
      ws.onerror = () => { state.errors += 1; state.lastError = 'websocket-error'; };
      ws.onclose = () => { connecting = false; state.connected = false; if (socket === ws) socket = null; scheduleReconnect(); };
    } catch (error) {
      connecting = false; state.errors += 1;
      state.lastError = String(error?.message || error || 'websocket-open-failed');
      scheduleReconnect();
    }
  }
  function packetFor(frame) {
    const bytes = frame.frame instanceof Uint8Array ? frame.frame : new Uint8Array(frame.frame || []);
    const width = Math.max(1, Math.min(65535, Number(frame.width || 300) | 0));
    const height = Math.max(1, Math.min(65535, Number(frame.height || 8) | 0));
    const size = 24 + bytes.byteLength;
    const out = new Uint8Array(size);
    const view = new DataView(out.buffer);
    out.set(MAGIC, 0);
    view.setUint32(4, Number(frame.frameId || 0) >>> 0, true);
    view.setUint16(8, width, true);
    view.setUint16(10, height, true);
    view.setUint16(12, height, true);
    view.setUint16(14, width, true);
    view.setUint8(16, 1); view.setUint8(17, 1);
    view.setUint32(20, bytes.byteLength >>> 0, true);
    out.set(bytes, 24);
    return out;
  }
  function flush() {
    if (!pending) return;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      if (httpInFlight) return;
      const nextHttp = pending; pending = null; state.pending = false;
      postHttp(nextHttp);
      return;
    }
    const next = pending; pending = null; state.pending = false;
    const maxBuffered = Math.max(16384, next.byteLength * 2);
    if (socket.bufferedAmount > maxBuffered) {
      state.dropped += 1; state.buffered = socket.bufferedAmount; pending = next; state.pending = true; return;
    }
    try {
      socket.send(next);
      state.sent += 1; state.lastFrameId = new DataView(next.buffer).getUint32(4, true);
      state.lastBytes = next.byteLength - 24; state.buffered = socket.bufferedAmount;
      state.lastStatus = { ok: true, transport: 'performance-apf1-websocket' };
    } catch (error) {
      state.errors += 1; state.lastError = String(error?.message || error || 'websocket-send-failed');
      pending = next; state.pending = true; scheduleReconnect();
    }
  }
  async function postHttp(bytes) {
    httpInFlight = true;
    try {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const frameId = view.getUint32(4, true);
      const width = view.getUint16(8, true);
      const height = view.getUint16(10, true);
      const body = bytes.slice(24);
      const query = new URLSearchParams({
        source: 'performance-artnet-transport-v1', frameId: String(frameId),
        stripCount: String(height), pixelsPerStrip: String(width),
        width: String(width), height: String(height), format: 'rgb8', colorOrder: 'rgb'
      });
      const response = await fetch('/api/artnet/master-mirror/frame-bin?' + query, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' },
        cache: 'no-store', keepalive: false, body
      });
      if (!response.ok) throw new Error(`master-mirror-http-${response.status}`);
      state.sent += 1; state.lastFrameId = frameId; state.lastBytes = body.byteLength;
      state.lastStatus = { ok: true, transport: 'performance-http-master-mirror' };
      state.lastError = '';
    } catch (error) {
      state.errors += 1; state.lastError = String(error?.message || error || 'master-mirror-http-failed');
    } finally {
      httpInFlight = false;
      if (pending) flush();
    }
  }
  function accept(packet) {
    if (!state.enabled || !packet?.frame) return;
    pending = packetFor(packet); state.pending = true;
    connect(); flush();
  }
  try {
    const list = window.__ledFrameBusDirectConsumers = Array.isArray(window.__ledFrameBusDirectConsumers)
      ? window.__ledFrameBusDirectConsumers : [];
    list.push({ name: 'artnet-performance-transport-v1', handler: accept });
    window.__ledFrameBusPreferDirectPublish = true;
    connect();
  } catch (error) { state.errors += 1; state.lastError = String(error?.message || error); }
})();
