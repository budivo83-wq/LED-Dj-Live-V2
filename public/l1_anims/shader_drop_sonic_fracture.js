import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_drop_sonic_fracture"), name: "Sonic Fracture", description: "Impact-triggered radial shards for drops and transitions." };
export const gpu = gpuFor("shader_drop_sonic_fracture");
export const prewarm = { priority: 82, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_drop_sonic_fracture", x, y, t, params); }
