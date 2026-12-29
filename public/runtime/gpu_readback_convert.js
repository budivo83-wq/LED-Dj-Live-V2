export function convertRgbaToRgb(rgba, width, height) {
  const expectedLength = width * height * 4;
  if (!(rgba instanceof Uint8Array) || rgba.length !== expectedLength) {
    throw new RangeError("GPU readback RGBA buffer has an invalid size");
  }
  const rgb = new Uint8Array(width * height * 3);
  for (let sourceRow = height - 1, targetRow = 0; sourceRow >= 0; sourceRow -= 1, targetRow += 1) {
    let source = sourceRow * width * 4;
    let target = targetRow * width * 3;
    const sourceEnd = source + width * 4;
    for (; source < sourceEnd; source += 4, target += 3) {
      rgb[target] = rgba[source];
      rgb[target + 1] = rgba[source + 1];
      rgb[target + 2] = rgba[source + 2];
    }
  }
  return rgb;
}
