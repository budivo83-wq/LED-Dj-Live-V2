import { createGpuReadbackStabilizer } from "./gpu_readback_stabilizer.js";

export function createGpuPrewarmReadbackBridge(renderers = []) {
  const uniqueRenderers = renderers.filter(Boolean)
    .filter((renderer, index, list) => list.indexOf(renderer) === index);
  const stabilizers = uniqueRenderers.map((renderer) => createGpuReadbackStabilizer(renderer));

  return {
    warm(scene) {
      let warmed = false;
      for (let index = 0; index < uniqueRenderers.length; index += 1) {
        const renderer = uniqueRenderers[index];
        if (renderer.warmupShaderScene?.(scene) !== true) continue;
        stabilizers[index].prime(scene);
        warmed = true;
      }
      return warmed;
    },
    reset() {
      for (const stabilizer of stabilizers) stabilizer.reset();
    }
  };
}
