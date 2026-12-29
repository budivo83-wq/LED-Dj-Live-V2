import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_melodic_orbital_score"), name: "Melodic Orbital Score", description: "Orbiting note-like particles shaped by bar phase and mid energy." };
export const gpu = gpuFor("shader_melodic_orbital_score");
export const prewarm = { priority: 68, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_melodic_orbital_score", x, y, t, params); }
