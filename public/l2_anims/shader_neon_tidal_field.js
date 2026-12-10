import { gpuFor, metaFor, renderByName } from '../shader_anim_engine.js';
export const meta = { ...metaFor('shader_neon_tidal_field'), name: 'Neon Tidal Field', description: 'audio-reactive neon wave field' };
export const gpu = gpuFor('shader_neon_tidal_field');
export const prewarm = { priority: 58, samplePoints: 96, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, p) { return renderByName('shader_neon_tidal_field', x, y, t, p); }
