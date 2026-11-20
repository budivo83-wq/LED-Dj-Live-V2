import { isLocalRequest } from "./runtime_utils.js";

export function registerPreviewWindowRoutes(app, { pinPreviewWindow }) {
  app.post("/api/windows/preview-topmost", async (req, res) => {
    if (!isLocalRequest(req)) return res.status(403).json({ ok: false, error: "LOCAL_ONLY" });
    const titleToken = String(req.body?.titleToken || "").trim();
    if (!/^LED-DJ-PREVIEW-[A-Z0-9-]{8,64}$/.test(titleToken)) {
      return res.status(400).json({ ok: false, error: "INVALID_TITLE_TOKEN" });
    }
    try {
      const result = await pinPreviewWindow(titleToken);
      if (result?.unsupported) return res.status(501).json(result);
      if (!result?.ok) return res.status(404).json({ ok: false, error: "WINDOW_NOT_FOUND" });
      return res.json({ ok: true, alwaysOnTop: true });
    } catch (error) {
      return res.status(500).json({ ok: false, error: error?.message || "TOPMOST_FAILED" });
    }
  });
}
