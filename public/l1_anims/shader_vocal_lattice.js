import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_vocal_lattice"), name: "Vocal Lattice", description: "Interlocking harmonic lattice shaped by midrange and air." };
export const gpu = gpuFor("shader_vocal_lattice");
export const prewarm = { priority: 67, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_vocal_lattice", x, y, t, params); }
