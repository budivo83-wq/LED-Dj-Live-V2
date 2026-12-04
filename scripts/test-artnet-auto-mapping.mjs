import assert from 'node:assert/strict';
import { createDefaultMappingV2, compileArtNetPatchFromMappingV2 } from '../public/runtime/mapping_v2.js';

const mapping = createDefaultMappingV2({ count: 2, pixelsPerStrip: 300 });
mapping.segments = mapping.segments.map((segment) => ({
  ...segment,
  physical: { ...segment.physical, output: 'artnet', outputIp: '127.0.0.1', universe: 0, startAddress: 0, universeSize: 170, routeSegments: [] }
}));
const patch = compileArtNetPatchFromMappingV2(mapping);
assert.deepEqual(patch.routes.map((route) => [route.stripIndex, route.universe, route.startAddress, route.pixelCount]), [
  [0, 0, 0, 170], [0, 1, 0, 130], [1, 1, 0, 170], [1, 2, 0, 130]
]);
assert.equal(patch.routeCount, 4);
console.log('ARTNET_AUTO_MAPPING: PASS');
