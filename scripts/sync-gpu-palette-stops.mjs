import fs from "node:fs";
import { PALETTE_STOPS, PALETTE_DEFAULT_LIFT, PALETTE_LIFT_EXPONENTS, BUILTIN_PALETTES } from "../public/palette_engine.js";

const rendererPath = new URL("../public/gpu_renderer.js", import.meta.url);
const source = fs.readFileSync(rendererPath, "utf8");
const generated = BUILTIN_PALETTES.map((name, index) => {
  const stops = PALETTE_STOPS[name];
  if (!stops || (stops.length !== 5 && stops.length !== 6)) throw new Error(`expected five or six stops for ${name}`);
  const args = stops.map(stop => `vec4(${stop.map((value, part) => part === 0 ? value : (value / 255).toFixed(6)).join(", ")})`);
  return `      if (id == ${index + 1}) return stops${stops.length}(v, ${args.join(", ")});`;
}).join("\n");
const generatedLift = Object.entries(PALETTE_LIFT_EXPONENTS)
  .map(([name, exponent]) => `      ${name === Object.keys(PALETTE_LIFT_EXPONENTS)[0] ? "if" : "else if"} (palette == ${BUILTIN_PALETTES.indexOf(name) + 1}) lift = ${exponent};`)
  .join("\n");

const start = source.indexOf("      if (id == 1) return ");
const endMarker = "      return sinePalette(v, 1.0, vec3(0.0, 2.0, 4.0));";
const end = source.indexOf(endMarker, start);
if (start < 0 || end < 0) throw new Error("GPU palette block markers not found");

const liftStartMarker = "      // GENERATED_PALETTE_LIFT_START";
const liftEndMarker = "      // GENERATED_PALETTE_LIFT_END";
const defaultStartMarker = "      // GENERATED_PALETTE_DEFAULT_LIFT_START";
const defaultEndMarker = "      // GENERATED_PALETTE_DEFAULT_LIFT_END";
const nextPaletteBlock = source.slice(0, start) + generated + "\n" + source.slice(end);
const defaultStart = nextPaletteBlock.indexOf(defaultStartMarker);
const defaultEnd = nextPaletteBlock.indexOf(defaultEndMarker, defaultStart);
if (defaultStart < 0 || defaultEnd < 0) throw new Error("GPU default palette lift markers not found");
const withDefaultLift = nextPaletteBlock.slice(0, defaultStart)
  + defaultStartMarker + `\n      float lift = ${PALETTE_DEFAULT_LIFT};\n`
  + defaultEndMarker + nextPaletteBlock.slice(defaultEnd + defaultEndMarker.length);
const liftStart = withDefaultLift.indexOf(liftStartMarker);
const liftEnd = withDefaultLift.indexOf(liftEndMarker, liftStart);
if (liftStart < 0 || liftEnd < 0) throw new Error("GPU palette lift markers not found");
const next = withDefaultLift.slice(0, liftStart) + liftStartMarker + "\n" + generatedLift + "\n" + withDefaultLift.slice(liftEnd);
if (next === source) throw new Error("GPU palette block was not changed");
fs.writeFileSync(rendererPath, next);
const stopCounts = [...new Set(BUILTIN_PALETTES.map(name => PALETTE_STOPS[name].length))].sort((a, b) => a - b).join("/");
console.log(`GPU palette stops synchronized: ${BUILTIN_PALETTES.length} palettes × ${stopCounts} stops`);
