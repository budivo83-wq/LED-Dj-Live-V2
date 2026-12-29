function isLoopbackAddress(address) {
  const remoteAddress = String(address || "");
  return remoteAddress === "127.0.0.1"
    || remoteAddress === "::1"
    || remoteAddress === "::ffff:127.0.0.1";
}

export function isTrustedLocalRequest(req) {
  if (!isLoopbackAddress(req.socket?.remoteAddress || req.ip)) return false;

  const host = String(req.headers?.host || "").toLowerCase();
  let hostname = "";
  try {
    hostname = new URL(`http://${host}`).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (!["localhost", "127.0.0.1", "[::1]"].includes(hostname)) return false;
  if (String(req.headers?.["sec-fetch-site"] || "").toLowerCase() === "cross-site") return false;

  const origin = String(req.headers?.origin || "");
  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      if (!["http:", "https:"].includes(parsedOrigin.protocol) || parsedOrigin.host.toLowerCase() !== host) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

export function isAuthenticatedRequest(req, authController) {
  return isTrustedLocalRequest(req) || authController.isAuthenticated(req);
}

export function createAuthGate({
  authController,
  publicPaths
} = {}) {
  return function authGate(req, res, next) {
    if (isTrustedLocalRequest(req)) {
      if (req.path === "/") return res.redirect("/shell.html?view=index.html");
      return next();
    }

    if (req.path.startsWith("/api/auth") || publicPaths.has(req.path)) return next();
    if (req.path === "/") {
      return authController.isAuthenticated(req)
        ? res.redirect("/shell.html?view=index.html")
        : res.redirect("/login.html");
    }
    if (authController.isAuthenticated(req)) return next();
    if (req.path.startsWith("/api/")) return res.status(401).json({ ok: false });
    return res.redirect("/login.html");
  };
}
