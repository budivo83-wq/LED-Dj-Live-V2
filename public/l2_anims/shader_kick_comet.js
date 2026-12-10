import { gpuFor, metaFor, renderByName } from '../shader_anim_engine.js';
export const meta = { ...metaFor('shader_kick_comet'), name: 'Kick Comet', description: 'kick-triggered comet trails' };
export const gpu = gpuFor('shader_kick_comet');
export const prewarm = { priority: 53, samplePoints: 96, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, p) { return renderByName('shader_kick_comet', x, y, t, p); }
