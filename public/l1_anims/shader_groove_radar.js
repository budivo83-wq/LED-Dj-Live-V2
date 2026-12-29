import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_groove_radar"), name: "Groove Radar", description: "Rotating beat and bar sweep with mid and groove energy." };
export const gpu = gpuFor("shader_groove_radar");
export const prewarm = { priority: 70, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_groove_radar", x, y, t, params); }
