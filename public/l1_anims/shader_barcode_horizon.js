import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_barcode_horizon"), name: "Barcode Horizon", description: "A scanning rhythmic horizon of shifting audio bars." };
export const gpu = gpuFor("shader_barcode_horizon");
export const prewarm = { priority: 62, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_barcode_horizon", x, y, t, params); }
