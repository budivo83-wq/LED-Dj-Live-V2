import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_beatforge_megastructure"), name: "Beatforge Megastructure", description: "Perspective megastructure with bass towers, moving rails and beat-synced horizon shocks." };
export const gpu = gpuFor("shader_beatforge_megastructure");
export const prewarm = { priority: 94, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_beatforge_megastructure", x, y, t, params); }
