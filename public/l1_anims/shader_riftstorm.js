import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_riftstorm"), name: "Riftstorm", description: "Turbulent multi-octave storm field with spectral cracks and drop shockwaves." };
export const gpu = gpuFor("shader_riftstorm");
export const prewarm = { priority: 96, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_riftstorm", x, y, t, params); }
