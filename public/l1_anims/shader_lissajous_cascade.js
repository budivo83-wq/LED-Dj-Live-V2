import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_lissajous_cascade"), name: "Lissajous Cascade", description: "Layered melodic curves that cascade with the beat phase." };
export const gpu = gpuFor("shader_lissajous_cascade");
export const prewarm = { priority: 64, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_lissajous_cascade", x, y, t, params); }
