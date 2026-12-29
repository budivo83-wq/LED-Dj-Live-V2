import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_ambient_tide"), name: "Ambient Tide", description: "Slow breathing tide field following energy and bar phase." };
export const gpu = gpuFor("shader_ambient_tide");
export const prewarm = { priority: 66, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_ambient_tide", x, y, t, params); }
