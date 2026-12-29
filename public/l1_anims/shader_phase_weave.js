import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_phase_weave"), name: "Phase Weave", description: "Crossing phase threads that breathe with bars and energy." };
export const gpu = gpuFor("shader_phase_weave");
export const prewarm = { priority: 58, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_phase_weave", x, y, t, params); }
