import { gpuFor, metaFor, renderByName } from '../shader_anim_engine.js';
export const meta = { ...metaFor('shader_rhythm_ribbons'), name: 'Rhythm Ribbons', description: 'flowing ribbons driven by groove and bar phase' };
export const gpu = gpuFor('shader_rhythm_ribbons');
export const prewarm = { priority: 57, samplePoints: 96, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, p) { return renderByName('shader_rhythm_ribbons', x, y, t, p); }
