import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_glitch_polyrhythm"), name: "Glitch Polyrhythm", description: "Syncopated torn scanlines driven by beat and spectral flux." };
export const gpu = gpuFor("shader_glitch_polyrhythm");
export const prewarm = { priority: 76, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_glitch_polyrhythm", x, y, t, params); }
