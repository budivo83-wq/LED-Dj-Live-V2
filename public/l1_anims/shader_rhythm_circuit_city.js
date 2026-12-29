import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_rhythm_circuit_city"), name: "Rhythm Circuit City", description: "Perspective circuit skyline with beat-synchronised rails and towers." };
export const gpu = gpuFor("shader_rhythm_circuit_city");
export const prewarm = { priority: 62, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_rhythm_circuit_city", x, y, t, params); }
