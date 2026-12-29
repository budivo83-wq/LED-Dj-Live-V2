import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_rhythm_mosaic"), name: "Rhythm Mosaic", description: "Beat-pulsed tile field with evolving cells, borders and onset accents." };
export const gpu = gpuFor("shader_rhythm_mosaic");
export const prewarm = { priority: 74, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_rhythm_mosaic", x, y, t, params); }
