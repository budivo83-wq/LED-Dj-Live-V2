import { gpuFor, metaFor, renderByName } from "../shader_anim_engine.js";
export const meta = { ...metaFor("shader_quantum_shatterwave"), name: "Quantum Shatterwave", description: "Exploding shard lattice with nested radial waves, impact energy and crystalline breakup." };
export const gpu = gpuFor("shader_quantum_shatterwave");
export const prewarm = { priority: 97, samplePoints: 64, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, params) { return renderByName("shader_quantum_shatterwave", x, y, t, params); }
