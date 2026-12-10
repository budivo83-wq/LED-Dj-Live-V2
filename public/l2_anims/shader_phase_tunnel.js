import { gpuFor, metaFor, renderByName } from '../shader_anim_engine.js';
export const meta = { ...metaFor('shader_phase_tunnel'), name: 'Phase Tunnel', description: 'beat-phase tunnel with continuous motion' };
export const gpu = gpuFor('shader_phase_tunnel');
export const prewarm = { priority: 50, samplePoints: 96, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, p) { return renderByName('shader_phase_tunnel', x, y, t, p); }
