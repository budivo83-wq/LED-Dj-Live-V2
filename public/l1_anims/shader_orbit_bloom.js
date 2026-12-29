import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_orbit_bloom"), name: "Orbit Bloom", description: "Groove-driven orbiting bloom." };
export const gpu = gpuFor("shader_orbit_bloom");
export const prewarm = { priority: 80, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_orbit_bloom", x, y, t, params); }
