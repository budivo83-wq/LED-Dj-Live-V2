import assert from "node:assert/strict";
import { createAuthGate } from "../src/server/auth_middleware.js";

const gate = createAuthGate({
  authController: { isAuthenticated: () => false },
  publicPaths: new Set()
});

function runGate(path, remoteAddress, headers) {
  const result = { next: false, redirect: "", statusCode: 200 };
  const res = {
    redirect: (url) => { result.redirect = url; return res; },
    status: (code) => { result.statusCode = code; return res; },
    json: () => res
  };
  gate({ path, headers, socket: { remoteAddress } }, res, () => { result.next = true; });
  return result;
}

const localHeaders = {
  host: "127.0.0.1:3000",
  origin: "http://127.0.0.1:3000",
  "sec-fetch-site": "same-origin"
};
for (const path of ["/api/health", "/api/device/quit"]) {
  assert.equal(
    runGate(path, "127.0.0.1", localHeaders).next,
    true,
    `${path} should remain available to the local app without a session`
  );
  assert.equal(
    runGate(path, "192.0.2.10", localHeaders).statusCode,
    401,
    `${path} must remain protected for remote clients`
  );
}

console.log("Local control-plane contract passed (trusted loopback only).");
