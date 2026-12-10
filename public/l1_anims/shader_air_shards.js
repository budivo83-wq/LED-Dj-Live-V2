import { gpuFor, metaFor, renderByName } from '../shader_anim_engine.js';
export const meta = { ...metaFor('shader_air_shards'), name: 'Air Shards', description: 'high-frequency shard sparks' };
export const gpu = gpuFor('shader_air_shards');
export const prewarm = { priority: 52, samplePoints: 96, warmOnSelect: true, warmNeighbors: true };
export function render(x, y, t, p) { return renderByName('shader_air_shards', x, y, t, p); }
