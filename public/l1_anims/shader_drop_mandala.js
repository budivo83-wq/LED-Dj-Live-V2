import { gpuFor, metaFor, renderByName } from '../shader_anim_engine.js';
export const meta = { ...metaFor('shader_drop_mandala'), name: 'Drop Mandala', description: 'drop and downbeat radial mandala' };
export const gpu = gpuFor('shader_drop_mandala');
export const prewarm = { priority: 51, samplePoints: 96, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, p) { return renderByName('shader_drop_mandala', x, y, t, p); }
