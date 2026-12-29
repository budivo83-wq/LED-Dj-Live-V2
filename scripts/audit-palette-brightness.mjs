import { analyzePalette, BUILTIN_PALETTES } from "../public/palette_engine.js";

const rows = BUILTIN_PALETTES.map(name => analyzePalette(name));
const byAverage = [...rows].sort((a, b) => a.averageLuma - b.averageLuma);
const byDarkRatio = [...rows].sort((a, b) => b.darkSampleRatio - a.darkSampleRatio);

console.log(`Palette brightness audit: ${rows.length} palettes, ${rows[0]?.sampleCount || 0} samples each`);
console.log("darkest by average luma:");
for (const row of byAverage.slice(0, 8)) {
  console.log(`  ${row.name.padEnd(20)} avg=${row.averageLuma.toFixed(3)} min=${row.minLuma.toFixed(3)} max=${row.maxLuma.toFixed(3)} dark=${(row.darkSampleRatio * 100).toFixed(0)}% contrast=${row.adjacentContrast.toFixed(3)}`);
}
console.log("highest dark-sample ratio:");
for (const row of byDarkRatio.slice(0, 5)) {
  console.log(`  ${row.name.padEnd(20)} avg=${row.averageLuma.toFixed(3)} dark=${(row.darkSampleRatio * 100).toFixed(0)}%`);
}

for (const row of rows) {
  if (![row.averageLuma, row.minLuma, row.maxLuma, row.darkSampleRatio, row.adjacentContrast].every(Number.isFinite)) {
    throw new Error(`non-finite palette metrics: ${row.name}`);
  }
  if (row.minLuma < -Number.EPSILON || row.maxLuma > 1 + Number.EPSILON) {
    throw new Error(`palette metric outside range: ${row.name}`);
  }
}

console.log("Palette brightness audit: PASS");
