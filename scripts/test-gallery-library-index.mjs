import assert from "node:assert/strict";
import { buildGalleryHealth, buildGalleryLibraryIndex, galleryItemMatches } from "../public/gallery_library_index.js";
import { albumContainsItem } from "../public/album_utils.js";

const items = buildGalleryLibraryIndex([
  { id: "gpu-beat", name: "Beat Tunnel", tags: ["GPU", "beat"], source: "l1_anims/beat.js" },
  { id: "cpu-ambient", name: "Ambient CPU", tags: ["CPU", "ambient"], source: "l1_anims/ambient.js", archived: true },
  { id: "untagged", name: "Unclassified", source: "l1_anims/unknown.js" }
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
console.log(`GALLERY_LIBRARY_INDEX: PASS (${health.total} items, score ${health.score}%)`);
