import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_bass_cathedral"), name: "Bass Cathedral", description: "Monumental reactive columns and arches driven by sub-bass, kick and energy." };
export const gpu = gpuFor("shader_bass_cathedral");
export const prewarm = { priority: 78, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_bass_cathedral", x, y, t, params); }
