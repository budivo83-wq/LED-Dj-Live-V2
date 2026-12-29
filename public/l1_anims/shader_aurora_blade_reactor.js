import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_aurora_blade_reactor"), name: "Aurora Blade Reactor", description: "Six-layer rotating blade reactor with treble corona, rings and onset flares." };
export const gpu = gpuFor("shader_aurora_blade_reactor");
export const prewarm = { priority: 98, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_aurora_blade_reactor", x, y, t, params); }
