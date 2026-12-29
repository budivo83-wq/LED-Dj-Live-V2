import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_quantum_bloom"), name: "Quantum Bloom", description: "Nested audio-reactive shells with onset rays and bar-synchronized expansion." };
export const gpu = gpuFor("shader_quantum_bloom");
export const prewarm = { priority: 72, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_quantum_bloom", x, y, t, params); }
