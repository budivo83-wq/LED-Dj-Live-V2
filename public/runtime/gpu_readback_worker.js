import { convertRgbaToRgb } from "./gpu_readback_convert.js";

self.onmessage = (event) => {
  const data = event?.data || {};
  if (data.type !== "convert" || !(data.rgbaBuffer instanceof ArrayBuffer)) return;
  const rgba = new Uint8Array(data.rgbaBuffer);
  try {
    const rgb = convertRgbaToRgb(rgba, Number(data.width), Number(data.height));
    self.postMessage({
      type: "frame",
      generation: data.generation,
      sequence: data.sequence,
      rgbaBuffer: rgba.buffer,
      rgbBuffer: rgb.buffer
    }, [rgba.buffer, rgb.buffer]);
  } catch (error) {
    self.postMessage({
      type: "error",
      generation: data.generation,
      sequence: data.sequence,
      message: error?.message || String(error),
      rgbaBuffer: rgba.buffer
    }, [rgba.buffer]);
  }
};
