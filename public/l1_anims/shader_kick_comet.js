import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_kick_comet"), name: "Kick Comet", description: "Moving impact head and luminous trail for kick and onset accents." };
export const gpu = gpuFor("shader_kick_comet");
export const prewarm = { priority: 78, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_kick_comet", x, y, t, params); }
