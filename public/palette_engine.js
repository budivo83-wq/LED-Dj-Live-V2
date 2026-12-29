const clamp = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

// Built-in palettes are authored for LED colour rather than display-linear
// values. Keep their black/white endpoints intact, but lift the compressed
// lower mids so normal animation values do not disappear into black.
// Exponent > 1 opens the middle tones; values below 1 would darken them.
const PALETTE_LIFT = 1.04;
export const PALETTE_DEFAULT_LIFT = PALETTE_LIFT;
// Dark palettes retain their character at the endpoints, but need a little
// more lower-mid lift on LED hardware where deep colors disappear early.
const DARK_PALETTE_LIFT = Object.freeze({
  deep_space: 1.08,
  ultraviolet: 1.04,
  midnight_rave: 1.08,
  infrared: 1.04,
  signal_red: 1.04,
  violet_storm: 0.98
});
export const PALETTE_LIFT_EXPONENTS = DARK_PALETTE_LIFT;
const paletteLiftExponent = name => DARK_PALETTE_LIFT[String(name || '').replace(/\.js$/i, '').toLowerCase()] || PALETTE_LIFT;
const liftPaletteChannel = (value, exponent = PALETTE_LIFT) => (1 - Math.pow(1 - clamp(value / 255), exponent)) * 255;
const liftPaletteColor = (color, exponent = PALETTE_LIFT) => color.map(value => liftPaletteChannel(value, exponent));

const STOPS = Object.freeze({
  aurora_voltage: [[0, 4, 12, 36], [.25, 0, 180, 190], [.55, 40, 255, 210], [.8, 255, 70, 180], [1, 255, 245, 180]],
  velvet_circuit: [[0, 10, 0, 22], [.3, 110, 0, 150], [.55, 255, 15, 110], [.78, 20, 255, 190], [1, 230, 255, 245]],
  lunar_coral: [[0, 3, 8, 24], [.3, 34, 86, 165], [.56, 160, 80, 255], [.78, 255, 75, 135], [1, 255, 235, 210]],
  acid_mandala: [[0, 2, 20, 12], [.28, 90, 0, 255], [.52, 0, 255, 90], [.75, 240, 255, 0], [1, 255, 255, 190]],
  desert_neon: [[0, 16, 8, 32], [.28, 185, 35, 40], [.56, 255, 100, 25], [.78, 250, 210, 80], [1, 80, 220, 255]],
  deep_space: [[0, 0, 2, 18], [.3, 10, 18, 105], [.55, 40, 25, 210], [.76, 125, 35, 255], [1, 235, 150, 255]],
  rose_circuit: [[0, 9, 18, 40], [.3, 120, 20, 110], [.58, 255, 40, 120], [.78, 255, 145, 210], [1, 255, 245, 240]],
  plasma_forest: [[0, 0, 12, 26], [.3, 0, 110, 90], [.55, 0, 255, 120], [.78, 170, 255, 40], [1, 255, 250, 120]],
  chrome_sunset: [[0, 8, 24, 55], [.27, 40, 145, 230], [.52, 255, 55, 90], [.75, 255, 170, 60], [1, 255, 255, 220]],
  midnight_rave: [[0, 0, 0, 18], [.28, 20, 0, 120], [.52, 100, 0, 255], [.74, 0, 180, 255], [1, 255, 40, 220]]
  ,abyss_cyan: [[0, 0, 4, 18], [.25, 0, 35, 95], [.5, 0, 180, 220], [.76, 80, 255, 255], [1, 220, 255, 255]]
  ,ember_violet: [[0, 8, 4, 22], [.25, 120, 10, 30], [.5, 255, 45, 28], [.75, 235, 40, 180], [1, 255, 210, 255]]
  ,royal_gold: [[0, 5, 2, 20], [.28, 35, 10, 90], [.52, 70, 25, 220], [.78, 210, 110, 255], [1, 255, 245, 180]]
  ,tropical_punch: [[0, 0, 35, 28], [.25, 0, 160, 120], [.5, 0, 255, 180], [.73, 255, 235, 0], [1, 255, 55, 100]]
  ,sakura_night: [[0, 2, 18, 30], [.3, 35, 10, 120], [.55, 175, 25, 220], [.78, 255, 105, 185], [1, 255, 225, 245]]
  ,electric_cyan: [[0, 0, 12, 24], [.3, 0, 100, 150], [.55, 0, 235, 255], [.8, 100, 255, 255], [1, 235, 255, 255]]
  ,lava_gold: [[0, 5, 0, 18], [.25, 105, 0, 12], [.5, 245, 25, 10], [.74, 255, 145, 18], [1, 255, 255, 140]]
  ,mint_purple: [[0, 5, 18, 35], [.28, 35, 0, 120], [.52, 155, 0, 210], [.76, 30, 255, 190], [1, 205, 255, 235]]
  ,cobalt_rose: [[0, 3, 25, 28], [.28, 15, 70, 175], [.53, 35, 145, 255], [.77, 220, 35, 150], [1, 255, 200, 220]]
  ,neon_citrus: [[0, 5, 15, 22], [.26, 40, 100, 210], [.5, 0, 245, 155], [.73, 195, 255, 0], [1, 255, 255, 185]]
  ,blue_hour: [[0, 2, 8, 18], [.3, 8, 30, 100], [.55, 25, 90, 205], [.78, 120, 165, 255], [1, 225, 240, 255]]
  ,coral_reef: [[0, 0, 18, 26], [.28, 0, 105, 125], [.52, 0, 220, 180], [.76, 255, 90, 95], [1, 255, 235, 165]]
  ,emerald_amber: [[0, 8, 4, 20], [.27, 0, 80, 50], [.53, 0, 220, 110], [.77, 175, 255, 40], [1, 255, 220, 90]]
  ,infrared: [[0, 8, 0, 0], [.28, 70, 0, 0], [.52, 210, 0, 0], [.76, 255, 45, 0], [1, 255, 205, 80]]
  ,violet_storm: [[0, 0, 18, 30], [.26, 40, 0, 125], [.5, 130, 0, 245], [.74, 40, 90, 255], [1, 210, 190, 255]]
  ,candy_synth: [[0, 15, 30, 40], [.25, 20, 180, 170], [.5, 255, 70, 185], [.75, 255, 100, 220], [1, 255, 235, 255]]
  ,white_ice: [[0, 0, 5, 20], [.28, 10, 50, 100], [.55, 80, 155, 220], [.78, 190, 235, 255], [1, 255, 255, 255]]
  ,jungle_pulse: [[0, 2, 4, 15], [.25, 0, 55, 45], [.5, 0, 170, 55], [.76, 100, 255, 25], [1, 225, 255, 100]]
  ,ocean_depth: [[0, 0, 2, 8], [.3, 0, 18, 55], [.55, 0, 80, 150], [.78, 0, 195, 230], [1, 150, 255, 255]]
  ,ultraviolet: [[0, 0, 5, 20], [.25, 25, 0, 110], [.5, 105, 0, 255], [.76, 220, 0, 245], [1, 255, 155, 255]]
  ,mono_silver: [[0, 0, 0, 8], [.25, 28, 35, 48], [.5, 90, 100, 120], [.76, 190, 200, 210], [1, 255, 255, 255]]
  ,rgb_spectrum: [[0, 255, 0, 0], [.25, 255, 80, 0], [.5, 0, 255, 0], [.75, 0, 80, 255], [1, 255, 0, 180]]
  ,copper_blue: [[0, 4, 12, 25], [.28, 35, 35, 110], [.52, 190, 70, 25], [.76, 255, 160, 55], [1, 180, 240, 255]]
  ,frosted_lilac: [[0, 8, 8, 24], [.3, 60, 25, 105], [.55, 150, 100, 210], [.78, 225, 185, 255], [1, 255, 245, 255]]
  ,toxic_sunset: [[0, 12, 2, 18], [.25, 120, 0, 75], [.5, 255, 20, 30], [.75, 140, 255, 0], [1, 235, 255, 120]]
  ,signal_red: [[0, 5, 0, 10], [.3, 70, 0, 15], [.55, 220, 0, 18], [.8, 255, 55, 35], [1, 255, 220, 180]]
  ,deep_teal: [[0, 0, 8, 16], [.3, 0, 50, 75], [.55, 0, 155, 145], [.78, 35, 230, 205], [1, 210, 255, 245]]
  ,rose_gold: [[0, 10, 6, 24], [.28, 70, 12, 80], [.52, 210, 45, 100], [.76, 255, 150, 125], [1, 255, 240, 210]]
  ,solar_flare: [[0, 15, 0, 10], [.24, 155, 5, 0], [.5, 255, 45, 0], [.75, 255, 175, 20], [1, 255, 255, 160]]
  ,arctic_laser: [[0, 2, 12, 28], [.28, 0, 120, 180], [.52, 30, 255, 255], [.76, 180, 255, 255], [1, 255, 255, 255]]
  ,forest_fire: [[0, 2, 5, 12], [.28, 0, 80, 20], [.52, 80, 160, 0], [.76, 255, 75, 0], [1, 255, 230, 100]]
  ,electric_pink: [[0, 12, 0, 24], [.27, 90, 0, 120], [.52, 255, 0, 175], [.76, 255, 70, 220], [1, 255, 230, 255]]
  ,rainbow_rave: [[0, 255, 0, 0], [.2, 255, 140, 0], [.4, 255, 255, 0], [.6, 0, 255, 80], [.8, 0, 130, 255], [1, 190, 0, 255]]
  ,ice: [[0, 0, 5, 22], [.28, 5, 55, 145], [.55, 70, 165, 255], [.78, 185, 235, 255], [1, 255, 255, 255]]
});

export const PALETTE_STOPS = STOPS;

export const BUILTIN_PALETTES = Object.freeze(Object.keys(STOPS));

export function colorByName(name, value) {
  const key = String(name || '').replace(/\.js$/i, '').toLowerCase();
  const v = clamp(value);
  const stops = STOPS[key] || STOPS.aurora_voltage;
  for (let index = 1; index < stops.length; index += 1) {
    if (v <= stops[index][0]) {
      const a = stops[index - 1]; const b = stops[index];
      const t = (v - a[0]) / (b[0] - a[0] || 1);
      return liftPaletteColor([
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
        a[3] + (b[3] - a[3]) * t
      ], paletteLiftExponent(key));
    }
  }
  const last = stops[stops.length - 1];
  return liftPaletteColor([last[1], last[2], last[3]], paletteLiftExponent(key));
}

// Diagnostic-only palette metrics. These deliberately sample the public
// colorByName() path so the audit sees the same interpolation and authored
// lower-mid lift that the renderer uses, without changing render output.
export function analyzePalette(name, sampleCount = 33) {
  const count = Math.max(3, Math.floor(Number(sampleCount) || 33));
  const samples = [];
  let sumLuma = 0;
  let minLuma = Infinity;
  let maxLuma = -Infinity;
  let darkSamples = 0;
  let adjacentContrast = 0;
  let previous = null;
  for (let index = 0; index < count; index += 1) {
    const color = colorByName(name, index / (count - 1));
    const normalized = color.map(channel => clamp(channel / 255));
    const luma = normalized[0] * 0.2126 + normalized[1] * 0.7152 + normalized[2] * 0.0722;
    samples.push({ value: index / (count - 1), rgb: color.map(channel => Math.round(channel)), luma });
    sumLuma += luma;
    minLuma = Math.min(minLuma, luma);
    maxLuma = Math.max(maxLuma, luma);
    if (luma < 0.12) darkSamples += 1;
    if (previous) {
      adjacentContrast += Math.abs(normalized[0] - previous[0])
        + Math.abs(normalized[1] - previous[1])
        + Math.abs(normalized[2] - previous[2]);
    }
    previous = normalized;
  }
  return {
    name: String(name || '').replace(/\.js$/i, '').toLowerCase(),
    sampleCount: count,
    averageLuma: sumLuma / count,
    minLuma,
    maxLuma,
    darkSampleRatio: darkSamples / count,
    adjacentContrast: adjacentContrast / Math.max(1, count - 1),
    samples
  };
}
