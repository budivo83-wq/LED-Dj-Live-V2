import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const renderer = readFileSync("public/gpu_renderer.js", "utf8");
const scene = readFileSync("public/runtime/gpu_scene_orchestration.js", "utf8");

assert.match(renderer, /const PALETTE_IDS = Object\.freeze\(/);
assert.match(renderer, /const BLEND_MODE_IDS = Object\.freeze\(/);
assert.match(renderer, /const FX_MODE_IDS = Object\.freeze\(/);
assert.match(renderer, /const SCENE_SHADER_BANK_SIZE = 4;/);
assert.match(renderer, /u_audioRhythm/);
assert.match(renderer, /audioBeatPhase\(\)/);
assert.match(renderer, /audioImpact\(\)/);
assert.match(renderer, /u_audioInstruments/);
assert.match(renderer, /audioKick\(\)/);
assert.match(renderer, /audioSnare\(\)/);
assert.match(renderer, /u_audioStructure/);
assert.match(renderer, /audioGroove\(\)/);
assert.match(renderer, /const paletteIdCache = new Map\(\)/);
assert.doesNotMatch(renderer, /uniforms\[`\$\{prefix\}(?:Mode|Amount|Rate)`\]/);
assert.match(scene, /const EMPTY_MANUAL_PALETTE = Object\.freeze\(/);
assert.match(scene, /const normalizedParamsCache = new WeakMap\(\)/);
assert.match(scene, /cachedNormalizedParams\(layerState\.params, normalizedParams\)/);
assert.match(renderer, /context\.drawImage\(pixels, 0, 0, targetWidth, targetHeight\)/);
assert.match(renderer, /canvas\.width === matrixWidth && canvas\.height === matrixHeight/);
assert.match(renderer, /context\.putImageData\(image, 0, 0\);[\s\S]{0,80}return;/);

console.log("GPU hotpath contract passed (constant lookup tables, palette IDs, params and disabled palette reuse).");
