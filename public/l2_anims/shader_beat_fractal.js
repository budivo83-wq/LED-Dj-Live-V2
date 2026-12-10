import { gpuFor, metaFor, renderByName } from '../shader_anim_engine.js';
export const meta = { ...metaFor('shader_beat_fractal'), name: 'Beat Fractal', description: 'folded fractal field with impact pulses' };
export const gpu = gpuFor('shader_beat_fractal');
export const prewarm = { priority: 56, samplePoints: 96, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, p) { return renderByName('shader_beat_fractal', x, y, t, p); }
