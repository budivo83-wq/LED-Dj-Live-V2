import assert from "node:assert/strict";
import { createAuthGate, isAuthenticatedRequest, isTrustedLocalRequest } from "../src/server/auth_middleware.js";
import { startServerWithLogs } from "../src/server/startup_logger.js";

const authController = {
  isAuthenticated: (req) => req.headers.cookie === "led_session=valid"
};
const localHeaders = {
  host: "127.0.0.1:3000",
  origin: "http://127.0.0.1:3000",
  "sec-fetch-site": "same-origin"
};
const request = (remoteAddress, path, headers = {}) => ({
  socket: { remoteAddress },
  path,
  headers
});
const gate = createAuthGate({
  authController,
  publicPaths: new Set()
});

function runGate(req) {
  const result = { next: false, redirect: "", statusCode: 200, json: null };
  const res = {
    redirect: (url) => { result.redirect = url; return res; },
    status: (code) => { result.statusCode = code; return res; },
    json: (body) => { result.json = body; return res; }
  };
  gate(req, res, () => { result.next = true; });
  return result;
}

const localRoot = runGate(request("127.0.0.1", "/", localHeaders));
assert.equal(localRoot.redirect, "/shell.html?view=index.html");
assert.equal(isAuthenticatedRequest(request("127.0.0.1", "/ws", localHeaders), authController), true);

const localApi = runGate(request("::ffff:127.0.0.1", "/api/state", localHeaders));
assert.equal(localApi.next, true, "trusted loopback API requests must not need a login session");

const ipv6Loopback = request("::1", "/api/state", {
  host: "[::1]:3000",
  origin: "http://[::1]:3000"
});
assert.equal(isTrustedLocalRequest(ipv6Loopback), true, "IPv6 loopback should remain usable");

const crossSiteLocal = request("127.0.0.1", "/api/state", {
  ...localHeaders,
  host: "localhost:3000",
  origin: "https://attacker.example",
  "sec-fetch-site": "cross-site"
});
assert.equal(isTrustedLocalRequest(crossSiteLocal), false, "cross-site requests must not inherit local auth bypass");
assert.equal(runGate(crossSiteLocal).statusCode, 401);
assert.equal(
  runGate({ ...crossSiteLocal, path: "/api/device/quit" }).statusCode,
  401,
  "cross-site requests must not inherit local control-plane exceptions"
);

const spoofedHost = request("127.0.0.1", "/api/state", { host: "attacker.example" });
assert.equal(isTrustedLocalRequest(spoofedHost), false, "non-local Host headers must not inherit local auth bypass");

const remoteRoot = runGate(request("192.0.2.10", "/", { host: "127.0.0.1:3000" }));
assert.equal(remoteRoot.redirect, "/login.html", "remote browser requests must retain authentication");
assert.equal(isAuthenticatedRequest(request("192.0.2.10", "/ws", { headers: {} }), authController), false);
assert.equal(
  isAuthenticatedRequest(request("192.0.2.10", "/api/state", { cookie: "led_session=valid" }), authController),
  true,
  "valid remote sessions should continue to work"
);

let listenAddress = null;
const loggedUrls = [];
startServerWithLogs({
  listen(port, host, callback) {
    listenAddress = { port, host };
    callback();
  }
}, { port: 3000, logger: { log: (url) => loggedUrls.push(url) } });
assert.deepEqual(listenAddress, { port: 3000, host: "127.0.0.1" });
assert.deepEqual(loggedUrls, ["http://127.0.0.1:3000/"]);

console.log("Local auth bypass passed (trusted loopback only; server stays local).");
