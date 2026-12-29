import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_melodic_constellation"), name: "Melodic Constellation", description: "Orbiting tonal points responding to mid, treble and onset." };
export const gpu = gpuFor("shader_melodic_constellation");
export const prewarm = { priority: 68, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_melodic_constellation", x, y, t, params); }
