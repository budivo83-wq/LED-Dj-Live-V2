import { gpuFor, metaFor, renderByName } from '../shader_anim_engine.js';
export const meta = { ...metaFor('shader_groove_wormhole'), name: 'Groove Wormhole', description: 'groove-warped wormhole field' };
export const gpu = gpuFor('shader_groove_wormhole');
export const prewarm = { priority: 49, samplePoints: 96, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, p) { return renderByName('shader_groove_wormhole', x, y, t, p); }
