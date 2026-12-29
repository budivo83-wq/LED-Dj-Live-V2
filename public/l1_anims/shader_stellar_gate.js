import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_stellar_gate"), name: "Stellar Gate", description: "Onset and air-reactive stellar gate." };
export const gpu = gpuFor("shader_stellar_gate");
export const prewarm = { priority: 60, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_stellar_gate", x, y, t, params); }
