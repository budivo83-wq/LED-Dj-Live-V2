import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_percussion_orchard"), name: "Percussion Orchard", description: "Moving impact nodes arranged as a rhythmic living field." };
export const gpu = gpuFor("shader_percussion_orchard");
export const prewarm = { priority: 70, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_percussion_orchard", x, y, t, params); }
