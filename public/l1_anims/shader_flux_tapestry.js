import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_flux_tapestry"), name: "Flux Tapestry", description: "Interwoven spectral threads reacting to brightness and flux." };
export const gpu = gpuFor("shader_flux_tapestry");
export const prewarm = { priority: 66, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_flux_tapestry", x, y, t, params); }
