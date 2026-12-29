import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_ambient_moire_tide"), name: "Ambient Moire Tide", description: "Slow moire currents for intros, pads and atmospheric passages." };
export const gpu = gpuFor("shader_ambient_moire_tide");
export const prewarm = { priority: 48, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_ambient_moire_tide", x, y, t, params); }
