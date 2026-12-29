import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_syncopated_prism"), name: "Syncopated Prism", description: "Angular bands locking to beat and syncopated kick pulses." };
export const gpu = gpuFor("shader_syncopated_prism");
export const prewarm = { priority: 74, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_syncopated_prism", x, y, t, params); }
