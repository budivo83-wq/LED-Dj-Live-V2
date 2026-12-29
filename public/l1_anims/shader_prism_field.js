import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_prism_field"), name: "Prism Field", description: "Audio-reactive radial prism field." };
export const gpu = gpuFor("shader_prism_field");
export const prewarm = { priority: 100, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_prism_field", x, y, t, params); }
