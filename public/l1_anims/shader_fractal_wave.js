import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_fractal_wave"), name: "Fractal Wave", description: "Recursive mirrored wave field with groove-aware geometry and beat expansion." };
export const gpu = gpuFor("shader_fractal_wave");
export const prewarm = { priority: 84, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_fractal_wave", x, y, t, params); }
