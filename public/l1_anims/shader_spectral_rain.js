import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_spectral_rain"), name: "Spectral Rain", description: "Layered falling frequency streams with flux-driven density and luminous tails." };
export const gpu = gpuFor("shader_spectral_rain");
export const prewarm = { priority: 76, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_spectral_rain", x, y, t, params); }
