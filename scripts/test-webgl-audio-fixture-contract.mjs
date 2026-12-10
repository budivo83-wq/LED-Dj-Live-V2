import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./test-animation-webgl-edge.mjs", import.meta.url), "utf8");

assert.match(source, /files\.indexOf\(['"]shader_neon_tidal_field\.js['"]\)/,
  "WebGL audio regression must select the known audio-reactive shader");
assert.match(source, /const audioGpu = audioModuleIndex >= 0 \? modules\[audioModuleIndex\]\.gpu : modules\[0\]\.gpu/,
  "WebGL audio regression must build its scene from the selected audio shader");
assert.match(source, /const audioScene = \{\.\.\.current,audio:\{enabled:true/,
  "WebGL audio regression must exercise live audio uniforms");

console.log("WebGL audio fixture contract passed");
