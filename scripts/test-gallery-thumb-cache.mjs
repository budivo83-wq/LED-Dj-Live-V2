import assert from "node:assert/strict";
import {
  drawGalleryThumbFromCache,
  storeGalleryThumbToCache
} from "../public/gallery_thumb_cache.js";

globalThis.sessionStorage = {
  getItem() { throw new Error("storage disabled"); },
  setItem() { throw new Error("storage disabled"); }
};
globalThis.localStorage = {
  getItem() { throw new Error("storage disabled"); },
  setItem() { throw new Error("storage disabled"); }
};

const calls = [];
const gradient = { addColorStop() {} };
const context = {
  createLinearGradient() { return gradient; },
  fillRect() { calls.push("fill"); },
  strokeRect() {},
  fillText() {}
};
const canvas = {
  width: 144,
  height: 72,
  getContext() { return context; },
  toDataURL() { return "data:image/webp;base64,thumb"; }
};
const options = {
  cachePrefix: "gallery:",
  sessionPrefix: "performance:",
  runtimeThumbRender: true,
  thumbMemoryCache: new Map(),
  persistentThumbCache: true
};

assert.doesNotThrow(() => drawGalleryThumbFromCache(canvas, {
  id: "animation-1",
  file: "shader_one.js",
  source: "l1_anims/shader_one.js"
}, options));
assert.deepEqual(calls, ["fill"], "a storage failure should still paint the placeholder");
assert.doesNotThrow(() => storeGalleryThumbToCache(canvas, { id: "animation-1" }, options));
assert.equal(options.thumbMemoryCache.get("gallery:animation-1"), "data:image/webp;base64,thumb");

console.log("Gallery thumbnail cache: PASS (blocked browser storage falls back safely).");
