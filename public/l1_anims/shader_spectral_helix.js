import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_spectral_helix"), name: "Spectral Helix", description: "Nested logarithmic helices driven by treble and spectral flux." };
export const gpu = gpuFor("shader_spectral_helix");
export const prewarm = { priority: 60, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_spectral_helix", x, y, t, params); }
