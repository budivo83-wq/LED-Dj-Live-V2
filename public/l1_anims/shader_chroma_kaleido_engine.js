import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_chroma_kaleido_engine"), name: "Chroma Kaleido Engine", description: "Rotating kaleidoscopic sectors with beat-locked chroma bands." };
export const gpu = gpuFor("shader_chroma_kaleido_engine");
export const prewarm = { priority: 70, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_chroma_kaleido_engine", x, y, t, params); }
