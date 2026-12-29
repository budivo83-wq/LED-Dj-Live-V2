import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_echo_archipelago"), name: "Echo Archipelago", description: "Floating audio islands with cascading harmonic echoes." };
export const gpu = gpuFor("shader_echo_archipelago");
export const prewarm = { priority: 68, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_echo_archipelago", x, y, t, params); }
