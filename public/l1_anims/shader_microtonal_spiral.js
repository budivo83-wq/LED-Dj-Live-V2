import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_microtonal_spiral"), name: "Microtonal Spiral", description: "A fine spiral instrument tuned by phase and mid energy." };
export const gpu = gpuFor("shader_microtonal_spiral");
export const prewarm = { priority: 74, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_microtonal_spiral", x, y, t, params); }
