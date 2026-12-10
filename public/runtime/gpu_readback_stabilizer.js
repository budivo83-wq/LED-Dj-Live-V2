export function primeGpuReadback(renderer, scene) {
  if (!renderer?.drawShaderScene || !renderer?.readFrame || !scene) return false;
  if (renderer.drawShaderScene(scene) === false) return false;
  const frame = renderer.readFrame();
  return frame instanceof Uint8Array && frame.byteLength > 0;
}
