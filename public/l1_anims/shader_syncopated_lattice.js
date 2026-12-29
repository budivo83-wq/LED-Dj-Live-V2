import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_syncopated_lattice"), name: "Syncopated Lattice", description: "Interlocking rhythm lattice with groove-sensitive phase gates." };
export const gpu = gpuFor("shader_syncopated_lattice");
export const prewarm = { priority: 64, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_syncopated_lattice", x, y, t, params); }
