import { gpuFor, metaFor, renderByName } from '../shader_anim_engine.js';
export const meta = { ...metaFor('shader_bass_lattice'), name: 'Bass Lattice', description: 'low-frequency pressure lattice' };
export const gpu = gpuFor('shader_bass_lattice');
export const prewarm = { priority: 55, samplePoints: 96, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, p) { return renderByName('shader_bass_lattice', x, y, t, p); }
