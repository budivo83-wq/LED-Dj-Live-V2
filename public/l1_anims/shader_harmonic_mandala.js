import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_harmonic_mandala"), name: "Harmonic Mandala", description: "Layered harmonic petals and resonant rings for melodic sections." };
export const gpu = gpuFor("shader_harmonic_mandala");
export const prewarm = { priority: 72, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_harmonic_mandala", x, y, t, params); }
