import { gpuFor, metaFor, renderByName } from '../shader_anim_engine.js';
export const meta = { ...metaFor('shader_spectral_orbit'), name: 'Spectral Orbit', description: 'orbiting spectral rings with air detail' };
export const gpu = gpuFor('shader_spectral_orbit');
export const prewarm = { priority: 54, samplePoints: 96, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, p) { return renderByName('shader_spectral_orbit', x, y, t, p); }
