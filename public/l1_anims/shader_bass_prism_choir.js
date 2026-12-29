import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_bass_prism_choir"), name: "Bass Prism Choir", description: "Low-frequency prisms singing through a geometric choir." };
export const gpu = gpuFor("shader_bass_prism_choir");
export const prewarm = { priority: 72, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_bass_prism_choir", x, y, t, params); }
