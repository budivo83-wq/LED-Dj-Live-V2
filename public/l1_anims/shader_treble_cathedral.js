import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_treble_cathedral"), name: "Treble Cathedral", description: "Bright harmonic arches and columns driven by treble and air." };
export const gpu = gpuFor("shader_treble_cathedral");
export const prewarm = { priority: 69, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_treble_cathedral", x, y, t, params); }
