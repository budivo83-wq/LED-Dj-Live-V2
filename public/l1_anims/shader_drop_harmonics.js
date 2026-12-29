import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_drop_harmonics"), name: "Drop Harmonics", description: "Nested harmonic rings expanding with impact and drop energy." };
export const gpu = gpuFor("shader_drop_harmonics");
export const prewarm = { priority: 77, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_drop_harmonics", x, y, t, params); }
