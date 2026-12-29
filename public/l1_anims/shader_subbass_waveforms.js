import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_subbass_waveforms"), name: "Subbass Waveforms", description: "Low-end wave bands breathing with bass and kick." };
export const gpu = gpuFor("shader_subbass_waveforms");
export const prewarm = { priority: 72, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_subbass_waveforms", x, y, t, params); }
