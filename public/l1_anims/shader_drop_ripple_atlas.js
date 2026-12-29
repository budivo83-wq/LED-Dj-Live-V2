import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_drop_ripple_atlas"), name: "Drop Ripple Atlas", description: "Concentric impact maps that expand through the full field." };
export const gpu = gpuFor("shader_drop_ripple_atlas");
export const prewarm = { priority: 76, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_drop_ripple_atlas", x, y, t, params); }
