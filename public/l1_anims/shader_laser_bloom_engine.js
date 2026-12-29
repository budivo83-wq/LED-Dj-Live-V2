import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_laser_bloom_engine"), name: "Laser Bloom Engine", description: "High-energy radial laser array with spectral spokes, lens bloom and onset spikes." };
export const gpu = gpuFor("shader_laser_bloom_engine");
export const prewarm = { priority: 99, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_laser_bloom_engine", x, y, t, params); }
