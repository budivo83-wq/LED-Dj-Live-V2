import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { pinWindowsPreviewTopmost } from "../src/server/windows_preview_topmost.js";
import { registerPreviewWindowRoutes } from "../src/server/preview_window_routes.js";

let invocation;
const spawnImpl = (command, args, options) => {
  invocation = { command, args, options };
  const child = new EventEmitter();
  child.kill = () => {};
  queueMicrotask(() => child.emit("close", 0));
  return child;
};
const token = "LED-DJ-PREVIEW-TEST1234";
assert.deepEqual(await pinWindowsPreviewTopmost(token, { platform: "win32", spawnImpl }), {
  ok: true,
  found: true
});
assert.equal(invocation.command, "powershell.exe");
assert.equal(invocation.options.windowsHide, true);
assert.equal(invocation.options.env.LED_DJ_PREVIEW_TOKEN, token);
const encodedIndex = invocation.args.indexOf("-EncodedCommand");
assert.ok(encodedIndex >= 0);
const script = Buffer.from(invocation.args[encodedIndex + 1], "base64").toString("utf16le");
assert.match(script, /SetWindowPos/);
assert.match(script, /LED_DJ_PREVIEW_TOKEN/);
assert.equal((await pinWindowsPreviewTopmost(token, { platform: "linux", spawnImpl })).unsupported, true);

let route;
registerPreviewWindowRoutes({
  post(path, handler) { route = { path, handler }; }
}, {
  pinPreviewWindow: async (received) => ({ ok: received === token })
});
assert.equal(route.path, "/api/windows/preview-topmost");
const response = {
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; }
};
await route.handler({ ip: "127.0.0.1", body: { titleToken: token } }, response);
assert.equal(response.statusCode, 200);
assert.equal(response.body.alwaysOnTop, true);

console.log("Windows preview always-on-top contract passed.");
