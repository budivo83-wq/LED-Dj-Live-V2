import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_treble_prism_rain"), name: "Treble Prism Rain", description: "Fast spectral columns and prismatic high-frequency shimmer." };
export const gpu = gpuFor("shader_treble_prism_rain");
export const prewarm = { priority: 66, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_treble_prism_rain", x, y, t, params); }
