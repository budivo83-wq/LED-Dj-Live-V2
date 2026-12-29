import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildGalleryHealth, buildGalleryLibraryIndex, galleryItemMatches } from "../public/gallery_library_index.js";
import { albumContainsItem } from "../public/album_utils.js";

const items = buildGalleryLibraryIndex([
  { id: "gpu-beat", name: "Beat Tunnel", tags: ["GPU", "beat"], source: "gallery/beat.js" },
  { id: "cpu-ambient", name: "Ambient CPU", tags: ["CPU", "ambient"], source: "gallery/ambient.js", archived: true },
  { id: "untagged", name: "Unclassified", source: "gallery/unknown.js" }
]);

assert.deepEqual(items.filter((item) => galleryItemMatches(item, { query: "tunnel" })).map((item) => item.id), ["gpu-beat"]);
assert.deepEqual(items.filter((item) => galleryItemMatches(item, { filters: ["gpu"] })).map((item) => item.id), ["gpu-beat"]);
assert.equal(albumContainsItem({ smart: "live-safe" }, items[0]), true);
assert.equal(albumContainsItem({ smart: "ambient" }, items[1]), true);
assert.equal(albumContainsItem({ smart: "gpu" }, items[1]), false);

const health = buildGalleryHealth(items);
assert.equal(health.total, 3);
assert.equal(health.gpu, 1);
assert.equal(health.cpu, 1);
assert.equal(health.missingTags, 1);
assert.ok(health.score > 0 && health.score < 100);
const galleryRuntime = await readFile(new URL("../public/animations.js", import.meta.url), "utf8");
assert.match(galleryRuntime, /galleryPreviewModuleState = new WeakMap\(\)/);
assert.doesNotMatch(galleryRuntime, /mod\.__galleryGpu(?:Fallback|CompilePending)\s*=/);
assert.match(galleryRuntime, /function drawCpuShaderThumbnail\(/);
assert.match(galleryRuntime, /'cpu-preview': 'CPU PREVIEW'/);
assert.match(galleryRuntime, /onCompilePending:/);
assert.match(galleryRuntime, /galleryThumbQueue\.unshift\(/);
assert.match(galleryRuntime, /selectorThumbQueue\.unshift\(/);
console.log(`GALLERY_LIBRARY_INDEX: PASS (${health.total} items, score ${health.score}%)`);
