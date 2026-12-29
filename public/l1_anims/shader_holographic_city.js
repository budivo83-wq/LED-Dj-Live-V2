import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_holographic_city"), name: "Holographic City", description: "Perspective hologram grid with reactive skyline, energy horizon and impact signals." };
export const gpu = gpuFor("shader_holographic_city");
export const prewarm = { priority: 82, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_holographic_city", x, y, t, params); }
