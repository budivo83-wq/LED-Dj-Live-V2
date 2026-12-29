import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_vocal_topography"), name: "Vocal Topography", description: "Contour lines shaped by harmonic voice-like motion." };
export const gpu = gpuFor("shader_vocal_topography");
export const prewarm = { priority: 60, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_vocal_topography", x, y, t, params); }
