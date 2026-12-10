export function primeGpuReadback(renderer, scene) {
  if (!renderer?.drawShaderScene || !renderer?.readFrame || !scene) return false;
  if (renderer.drawShaderScene(scene) === false) return false;
  const frame = renderer.readFrame();
  return frame instanceof Uint8Array && frame.byteLength > 0;
}

export function createGpuReadbackStabilizer(renderer) {
  let primedScene = null;

  return {
    prime(scene) {
      if (scene && scene === primedScene) return false;
      const primed = primeGpuReadback(renderer, scene);
      if (primed) primedScene = scene;
      return primed;
    },
    reset() {
      primedScene = null;
    }
  };
}
