import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_hyperdrive_singularity"), name: "Hyperdrive Singularity", description: "Black-hole accretion reactor with spiral energy, bass gravity and impact jets." };
export const gpu = gpuFor("shader_hyperdrive_singularity");
export const prewarm = { priority: 100, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_hyperdrive_singularity", x, y, t, params); }
