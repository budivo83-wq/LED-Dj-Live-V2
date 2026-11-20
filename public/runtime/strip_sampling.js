// LED centres fall halfway between shader samples when the two lengths
// have opposite parity. Rounding the origin would move the symmetry axis.
export function centeredStripStart(width, length) {
  return (width - length) / 2;
}

export function sampleStripChannel(frame, rowByte, width, x, channel) {
  const left = Math.floor(x);
  const offset = rowByte + left * 3 + channel;
  const a = left >= 0 && left < width ? frame[offset] || 0 : 0;
  if (left === x) return a;
  const b = left + 1 >= 0 && left + 1 < width ? frame[offset + 3] || 0 : 0;
  return (a + b + 1) >> 1;
}
