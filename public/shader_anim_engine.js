// Canonical GPU animation catalog. Add a module in l1_anims and an entry here
// to make it available to both layers, the gallery, preload and transitions.
const PARAMS = ["Scale", "Speed", "Shape", "Intensity"];
const clamp01 = (value) => Math.max(0, Math.min(1, Number(value) || 0));
const slug = (name) => String(name || "").replace(/\.js$/i, "").toLowerCase();

const GPU_ANIMS = Object.freeze({
  shader_prism_field: { functionName: "gpuShaderPrismField", code: `
    float gpuShaderPrismField(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float bass = audioBass();
      float rings = 0.5 + 0.5 * sin(r * (18.0 + p.x * 42.0 + bass * 18.0) - t * (0.25 + p.y * 2.4));
      float facets = 0.5 + 0.5 * cos(a * (4.0 + p.z * 14.0) + t * 0.4);
      return clamp(rings * (0.2 + facets * 0.55) + exp(-r * (3.0 + p.w * 8.0)) * (0.25 + bass * 0.9), 0.0, 1.0);
    }
  `},
  shader_pulse_grid: { functionName: "gpuShaderPulseGrid", code: `
    float gpuShaderPulseGrid(vec2 uv, float t, vec4 p) {
      float kick = max(audioKick(), audioBeat());
      float sx = abs(sin(uv.x * (12.0 + p.x * 54.0) + t * (0.2 + p.y * 1.8)));
      float sy = abs(sin(uv.y * (10.0 + p.z * 42.0) - t * (0.15 + p.y * 1.2)));
      float pulse = pow(max(kick, audioImpact()), 2.0 + p.w * 7.0);
      return clamp((1.0 - min(sx, sy)) * (0.18 + p.w * 0.35) + pulse * 0.7, 0.0, 1.0);
    }
  `},
  shader_orbit_bloom: { functionName: "gpuShaderOrbitBloom", code: `
    float gpuShaderOrbitBloom(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float value = 0.0; float phase = t * (0.18 + p.y * 1.6) + audioBarPhase() * 6.2831;
      for (int i = 1; i < 7; i++) { float fi = float(i); float a = phase * (1.0 + mod(fi, 3.0) * 0.16) + fi * 1.9; vec2 c = vec2(cos(a), sin(a * (1.1 + p.z * 0.5))) * (0.1 + p.x * 0.28); value += exp(-length(q - c) * (18.0 + p.w * 28.0)) / fi; }
      return clamp(value * (0.22 + p.w * 0.7 + audioGroove() * 0.35 + audioImpact() * 0.5), 0.0, 1.0);
    }
  `},
  shader_liquid_ribbons: { functionName: "gpuShaderLiquidRibbons", code: `
    float gpuShaderLiquidRibbons(vec2 uv, float t, vec4 p) {
      float phase = t * (0.12 + p.y * 1.4) + audioBeatPhase() * 2.0; float mid = audioMid() + audioTreble() * 0.35;
      float wave = sin(uv.y * (9.0 + p.x * 30.0) + sin(uv.x * 5.0 + phase) * (1.0 + p.z * 5.0) - phase * 1.6);
      float shimmer = 0.5 + 0.5 * sin(uv.x * (20.0 + p.w * 48.0) + phase * 2.4);
      return clamp(0.28 + wave * (0.2 + p.w * 0.22 + mid * 0.2) + shimmer * (0.18 + mid * 0.3), 0.0, 1.0);
    }
  `},
  shader_stellar_gate: { functionName: "gpuShaderStellarGate", code: `
    float gpuShaderStellarGate(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float air = audioAir() + audioFlux() * 0.4 + audioOnset() * 0.3;
      float spokes = pow(max(0.0, cos(a * (5.0 + p.z * 18.0) + t * (0.1 + p.y))), 8.0 + p.w * 12.0);
      float gate = 0.5 + 0.5 * sin(1.0 / (r + 0.04) * (1.0 + p.x * 2.0) - t * (0.3 + p.y * 2.0));
      return clamp(spokes * (0.25 + air * 0.8) + gate * exp(-r * (2.0 + p.w * 5.0)) * 0.45, 0.0, 1.0);
    }
  `},
  shader_nebula_rift: { functionName: "gpuShaderNebulaRift", code: `
    float gpuShaderNebulaRift(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float bass = audioBass(); float energy = audioEnergy();
      float twist = sin(q.y * (5.0 + p.z * 12.0) + t * (0.2 + p.y * 1.6)) * (0.06 + p.x * 0.12 + bass * 0.08);
      q.x += twist; q.y += cos(q.x * 7.0 - t * 0.35) * (0.03 + p.z * 0.08);
      float value = 0.0;
      for (int i = 1; i < 6; i++) { float fi = float(i); float scale = 5.0 + fi * 4.0 + p.x * 18.0; float cloud = 0.5 + 0.5 * sin(q.x * scale + sin(q.y * (scale + 3.0) + t * (0.2 + fi * 0.08)) + t * fi * 0.13); value += cloud * exp(-length(q) * (1.3 + fi * 0.35)) / fi; }
      float core = exp(-length(q) * (7.0 + p.w * 12.0)) * (0.3 + energy * 0.8 + audioOnset() * 0.5);
      return clamp(value * (0.12 + p.w * 0.18) + core, 0.0, 1.0);
    }
  `},
  shader_chromatic_tunnel: { functionName: "gpuShaderChromaticTunnel", code: `
    float gpuShaderChromaticTunnel(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q) + 0.002; float a = atan(q.y, q.x);
      float phase = t * (0.15 + p.y * 1.8) + audioBeatPhase() * 6.2831; float flux = audioFlux() + audioTreble() * 0.45;
      float rings = 0.5 + 0.5 * cos((1.0 / r) * (1.0 + p.x * 3.0) - phase * 2.0 + sin(a * (4.0 + p.z * 12.0)));
      float spokes = pow(max(0.0, 0.5 + 0.5 * cos(a * (6.0 + p.z * 20.0) + phase)), 2.0 + p.w * 8.0);
      float edge = exp(-abs(r - (0.22 + 0.08 * sin(phase))) * (22.0 + p.w * 30.0));
      return clamp(rings * (0.12 + flux * 0.42) + spokes * (0.12 + p.w * 0.4) + edge * (0.2 + audioImpact() * 0.8), 0.0, 1.0);
    }
  `},
  shader_electric_flower: { functionName: "gpuShaderElectricFlower", code: `
    float gpuShaderElectricFlower(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float treble = audioTreble();
      float petals = 5.0 + p.z * 17.0 + audioOnset() * 5.0; float spin = t * (0.18 + p.y * 1.7) + audioBeatPhase() * 6.2831;
      float petalWave = 0.5 + 0.5 * cos(a * petals + sin(spin + a * 2.0) * (1.0 + p.x * 4.0) - spin);
      float bloom = exp(-abs(r - (0.18 + petalWave * (0.12 + p.x * 0.2))) * (18.0 + p.w * 34.0));
      float core = exp(-r * (8.0 + p.w * 16.0)) * (0.2 + audioKick() * 0.9);
      float sparks = 0.5 + 0.5 * sin((r + a * 0.03) * (35.0 + p.w * 50.0) - spin * 3.0);
      return clamp(bloom * (0.2 + treble * 0.8) + core + sparks * treble * 0.12 * p.w, 0.0, 1.0);
    }
  `},
  shader_fractal_wave: { functionName: "gpuShaderFractalWave", code: `
    float gpuShaderFractalWave(vec2 uv, float t, vec4 p) {
      vec2 q = (uv - 0.5) * (1.2 + p.x * 2.8); float phase = t * (0.12 + p.y * 1.5); float value = 0.0;
      float mid = audioMid() + audioGroove() * 0.5; float beat = audioBeat();
      for (int i = 0; i < 5; i++) { float fi = float(i); q = abs(q) - (0.16 + p.z * 0.16 + fi * 0.025); q *= mat2(cos(phase * 0.2 + fi), -sin(phase * 0.2 + fi), sin(phase * 0.2 + fi), cos(phase * 0.2 + fi)); value += exp(-abs(length(q) - (0.08 + fi * 0.035 + beat * 0.08)) * (18.0 + p.w * 22.0)) / (fi + 1.0); }
      return clamp(value * (0.16 + p.w * 0.25 + mid * 0.45), 0.0, 1.0);
    }
  `},
  shader_holographic_city: { functionName: "gpuShaderHolographicCity", code: `
    float gpuShaderHolographicCity(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float perspective = max(0.015, 0.52 - q.y); float horizon = exp(-abs(q.y + 0.08) * (35.0 + p.w * 40.0));
      float gridX = 1.0 - min(1.0, abs(fract((q.x / perspective) * (4.0 + p.x * 12.0)) - 0.5) * (18.0 + p.z * 25.0));
      float gridY = 1.0 - min(1.0, abs(fract((1.0 / perspective + t * (0.08 + p.y * 0.7)) * (2.0 + p.z * 5.0)) - 0.5) * 12.0);
      float towers = 0.5 + 0.5 * sin(q.x * (24.0 + p.x * 40.0) + sin(q.y * 8.0 + t) * 3.0);
      float signal = audioEnergy() * 0.35 + audioImpact() * 0.55 + audioBass() * 0.25;
      return clamp(horizon * (0.35 + signal) + (gridX * gridY) * (0.15 + p.w * 0.42) + towers * horizon * (0.08 + p.z * 0.16), 0.0, 1.0);
    }
  `},
  shader_resonant_kaleidoscope: { functionName: "gpuShaderResonantKaleidoscope", code: `
    float gpuShaderResonantKaleidoscope(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float beat = audioBeat() + audioKick() * 0.7;
      float sectors = 6.0 + p.z * 18.0; a = abs(mod(a + t * (0.08 + p.y), 6.2831 / sectors) - 3.14155 / sectors);
      float mirror = cos(a * sectors) * 0.5 + 0.5; float wave = 0.5 + 0.5 * sin(r * (30.0 + p.x * 60.0) - t * (0.2 + p.y * 2.0) + beat * 5.0);
      float bloom = exp(-r * (3.0 + p.w * 8.0)) * (0.2 + audioEnergy() * 0.7);
      return clamp(mirror * wave * (0.12 + p.w * 0.5) + bloom, 0.0, 1.0);
    }
  `},
  shader_bass_cathedral: { functionName: "gpuShaderBassCathedral", code: `
    float gpuShaderBassCathedral(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float bass = audioBass(); float kick = audioKick(); float columns = 8.0 + p.x * 20.0;
      float col = pow(max(0.0, cos(q.x * columns + sin(t * 0.4) * 0.8)), 8.0 + p.z * 12.0);
      float arch = pow(max(0.0, cos(atan(q.y, q.x) * (3.0 + p.z * 8.0) + t * 0.15)), 4.0);
      float height = smoothstep(-0.45, 0.45, q.y) * (0.3 + bass * 0.9 + kick * 0.5);
      return clamp(col * height * (0.18 + p.w * 0.55) + arch * exp(-length(q) * 4.0) * 0.3, 0.0, 1.0);
    }
  `},
  shader_spectral_rain: { functionName: "gpuShaderSpectralRain", code: `
    float gpuShaderSpectralRain(vec2 uv, float t, vec4 p) {
      float flux = audioFlux() + audioTreble() * 0.4; float speed = 0.25 + p.y * 1.8 + flux;
      float value = 0.0;
      for (int i = 1; i < 8; i++) { float fi = float(i); float x = fract(uv.x * (5.0 + fi * 2.0 + p.x * 12.0) + fi * 0.37) - 0.5; float fall = fract(uv.y * (2.0 + fi * 0.7) + t * speed * (0.4 + fi * 0.08) + fi * 0.19); value += exp(-abs(x) * (55.0 + p.w * 70.0)) * pow(1.0 - fall, 2.0 + p.z * 5.0) / fi; }
      return clamp(value * (0.18 + p.w * 0.55 + flux * 0.35), 0.0, 1.0);
    }
  `},
  shader_rhythm_mosaic: { functionName: "gpuShaderRhythmMosaic", code: `
    float gpuShaderRhythmMosaic(vec2 uv, float t, vec4 p) {
      float cells = 5.0 + p.x * 22.0; vec2 grid = floor(uv * cells) / cells; vec2 local = fract(uv * cells) - 0.5;
      float pulse = audioBeat() + audioOnset() * 0.7 + audioImpact() * 0.5; float phase = t * (0.15 + p.y * 1.4) + grid.x * 4.0 + grid.y * 3.0;
      float tile = exp(-length(local) * (8.0 + p.w * 18.0)) * (0.25 + 0.75 * (0.5 + 0.5 * sin(phase + pulse * 5.0)));
      float border = 1.0 - min(1.0, min(abs(local.x), abs(local.y)) * (10.0 + p.z * 20.0));
      return clamp(tile * (0.15 + p.w * 0.55) + border * pulse * 0.25, 0.0, 1.0);
    }
  `},
  shader_quantum_bloom: { functionName: "gpuShaderQuantumBloom", code: `
    float gpuShaderQuantumBloom(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float onset = audioOnset() + audioImpact() * 0.6;
      float phase = t * (0.1 + p.y * 1.3) + audioBarPhase() * 6.2831; float shells = 0.0;
      for (int i = 1; i < 6; i++) { float fi = float(i); float radius = 0.08 + fi * 0.075 + sin(phase * (0.7 + fi * 0.08)) * (0.01 + p.x * 0.04); shells += exp(-abs(r - radius) * (25.0 + p.w * 40.0)) / fi; }
      float rays = pow(max(0.0, cos(a * (4.0 + p.z * 14.0) + phase)), 5.0 + p.w * 10.0);
      return clamp(shells * (0.16 + p.w * 0.5 + onset * 0.55) + rays * exp(-r * 3.0) * 0.35, 0.0, 1.0);
    }
  `},
  shader_subbass_waveforms: { functionName: "gpuShaderSubbassWaveforms", code: `
    float gpuShaderSubbassWaveforms(vec2 uv, float t, vec4 p) {
      float bass = audioBass(); float kick = audioKick();
      float wave = sin(uv.x * (18.0 + p.x * 46.0) + t * (0.4 + p.y * 2.0) + bass * 4.0);
      float band = exp(-abs(uv.y - 0.5 - wave * (0.08 + bass * 0.16)) * (24.0 + p.w * 44.0));
      float echo = exp(-abs(uv.y - 0.5 + wave * 0.12) * 34.0);
      return clamp((band * (0.3 + bass * 0.8) + echo * kick * 0.8) * (0.25 + p.w * 0.7), 0.0, 1.0);
    }
  `},
  shader_groove_radar: { functionName: "gpuShaderGrooveRadar", code: `
    float gpuShaderGrooveRadar(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x);
      float phase = t * (0.12 + p.y * 1.3) + audioBarPhase() * 6.2831;
      float sweep = pow(max(0.0, cos(a - phase)), 5.0 + p.w * 10.0);
      float rings = 0.5 + 0.5 * cos(r * (24.0 + p.x * 60.0) - phase * 3.0);
      return clamp(sweep * (0.18 + audioGroove() * 0.8) + rings * audioMid() * 0.35 + exp(-r * 12.0) * audioBeat(), 0.0, 1.0);
    }
  `},
  shader_melodic_constellation: { functionName: "gpuShaderMelodicConstellation", code: `
    float gpuShaderMelodicConstellation(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float mid = audioMid(); float treble = audioTreble();
      float value = 0.0; float phase = t * (0.16 + p.y * 1.4) + audioBeatPhase() * 4.0;
      for (int i = 1; i < 7; i++) { float fi = float(i); vec2 c = vec2(sin(phase * (0.7 + fi * 0.09) + fi), cos(phase * (0.5 + fi * 0.07) + fi * 1.7)) * (0.08 + fi * 0.045 + p.x * 0.12); value += exp(-length(q - c) * (28.0 + p.w * 34.0)) / fi; }
      return clamp(value * (0.2 + mid * 0.5 + treble * 0.5) + exp(-length(q) * 9.0) * audioOnset() * 0.35, 0.0, 1.0);
    }
  `},
  shader_glitch_polyrhythm: { functionName: "gpuShaderGlitchPolyrhythm", code: `
    float gpuShaderGlitchPolyrhythm(vec2 uv, float t, vec4 p) {
      float beat = audioBeat() + audioOnset() * 0.6; float flux = audioFlux();
      float rows = floor(uv.y * (8.0 + p.z * 24.0)); float shift = sin(rows * 8.31 + t * (3.0 + p.y * 8.0)) * (0.01 + flux * 0.08 + beat * 0.06);
      float cells = abs(sin((uv.x + shift) * (22.0 + p.x * 70.0) + rows * 1.7 + t * 1.8));
      float tear = step(0.72, fract(rows * 0.173 + t * (0.4 + flux)));
      return clamp((1.0 - cells) * (0.16 + p.w * 0.5) + tear * beat * 0.75, 0.0, 1.0);
    }
  `},
  shader_treble_cathedral: { functionName: "gpuShaderTrebleCathedral", code: `
    float gpuShaderTrebleCathedral(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float treble = audioTreble(); float air = audioAir();
      float arches = pow(max(0.0, cos(atan(q.y, q.x) * (4.0 + p.z * 12.0) + t * 0.2)), 5.0 + p.w * 12.0);
      float columns = pow(max(0.0, cos(q.x * (12.0 + p.x * 36.0) + sin(t) * 0.4)), 10.0);
      float light = exp(-abs(q.y + 0.12) * (22.0 + p.w * 35.0));
      return clamp((arches * 0.35 + columns * light * 0.55) * (0.2 + treble * 0.8 + air * 0.25), 0.0, 1.0);
    }
  `},
  shader_kick_comet: { functionName: "gpuShaderKickComet", code: `
    float gpuShaderKickComet(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float kick = max(audioKick(), audioBeat()); float onset = audioOnset();
      float phase = t * (0.25 + p.y * 1.5) + audioBarPhase() * 6.2831; vec2 head = vec2(cos(phase), sin(phase * 1.37)) * (0.12 + p.x * 0.22);
      float headGlow = exp(-length(q - head) * (25.0 + p.w * 45.0)); float trail = exp(-abs(q.y - head.y - (q.x - head.x) * 0.35) * 35.0) * exp(-max(0.0, head.x - q.x) * 2.0);
      return clamp(headGlow * (0.25 + kick * 1.1) + trail * (0.12 + onset * 0.7), 0.0, 1.0);
    }
  `},
  shader_vocal_lattice: { functionName: "gpuShaderVocalLattice", code: `
    float gpuShaderVocalLattice(vec2 uv, float t, vec4 p) {
      float mid = audioMid(); float air = audioAir(); float phrase = audioBarPhase();
      float a = sin(uv.x * (20.0 + p.x * 50.0) + t * (0.3 + p.y * 1.5) + sin(uv.y * 8.0) * (2.0 + mid * 6.0));
      float b = cos(uv.y * (18.0 + p.z * 44.0) - t * 0.8 + phrase * 6.2831);
      float lattice = 1.0 - min(abs(a), abs(b));
      return clamp(lattice * (0.15 + mid * 0.5 + air * 0.35) + audioOnset() * 0.3, 0.0, 1.0);
    }
  `},
  shader_syncopated_prism: { functionName: "gpuShaderSyncopatedPrism", code: `
    float gpuShaderSyncopatedPrism(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float pulse = audioBeat() + audioKick() * 0.7; float mid = audioMid();
      float bands = 0.5 + 0.5 * sin(q.x * (16.0 + p.x * 52.0) + q.y * (10.0 + p.z * 36.0) + t * (0.4 + p.y * 2.2));
      float prism = pow(max(0.0, cos(atan(q.y, q.x) * (3.0 + p.z * 11.0) + t)), 3.0 + p.w * 8.0);
      return clamp(bands * (0.12 + mid * 0.42) + prism * (0.12 + pulse * 0.9), 0.0, 1.0);
    }
  `},
  shader_drop_harmonics: { functionName: "gpuShaderDropHarmonics", code: `
    float gpuShaderDropHarmonics(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float impact = max(audioImpact(), audioDrop()); float bass = audioBass(); float phase = t * (0.2 + p.y * 1.2);
      float harmonic = 0.0; for (int i = 1; i < 6; i++) { float fi = float(i); harmonic += abs(sin(length(q) * (18.0 + fi * 13.0 + p.x * 30.0) - phase * fi)) / fi; }
      float core = exp(-length(q) * (5.0 + p.w * 12.0)) * (0.2 + impact * 1.2 + bass * 0.4);
      return clamp(harmonic * (0.04 + p.w * 0.12) + core, 0.0, 1.0);
    }
  `},
  shader_ambient_tide: { functionName: "gpuShaderAmbientTide", code: `
    float gpuShaderAmbientTide(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float energy = audioEnergy(); float bass = audioBass(); float phase = t * (0.08 + p.y * 0.65) + audioBarPhase() * 2.0;
      float tide = sin(q.x * (5.0 + p.x * 16.0) + sin(q.y * 6.0 + phase) * (1.0 + bass * 4.0) + phase);
      float mist = 0.5 + 0.5 * sin(q.y * (12.0 + p.z * 22.0) - phase * 1.4 + tide * 2.0);
      return clamp((0.25 + 0.35 * tide + 0.4 * mist) * (0.18 + energy * 0.72 + p.w * 0.2), 0.0, 1.0);
    }
  `},
  shader_hyperdrive_singularity: { functionName: "gpuShaderHyperdriveSingularity", code: `
    float gpuShaderHyperdriveSingularity(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q) + 0.001; float a = atan(q.y, q.x);
      float bass = audioBass(); float impact = audioImpact() + audioKick() * 0.55; float phase = t * (0.25 + p.y * 2.4) + audioBarPhase() * 6.2831;
      float spiral = sin(a * (7.0 + p.z * 16.0) + log(r) * (18.0 + p.x * 36.0) - phase * 2.5);
      float accretion = exp(-abs(r - (0.18 + bass * 0.16 + 0.035 * sin(phase))) * (26.0 + p.w * 45.0));
      float jets = pow(max(0.0, cos(a * (2.0 + p.z * 4.0) + phase)), 12.0) * exp(-r * 3.2);
      float core = exp(-r * (16.0 + p.w * 24.0)) * (0.35 + impact * 1.4);
      return clamp(accretion * (0.2 + 0.5 * (0.5 + 0.5 * spiral) + bass * 0.9) + jets * (0.25 + audioEnergy() * 0.75) + core, 0.0, 1.0);
    }
  `},
  shader_aurora_blade_reactor: { functionName: "gpuShaderAuroraBladeReactor", code: `
    float gpuShaderAuroraBladeReactor(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float treble = audioTreble(); float air = audioAir();
      float phase = t * (0.2 + p.y * 2.0) + audioBeatPhase() * 6.2831; float blades = 0.0;
      for (int i = 1; i < 7; i++) { float fi = float(i); float sector = abs(sin(a * (3.0 + p.z * 9.0) + phase * (1.0 + fi * 0.07) + fi)); float blade = pow(max(0.0, 1.0 - sector), 7.0 + p.w * 12.0); float ring = exp(-abs(r - (0.12 + fi * 0.055 + sin(phase * (0.8 + fi * 0.1)) * 0.025)) * (20.0 + p.w * 35.0)); blades += blade * ring / fi; }
      float corona = exp(-r * 5.0) * (0.2 + treble * 0.9 + air * 0.5); float flare = exp(-abs(sin(a * 2.0 + phase)) * 28.0) * exp(-r * 2.5) * audioOnset();
      return clamp(blades * (0.15 + treble * 0.75) + corona + flare * 1.2, 0.0, 1.0);
    }
  `},
  shader_riftstorm: { functionName: "gpuShaderRiftstorm", code: `
    float gpuShaderRiftstorm(vec2 uv, float t, vec4 p) {
      vec2 q = (uv - 0.5) * (1.15 + p.x * 2.2); float flux = audioFlux(); float onset = audioOnset() + audioImpact() * 0.5; float phase = t * (0.3 + p.y * 2.1);
      float field = 0.0; float warp = 0.0;
      for (int i = 0; i < 6; i++) { float fi = float(i); q += vec2(sin(q.y * (3.0 + fi * 1.7) + phase + fi), cos(q.x * (4.0 + fi * 1.3) - phase * 0.7)) * (0.012 + flux * 0.018); float line = abs(sin(q.x * (10.0 + fi * 11.0) + q.y * (7.0 + fi * 8.0) + phase * (fi + 1.0))); field += exp(-line * (18.0 + p.w * 28.0)) / (fi + 1.0); warp += line / (fi + 1.0); }
      float crack = pow(max(0.0, sin((q.x + q.y) * (18.0 + p.z * 30.0) + phase * 3.0)), 18.0) * onset;
      return clamp(field * (0.08 + p.w * 0.25 + flux * 0.55) + crack + exp(-length(q) * 4.0) * onset * 0.65, 0.0, 1.0);
    }
  `},
  shader_beatforge_megastructure: { functionName: "gpuShaderBeatforgeMegastructure", code: `
    float gpuShaderBeatforgeMegastructure(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float beat = audioBeat() + audioKick() * 0.8; float bass = audioBass(); float phase = t * (0.16 + p.y * 1.3) + audioBarPhase() * 6.2831;
      float horizon = exp(-abs(q.y + 0.08) * (30.0 + p.w * 40.0)); float depth = max(0.02, 0.55 - q.y); float gx = abs(fract((q.x / depth) * (5.0 + p.x * 15.0) + phase * 0.08) - 0.5); float gy = abs(fract((1.0 / depth + phase * (0.3 + beat)) * (2.0 + p.z * 7.0)) - 0.5);
      float towers = pow(max(0.0, cos(q.x * (18.0 + p.x * 45.0) + sin(phase * 0.7) * 1.5)), 7.0 + p.z * 10.0) * horizon;
      float rails = (1.0 - min(1.0, gx * (22.0 + p.w * 40.0))) * (1.0 - min(1.0, gy * 18.0));
      float shock = exp(-abs(q.y + 0.08 - sin(phase) * 0.06) * (18.0 + p.w * 30.0)) * (0.25 + bass * 0.9 + beat * 0.7);
      return clamp(horizon * (0.15 + towers * 0.8 + shock) + rails * (0.12 + beat * 0.55), 0.0, 1.0);
    }
  `},
  shader_laser_bloom_engine: { functionName: "gpuShaderLaserBloomEngine", code: `
    float gpuShaderLaserBloomEngine(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float treble = audioTreble(); float onset = audioOnset(); float phase = t * (0.25 + p.y * 2.8) + audioBeatPhase() * 6.2831;
      float beams = 0.0; float spokes = 5.0 + p.z * 19.0;
      for (int i = 1; i < 5; i++) { float fi = float(i); float beam = pow(max(0.0, cos(a * spokes + phase * (1.0 + fi * 0.13) + fi)), 18.0 + p.w * 24.0); float sweep = exp(-abs(r - (0.13 + fi * 0.09 + sin(phase * fi) * 0.035)) * (28.0 + p.w * 42.0)); beams += beam * sweep / fi; }
      float lens = exp(-r * (7.0 + p.w * 13.0)) * (0.22 + treble * 0.85 + onset * 0.9); float spike = pow(max(0.0, cos(a * 2.0 + phase)), 42.0) * exp(-r * 2.0) * onset;
      return clamp(beams * (0.15 + treble * 0.9) + lens + spike, 0.0, 1.0);
    }
  `},
  shader_quantum_shatterwave: { functionName: "gpuShaderQuantumShatterwave", code: `
    float gpuShaderQuantumShatterwave(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float impact = max(audioImpact(), audioDrop()); float mid = audioMid(); float phase = t * (0.18 + p.y * 1.7) + audioBarPhase() * 6.2831;
      float shards = 0.0;
      for (int i = 1; i < 8; i++) { float fi = float(i); float radial = abs(sin(r * (18.0 + fi * 11.0 + p.x * 34.0) - phase * fi)); float angular = abs(sin(a * (5.0 + p.z * 14.0) + phase * (1.0 + fi * 0.12) + fi)); float shard = exp(-(radial + angular * 0.7) * (8.0 + p.w * 15.0)); shards += shard / fi; }
      float wave = exp(-abs(r - (0.1 + fract(phase * 0.12) * 0.38 + impact * 0.12)) * (35.0 + p.w * 45.0)); float core = exp(-r * (12.0 + p.w * 20.0)) * (0.25 + impact * 1.3);
      return clamp(shards * (0.08 + mid * 0.5 + p.w * 0.18) + wave * (0.2 + impact * 1.1) + core, 0.0, 1.0);
    }
  `},
  shader_echo_archipelago: { functionName: "gpuShaderEchoArchipelago", code: `
    float gpuShaderEchoArchipelago(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float phase = t * (0.12 + p.y * 1.4) + audioBarPhase() * 6.2831;
      float bass = audioBass(); float value = 0.0;
      for (int i = 1; i < 7; i++) { float fi = float(i); vec2 c = vec2(sin(phase * (0.55 + fi * 0.08) + fi * 1.7), cos(phase * (0.38 + fi * 0.06) + fi)) * (0.08 + fi * 0.045 + p.x * 0.12); value += exp(-length(q - c) * (22.0 + p.w * 38.0)) / fi; }
      float echo = 0.5 + 0.5 * sin(length(q) * (30.0 + p.z * 50.0) - phase * 2.0);
      return clamp(value * (0.15 + bass * 0.7 + p.w * 0.35) + echo * exp(-length(q) * 3.0) * (0.12 + audioImpact() * 0.6), 0.0, 1.0);
    }
  `},
  shader_bass_prism_choir: { functionName: "gpuShaderBassPrismChoir", code: `
    float gpuShaderBassPrismChoir(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float bass = audioBass(); float kick = audioKick(); float phase = t * (0.16 + p.y * 1.8);
      float bars = 0.5 + 0.5 * cos(q.x * (14.0 + p.x * 42.0) + sin(q.y * 8.0 + phase) * 2.0 - phase);
      float choir = pow(max(0.0, cos(atan(q.y, q.x) * (3.0 + p.z * 11.0) + phase * 0.7)), 4.0 + p.w * 10.0);
      float thump = exp(-abs(q.y - sin(q.x * 8.0 + phase) * (0.08 + bass * 0.16)) * (24.0 + p.w * 40.0));
      return clamp(bars * (0.12 + bass * 0.55) + choir * (0.12 + p.w * 0.45) + thump * (0.18 + kick * 0.9), 0.0, 1.0);
    }
  `},
  shader_lissajous_cascade: { functionName: "gpuShaderLissajousCascade", code: `
    float gpuShaderLissajousCascade(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float mid = audioMid(); float phase = t * (0.18 + p.y * 1.7) + audioBeatPhase() * 6.2831; float value = 0.0;
      for (int i = 1; i < 6; i++) { float fi = float(i); float ax = sin(q.x * (8.0 + fi * 5.0 + p.x * 20.0) + phase * (1.0 + fi * 0.07)); float ay = sin(q.y * (9.0 + fi * 4.0 + p.z * 18.0) - phase * (0.8 + fi * 0.05)); value += exp(-abs(ax - ay) * (14.0 + p.w * 24.0)) / fi; }
      return clamp(value * (0.08 + mid * 0.45 + p.w * 0.22) + audioOnset() * exp(-length(q) * 8.0) * 0.6, 0.0, 1.0);
    }
  `},
  shader_percussion_orchard: { functionName: "gpuShaderPercussionOrchard", code: `
    float gpuShaderPercussionOrchard(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float pulse = audioKick() + audioSnare() * 0.7 + audioHihat() * 0.5; float phase = t * (0.14 + p.y * 1.2);
      float value = 0.0;
      for (int i = 1; i < 8; i++) { float fi = float(i); vec2 c = vec2(fract(fi * 0.618 + phase * (0.03 + p.x * 0.04)) - 0.5, sin(fi * 2.31 + phase * 0.4) * 0.35); value += exp(-length(q - c) * (20.0 + p.w * 35.0)) * (0.25 + pulse * (0.5 + fi * 0.03)) / fi; }
      return clamp(value + exp(-length(q) * 4.0) * audioBeat() * 0.45, 0.0, 1.0);
    }
  `},
  shader_vocal_topography: { functionName: "gpuShaderVocalTopography", code: `
    float gpuShaderVocalTopography(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float vocal = audioMid() * 0.65 + audioAir() * 0.9; float phase = t * (0.1 + p.y * 1.1) + audioBarPhase() * 6.2831;
      float ridge = sin(q.x * (18.0 + p.x * 45.0) + sin(q.y * 7.0 + phase) * (2.0 + p.z * 6.0) + phase);
      float contour = 0.5 + 0.5 * cos(q.y * (24.0 + p.w * 38.0) + ridge * 2.5 - phase * 1.5);
      return clamp((0.5 + 0.5 * ridge) * (0.15 + vocal * 0.75) + contour * vocal * 0.3 + audioOnset() * 0.25, 0.0, 1.0);
    }
  `},
  shader_flux_tapestry: { functionName: "gpuShaderFluxTapestry", code: `
    float gpuShaderFluxTapestry(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float flux = audioFlux() + audioAir() * 0.35; float phase = t * (0.22 + p.y * 2.2);
      float warp = sin(q.y * (7.0 + p.x * 18.0) + phase) * (0.04 + flux * 0.12); q.x += warp;
      float threadA = abs(sin(q.x * (28.0 + p.z * 65.0) + q.y * 13.0 - phase * 1.7));
      float threadB = abs(sin(q.y * (24.0 + p.w * 58.0) - q.x * 9.0 + phase * 1.1));
      return clamp((1.0 - min(threadA, threadB)) * (0.12 + flux * 0.72) + audioImpact() * 0.3, 0.0, 1.0);
    }
  `},
  shader_barcode_horizon: { functionName: "gpuShaderBarcodeHorizon", code: `
    float gpuShaderBarcodeHorizon(vec2 uv, float t, vec4 p) {
      float beat = audioBeat() + audioDownbeat() * 0.7; float phase = t * (0.12 + p.y * 1.3); float row = floor(uv.y * (9.0 + p.z * 25.0));
      float bars = step(0.48, fract(uv.x * (8.0 + p.x * 34.0) + sin(row * 2.17 + phase) * (0.2 + audioFlux())));
      float scan = exp(-abs(fract(uv.y * 2.0 + phase * 0.18) - 0.5) * (16.0 + p.w * 30.0));
      return clamp(bars * (0.08 + beat * 0.78) + scan * (0.12 + audioEnergy() * 0.5), 0.0, 1.0);
    }
  `},
  shader_microtonal_spiral: { functionName: "gpuShaderMicrotonalSpiral", code: `
    float gpuShaderMicrotonalSpiral(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q) + 0.002; float a = atan(q.y, q.x); float phase = t * (0.18 + p.y * 1.9) + audioBeatPhase() * 6.2831; float mid = audioMid();
      float spiral = 0.5 + 0.5 * sin(a * (7.0 + p.z * 18.0) + log(r) * (16.0 + p.x * 34.0) - phase * (1.2 + mid));
      float helix = exp(-abs(r - (0.12 + 0.08 * sin(phase * 0.7))) * (24.0 + p.w * 38.0));
      return clamp(spiral * helix * (0.2 + mid * 0.7) + exp(-r * 9.0) * audioOnset() * 0.7, 0.0, 1.0);
    }
  `},
  shader_drop_ripple_atlas: { functionName: "gpuShaderDropRippleAtlas", code: `
    float gpuShaderDropRippleAtlas(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float impact = max(audioImpact(), audioDrop()); float phase = t * (0.16 + p.y * 1.5); float value = 0.0;
      for (int i = 1; i < 6; i++) { float fi = float(i); float center = fract(phase * (0.12 + fi * 0.025) + fi * 0.17); float ring = exp(-abs(length(q) - center * 0.48) * (25.0 + p.w * 45.0)); value += ring * (0.2 + impact * 1.1) / fi; }
      return clamp(value + exp(-length(q) * 14.0) * impact, 0.0, 1.0);
    }
  `},
  shader_phase_weave: { functionName: "gpuShaderPhaseWeave", code: `
    float gpuShaderPhaseWeave(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float phase = audioBarPhase() * 6.2831 + t * (0.08 + p.y * 0.9); float pulse = audioBeat() + audioEnergy() * 0.4; float value = 0.0;
      for (int i = 1; i < 6; i++) { float fi = float(i); float line = sin(q.x * (10.0 + fi * 7.0 + p.x * 24.0) + phase * (fi * 0.23 + 1.0)) + sin(q.y * (12.0 + fi * 5.0 + p.z * 18.0) - phase * (0.7 + fi * 0.11)); value += exp(-abs(line) * (8.0 + p.w * 18.0)) / fi; }
      return clamp(value * (0.1 + audioEnergy() * 0.45 + pulse * 0.45), 0.0, 1.0);
    }
  `}
  ,shader_harmonic_mandala: { functionName: "gpuShaderHarmonicMandala", code: `
    float gpuShaderHarmonicMandala(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float e = audioEnergy(); float beat = audioBeat() + audioOnset() * 0.6;
      float phase = t * (0.12 + p.y * 1.8) + audioBarPhase() * 6.2831; float petals = 0.0;
      for (int i = 1; i < 9; i++) { float fi = float(i); float harmonic = 3.0 + fi * 1.7 + p.z * 12.0; float flower = pow(max(0.0, cos(a * harmonic + phase * (0.4 + fi * 0.07))), 3.0 + p.w * 9.0); float ring = exp(-abs(r - (0.07 + fi * 0.045 + sin(phase * (0.5 + fi * 0.08)) * 0.025)) * (20.0 + p.x * 26.0)); petals += flower * ring / fi; }
      return clamp(petals * (0.15 + e * 0.6 + beat * 0.35) + exp(-r * 12.0) * (0.18 + beat), 0.0, 1.0);
    }
  `},
  shader_bass_vortex: { functionName: "gpuShaderBassVortex", code: `
    float gpuShaderBassVortex(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q) + 0.002; float a = atan(q.y, q.x); float bass = audioBass(); float kick = audioKick(); float phase = t * (0.1 + p.y * 1.25);
      float field = 0.0; for (int i = 1; i < 7; i++) { float fi = float(i); float swirl = sin(log(r) * (8.0 + fi * 3.0 + p.x * 18.0) + a * (4.0 + p.z * 9.0) - phase * (fi * 0.35 + 1.0)); field += exp(-abs(swirl) * (6.0 + p.w * 18.0)) * exp(-r * fi * 0.8) / fi; }
      float shock = exp(-abs(r - (0.12 + fract(phase * 0.08) * 0.42)) * (26.0 + p.w * 44.0)); return clamp(field * (0.1 + bass * 0.9) + shock * (0.15 + kick * 1.2) + exp(-r * 18.0) * bass, 0.0, 1.0);
    }
  `},
  shader_treble_prism_rain: { functionName: "gpuShaderTreblePrismRain", code: `
    float gpuShaderTreblePrismRain(vec2 uv, float t, vec4 p) {
      float treble = audioTreble() + audioAir() * 0.35; float flux = audioFlux(); float phase = t * (0.22 + p.y * 2.4); float value = 0.0;
      for (int i = 1; i < 10; i++) { float fi = float(i); float columns = 5.0 + fi * 2.4 + p.x * 18.0; float x = abs(fract(uv.x * columns + sin(fi * 2.1 + phase) * 0.2) - 0.5); float fall = fract(uv.y * (2.0 + fi * 0.43) - phase * (0.35 + fi * 0.05) + fi * 0.17); value += exp(-x * (48.0 + p.w * 80.0)) * pow(1.0 - fall, 2.0 + p.z * 6.0) / fi; }
      float prism = 0.5 + 0.5 * cos((uv.x + uv.y) * (18.0 + p.z * 44.0) + phase); return clamp(value * (0.12 + treble * 0.9 + flux * 0.4) + prism * treble * 0.18, 0.0, 1.0);
    }
  `},
  shader_syncopated_lattice: { functionName: "gpuShaderSyncopatedLattice", code: `
    float gpuShaderSyncopatedLattice(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float phase = t * (0.16 + p.y * 1.7); float groove = audioGroove(); float onset = audioOnset(); float sum = 0.0;
      for (int i = 1; i < 8; i++) { float fi = float(i); float x = sin(q.x * (9.0 + fi * 5.0 + p.x * 24.0) + phase * (1.0 + fi * 0.09)); float y = sin(q.y * (11.0 + fi * 4.0 + p.z * 20.0) - phase * (0.7 + fi * 0.11)); float gate = exp(-abs(x * y) * (10.0 + p.w * 24.0)); sum += gate * (0.5 + 0.5 * sin(phase * fi + q.x * 3.0)) / fi; }
      return clamp(sum * (0.1 + groove * 0.7 + p.w * 0.25) + onset * exp(-length(q) * 7.0) * 0.8, 0.0, 1.0);
    }
  `},
  shader_drop_sonic_fracture: { functionName: "gpuShaderDropSonicFracture", code: `
    float gpuShaderDropSonicFracture(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float drop = max(audioDrop(), audioImpact()); float phase = t * (0.18 + p.y * 1.9);
      float shards = 0.0; for (int i = 1; i < 9; i++) { float fi = float(i); float edge = abs(sin(a * (4.0 + p.z * 15.0) + r * (20.0 + fi * 13.0 + p.x * 30.0) - phase * fi)); shards += exp(-edge * (7.0 + p.w * 18.0)) / fi; }
      float wave = exp(-abs(r - (fract(phase * 0.11) * 0.5 + drop * 0.1)) * (32.0 + p.w * 50.0)); return clamp(shards * (0.08 + drop * 0.9) + wave * (0.2 + drop * 1.1) + exp(-r * 14.0) * drop, 0.0, 1.0);
    }
  `},
  shader_chroma_kaleido_engine: { functionName: "gpuShaderChromaKaleidoEngine", code: `
    float gpuShaderChromaKaleidoEngine(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q); float a = atan(q.y, q.x); float phase = t * (0.14 + p.y * 1.6) + audioBeatPhase() * 6.2831; float energy = audioEnergy();
      float sector = 5.0 + p.z * 19.0; a = abs(mod(a + phase * 0.12, 6.2831 / sector) - 3.14155 / sector); float ray = pow(max(0.0, cos(a * sector)), 3.0 + p.w * 8.0); float bands = 0.5 + 0.5 * sin(r * (32.0 + p.x * 70.0) - phase * 2.0 + sin(a * 8.0));
      float halo = exp(-r * (3.0 + p.w * 8.0)) * (0.2 + energy * 0.8); return clamp(ray * bands * (0.12 + p.w * 0.6) + halo + audioImpact() * 0.35, 0.0, 1.0);
    }
  `},
  shader_melodic_orbital_score: { functionName: "gpuShaderMelodicOrbitalScore", code: `
    float gpuShaderMelodicOrbitalScore(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float phase = t * (0.1 + p.y * 1.2) + audioBarPhase() * 6.2831; float mid = audioMid(); float value = 0.0;
      for (int i = 1; i < 8; i++) { float fi = float(i); float orbit = phase * (0.45 + fi * 0.08) + fi * 1.73; vec2 c = vec2(cos(orbit), sin(orbit * (0.7 + p.z * 0.25))) * (0.06 + fi * 0.045 + p.x * 0.12); float note = exp(-length(q - c) * (20.0 + p.w * 45.0)); float ring = 0.5 + 0.5 * sin(length(q - c) * (26.0 + fi * 7.0) - phase); value += note * (0.65 + ring * 0.35) / fi; }
      return clamp(value * (0.16 + mid * 0.8 + p.w * 0.3) + exp(-length(q) * 9.0) * audioOnset() * 0.7, 0.0, 1.0);
    }
  `},
  shader_ambient_moire_tide: { functionName: "gpuShaderAmbientMoireTide", code: `
    float gpuShaderAmbientMoireTide(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float phase = t * (0.08 + p.y * 0.9); float air = audioAir(); float e = audioEnergy(); float sum = 0.0;
      for (int i = 1; i < 6; i++) { float fi = float(i); float wa = sin(q.x * (5.0 + fi * 4.0 + p.x * 16.0) + phase * fi + sin(q.y * 6.0 + phase) * (1.0 + p.z * 3.0)); float wb = sin(q.y * (7.0 + fi * 5.0 + p.w * 18.0) - phase * 0.7 * fi); sum += (0.5 + 0.5 * wa * wb) / fi; }
      return clamp(sum * (0.08 + air * 0.55 + e * 0.35) + 0.15 + audioBeat() * 0.25, 0.0, 1.0);
    }
  `},
  shader_rhythm_circuit_city: { functionName: "gpuShaderRhythmCircuitCity", code: `
    float gpuShaderRhythmCircuitCity(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float depth = max(0.02, 0.58 - q.y); float phase = t * (0.12 + p.y * 1.5); float beat = audioBeat() + audioKick() * 0.7; float cells = 4.0 + p.x * 18.0;
      float gx = 1.0 - min(1.0, abs(fract(q.x / depth * cells + phase * 0.12) - 0.5) * (18.0 + p.w * 36.0)); float gy = 1.0 - min(1.0, abs(fract((1.0 / depth + phase) * (2.0 + p.z * 8.0)) - 0.5) * 15.0); float towers = pow(max(0.0, cos(q.x * (18.0 + p.x * 46.0) + sin(phase) * 1.4)), 8.0 + p.z * 10.0);
      float horizon = exp(-abs(q.y + 0.08) * (24.0 + p.w * 42.0)); return clamp(horizon * (gx * gy * (0.12 + beat * 0.55) + towers * (0.15 + audioEnergy() * 0.6)) + audioOnset() * 0.25, 0.0, 1.0);
    }
  `},
  shader_spectral_helix: { functionName: "gpuShaderSpectralHelix", code: `
    float gpuShaderSpectralHelix(vec2 uv, float t, vec4 p) {
      vec2 q = uv - 0.5; float r = length(q) + 0.002; float a = atan(q.y, q.x); float phase = t * (0.2 + p.y * 2.0); float flux = audioFlux() + audioTreble() * 0.45; float value = 0.0;
      for (int i = 1; i < 7; i++) { float fi = float(i); float helix = sin(a * (4.0 + fi * 1.8 + p.z * 9.0) + log(r) * (12.0 + p.x * 28.0) - phase * (1.0 + fi * 0.09)); float tube = exp(-abs(helix) * (9.0 + p.w * 20.0)) * exp(-r * fi * 0.7); value += tube / fi; }
      return clamp(value * (0.1 + flux * 0.85) + exp(-r * 11.0) * audioOnset() * 0.75, 0.0, 1.0);
    }
  `}
});

export function metaFor(name) {
  const key = slug(name);
  return {
    params: [...PARAMS],
    audioParams: ["Bass", "Mid", "Treble", "Energy"],
    id: key,
    name: key.replace(/^shader_/, "").replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    description: "GPU animation with four manual/audio-controlled parameters."
  };
}

export function gpuFor(name) { return GPU_ANIMS[slug(name)] || null; }
export function gpuCatalog() { return GPU_ANIMS; }

export function renderByName(name, x, y, t, p = []) {
  const params = [0.5, 0.5, 0.5, 0.5].map((fallback, index) => clamp01(p[index] ?? fallback));
  const scale = params[0]; const speed = params[1]; const shape = params[2]; const intensity = params[3];
  const qx = x - 0.5; const qy = y - 0.5; const r = Math.hypot(qx, qy) + 0.001; const a = Math.atan2(qy, qx); const phase = t * (0.15 + speed * 2.2);
  switch (slug(name)) {
    case "shader_prism_field": return clamp01((0.5 + 0.5 * Math.sin(r * (18 + scale * 42) - phase)) * (0.35 + 0.4 * Math.cos(a * (4 + shape * 14))) + Math.exp(-r * (3 + intensity * 8)) * 0.4);
    case "shader_pulse_grid": return clamp01((1 - Math.min(Math.abs(Math.sin(x * (12 + scale * 54) + phase)), Math.abs(Math.sin(y * (10 + shape * 42) - phase)))) * (0.2 + intensity * 0.5) + Math.pow(Math.max(0, Math.sin(phase * 2.7)), 4 + intensity * 8) * 0.5);
    case "shader_orbit_bloom": { let value = 0; for (let i = 1; i < 7; i += 1) { const orbit = phase * (1 + (i % 3) * 0.16) + i * 1.9; const cx = 0.5 + Math.cos(orbit) * (0.1 + scale * 0.28); const cy = 0.5 + Math.sin(orbit * (1.1 + shape * 0.5)) * (0.1 + scale * 0.22); value += Math.exp(-Math.hypot(x - cx, y - cy) * (18 + intensity * 28)) / i; } return clamp01(value * (0.25 + intensity * 0.7)); }
    case "shader_liquid_ribbons": return clamp01(0.3 + Math.sin(y * (9 + scale * 30) + Math.sin(x * 5 + phase) * (1 + shape * 5) - phase * 1.6) * (0.2 + intensity * 0.22) + (0.5 + 0.5 * Math.sin(x * (20 + intensity * 48) + phase * 2.4)) * 0.24);
    case "shader_stellar_gate": return clamp01(Math.pow(Math.max(0, Math.cos(a * (5 + shape * 18) + phase)), 8 + intensity * 12) * 0.65 + (0.5 + 0.5 * Math.sin((1 / r) * (1 + scale * 2) - phase)) * Math.exp(-r * (2 + intensity * 5)) * 0.45);
    case "shader_nebula_rift": { let value = 0; for (let i = 1; i < 6; i += 1) { const fi = i; const cloud = .5 + .5 * Math.sin(qx * (5 + fi * 4 + scale * 18) + Math.sin(qy * (8 + fi * 4) + phase * .2) + phase * fi * .13); value += cloud * Math.exp(-r * (1.3 + fi * .35)) / fi; } return clamp01(value * (.12 + intensity * .18) + Math.exp(-r * (7 + intensity * 12)) * .45); }
    case "shader_chromatic_tunnel": { const rings = .5 + .5 * Math.cos((1 / r) * (1 + scale * 3) - phase * 2 + Math.sin(a * (4 + shape * 12))); const spokes = Math.pow(Math.max(0, .5 + .5 * Math.cos(a * (6 + shape * 20) + phase)), 2 + intensity * 8); return clamp01(rings * .22 + spokes * (.12 + intensity * .4)); }
    case "shader_electric_flower": { const petals = 5 + shape * 17; const wave = .5 + .5 * Math.cos(a * petals + Math.sin(phase + a * 2) * (1 + scale * 4) - phase); const bloom = Math.exp(-Math.abs(r - (.18 + wave * (.12 + scale * .2))) * (18 + intensity * 34)); return clamp01(bloom * (.25 + intensity * .7) + Math.exp(-r * (8 + intensity * 16)) * .25); }
    case "shader_fractal_wave": { let value = 0; let x = qx * (1.2 + scale * 2.8); let y = qy * (1.2 + scale * 2.8); for (let i = 0; i < 5; i += 1) { x = Math.abs(x) - (.16 + shape * .16 + i * .025); y = Math.abs(y) - (.16 + shape * .16 + i * .025); const angle = phase * .2 + i; const rx = x * Math.cos(angle) - y * Math.sin(angle); y = x * Math.sin(angle) + y * Math.cos(angle); x = rx; value += Math.exp(-Math.abs(Math.hypot(x, y) - (.08 + i * .035)) * (18 + intensity * 22)) / (i + 1); } return clamp01(value * (.16 + intensity * .35)); }
    case "shader_holographic_city": { const perspective = Math.max(.015, .52 - qy); const gridX = 1 - Math.min(1, Math.abs(((qx / perspective) * (4 + scale * 12)) % 1 - .5) * (18 + shape * 25)); const gridY = 1 - Math.min(1, ((1 / perspective + phase * .3) * (2 + shape * 5)) % 1 * 12); const skyline = (.5 + .5 * Math.sin(qx * (24 + scale * 40) + phase * 1.7)) * Math.exp(-Math.abs(qy + .08) * (35 + intensity * 40)); return clamp01(Math.exp(-Math.abs(qy + .08) * (35 + intensity * 40)) * .35 + gridX * gridY * (.15 + intensity * .42) + skyline * .18); }
    case "shader_resonant_kaleidoscope": { const sectors = 6 + shape * 18; const mirrored = Math.cos(Math.abs(((a + phase * .2) % (Math.PI * 2 / sectors)) - Math.PI / sectors) * sectors) * .5 + .5; return clamp01(mirrored * (.5 + .5 * Math.sin(r * (30 + scale * 60) - phase)) * (.12 + intensity * .5) + Math.exp(-r * (3 + intensity * 8)) * .25); }
    case "shader_bass_cathedral": { const columns = 8 + scale * 20; const col = Math.pow(Math.max(0, Math.cos(qx * columns + Math.sin(phase * .4) * .8)), 8 + shape * 12); const arch = Math.pow(Math.max(0, Math.cos(a * (3 + shape * 8) + phase * .15)), 4); return clamp01(col * Math.max(0, qy + .5) * (.18 + intensity * .55) + arch * Math.exp(-r * 4) * .3); }
    case "shader_spectral_rain": { let value = 0; for (let i = 1; i < 8; i += 1) { const fi = i; const column = ((x * (5 + fi * 2 + scale * 12) + fi * .37) % 1) - .5; const fall = (y * (2 + fi * .7) + phase * (0.4 + fi * .08) + fi * .19) % 1; value += Math.exp(-Math.abs(column) * (55 + intensity * 70)) * Math.pow(1 - fall, 2 + shape * 5) / fi; } return clamp01(value * (.18 + intensity * .55)); }
    case "shader_rhythm_mosaic": { const cells = 5 + scale * 22; const lx = ((x * cells) % 1) - .5; const ly = ((y * cells) % 1) - .5; const tile = Math.exp(-Math.hypot(lx, ly) * (8 + intensity * 18)) * (.5 + .5 * Math.sin(phase + Math.floor(x * cells) * 4 + Math.floor(y * cells) * 3)); return clamp01(tile * (.15 + intensity * .55)); }
    case "shader_quantum_bloom": { let shells = 0; for (let i = 1; i < 6; i += 1) { const radius = .08 + i * .075 + Math.sin(phase * (.7 + i * .08)) * (.01 + scale * .04); shells += Math.exp(-Math.abs(r - radius) * (25 + intensity * 40)) / i; } return clamp01(shells * (.16 + intensity * .5) + Math.pow(Math.max(0, Math.cos(a * (4 + shape * 14) + phase)), 5 + intensity * 10) * Math.exp(-r * 3) * .35); }
    case "shader_subbass_waveforms": { const wave = Math.sin(x * (18 + scale * 46) + phase); const band = Math.exp(-Math.abs(y - .5 - wave * (.08 + scale * .12)) * (24 + intensity * 44)); return clamp01(band * (.24 + intensity * .7) + Math.exp(-Math.abs(y - .5 + wave * .12) * 34) * .18); }
    case "shader_groove_radar": { const sweep = Math.pow(Math.max(0, Math.cos(a - phase)), 5 + intensity * 10); const rings = .5 + .5 * Math.cos(r * (24 + scale * 60) - phase * 3); return clamp01(sweep * (.2 + intensity * .55) + rings * .2 + Math.exp(-r * 12) * .25); }
    case "shader_melodic_constellation": { let value = 0; for (let i = 1; i < 7; i += 1) { const orbit = phase * (.7 + i * .09) + i; const cx = .5 + Math.sin(orbit) * (.08 + i * .045 + scale * .12); const cy = .5 + Math.cos(orbit * .72 + i * 1.7) * (.08 + i * .04); value += Math.exp(-Math.hypot(x - cx, y - cy) * (28 + intensity * 34)) / i; } return clamp01(value * (.25 + intensity * .55)); }
    case "shader_glitch_polyrhythm": { const rows = Math.floor(y * (8 + shape * 24)); const shift = Math.sin(rows * 8.31 + phase * 10) * (.01 + intensity * .08); const cells = Math.abs(Math.sin((x + shift) * (22 + scale * 70) + rows * 1.7 + phase * 8)); return clamp01((1 - cells) * (.16 + intensity * .5) + (rows % 3 === 0 ? .25 : 0)); }
    case "shader_treble_cathedral": { const arches = Math.pow(Math.max(0, Math.cos(a * (4 + shape * 12) + phase * .2)), 5 + intensity * 12); const columns = Math.pow(Math.max(0, Math.cos(qx * (12 + scale * 36) + Math.sin(phase) * .4)), 10); return clamp01((arches * .35 + columns * Math.exp(-Math.abs(qy + .12) * (22 + intensity * 35)) * .55) * (.22 + intensity * .7)); }
    case "shader_kick_comet": { const comet = phase + Math.PI * 2; const hx = .5 + Math.cos(comet) * (.12 + scale * .22); const hy = .5 + Math.sin(comet * 1.37) * (.12 + scale * .18); const head = Math.exp(-Math.hypot(x - hx, y - hy) * (25 + intensity * 45)); const trail = Math.exp(-Math.abs((y - hy) - (x - hx) * .35) * 35) * Math.exp(-Math.max(0, hx - x) * 2); return clamp01(head * (.28 + intensity * .8) + trail * .22); }
    case "shader_vocal_lattice": { const aa = Math.sin(x * (20 + scale * 50) + phase + Math.sin(y * 8) * (2 + scale * 5)); const bb = Math.cos(y * (18 + shape * 44) - phase * .8); return clamp01((1 - Math.min(Math.abs(aa), Math.abs(bb))) * (.2 + intensity * .65) + .12); }
    case "shader_syncopated_prism": { const bands = .5 + .5 * Math.sin(qx * (16 + scale * 52) + qy * (10 + shape * 36) + phase * 2); const prism = Math.pow(Math.max(0, Math.cos(a * (3 + shape * 11) + phase)), 3 + intensity * 8); return clamp01(bands * (.15 + intensity * .35) + prism * (.18 + intensity * .65)); }
    case "shader_drop_harmonics": { let harmonic = 0; for (let i = 1; i < 6; i += 1) harmonic += Math.abs(Math.sin(r * (18 + i * 13 + scale * 30) - phase * i)) / i; return clamp01(harmonic * (.04 + intensity * .12) + Math.exp(-r * (5 + intensity * 12)) * (.25 + intensity * .8)); }
    case "shader_ambient_tide": { const tide = Math.sin(qx * (5 + scale * 16) + Math.sin(qy * 6 + phase) * (1 + scale * 4) + phase); const mist = .5 + .5 * Math.sin(qy * (12 + shape * 22) - phase * 1.4 + tide * 2); return clamp01((.25 + .35 * tide + .4 * mist) * (.2 + intensity * .7)); }
    case "shader_hyperdrive_singularity": { const spiral = Math.sin(a * (7 + shape * 16) + Math.log(r) * (18 + scale * 36) - phase * 2.5); const ring = Math.exp(-Math.abs(r - (.18 + .04 * Math.sin(phase))) * (26 + intensity * 45)); return clamp01(ring * (.25 + .55 * (.5 + .5 * spiral)) + Math.exp(-r * (14 + intensity * 24)) * .7); }
    case "shader_aurora_blade_reactor": { let value = 0; for (let i = 1; i < 7; i += 1) { const blade = Math.pow(Math.max(0, 1 - Math.abs(Math.sin(a * (3 + shape * 9) + phase * (1 + i * .07) + i))), 7 + intensity * 12); const ring = Math.exp(-Math.abs(r - (.12 + i * .055 + Math.sin(phase * (.8 + i * .1)) * .025)) * (20 + intensity * 35)); value += blade * ring / i; } return clamp01(value * (.18 + intensity * .75) + Math.exp(-r * 5) * .4); }
    case "shader_riftstorm": { let value = 0; let sx = qx * (1.15 + scale * 2.2); let sy = qy * (1.15 + scale * 2.2); for (let i = 0; i < 6; i += 1) { sx += Math.sin(sy * (3 + i * 1.7) + phase + i) * .02; sy += Math.cos(sx * (4 + i * 1.3) - phase * .7) * .02; value += Math.exp(-Math.abs(Math.sin(sx * (10 + i * 11) + sy * (7 + i * 8) + phase * (i + 1))) * (18 + intensity * 28)) / (i + 1); } return clamp01(value * (.1 + intensity * .35) + Math.pow(Math.max(0, Math.sin((sx + sy) * (18 + shape * 30) + phase * 3)), 18) * .4); }
    case "shader_beatforge_megastructure": { const depth = Math.max(.02, .55 - qy); const gx = Math.abs(((qx / depth) * (5 + scale * 15) + phase * .08) % 1 - .5); const gy = Math.abs(((1 / depth + phase * .3) * (2 + shape * 7)) % 1 - .5); const horizon = Math.exp(-Math.abs(qy + .08) * (30 + intensity * 40)); const rails = (1 - Math.min(1, gx * (22 + intensity * 40))) * (1 - Math.min(1, gy * 18)); const towers = Math.pow(Math.max(0, Math.cos(qx * (18 + scale * 45) + Math.sin(phase * .7) * 1.5)), 7 + shape * 10) * horizon; return clamp01(horizon * (.22 + towers * .8) + rails * (.15 + intensity * .55) + Math.exp(-Math.abs(qy + .08 - Math.sin(phase) * .06) * (18 + intensity * 30)) * .2); }
    case "shader_laser_bloom_engine": { let value = 0; const spokes = 5 + shape * 19; for (let i = 1; i < 5; i += 1) { const beam = Math.pow(Math.max(0, Math.cos(a * spokes + phase * (1 + i * .13) + i)), 18 + intensity * 24); const sweep = Math.exp(-Math.abs(r - (.13 + i * .09 + Math.sin(phase * i) * .035)) * (28 + intensity * 42)); value += beam * sweep / i; } return clamp01(value * (.18 + intensity * .8) + Math.exp(-r * (7 + intensity * 13)) * .5); }
    case "shader_quantum_shatterwave": { let value = 0; for (let i = 1; i < 8; i += 1) { const radial = Math.abs(Math.sin(r * (18 + i * 11 + scale * 34) - phase * i)); const angular = Math.abs(Math.sin(a * (5 + shape * 14) + phase * (1 + i * .12) + i)); value += Math.exp(-(radial + angular * .7) * (8 + intensity * 15)) / i; } return clamp01(value * (.12 + intensity * .55) + Math.exp(-Math.abs(r - (.1 + ((phase * .12) % 1) * .38)) * (35 + intensity * 45)) * .75); }
    case "shader_echo_archipelago": { let value = 0; for (let i = 1; i < 7; i += 1) { const cx = .5 + Math.sin(phase * (.55 + i * .08) + i * 1.7) * (.08 + i * .045 + scale * .12); const cy = .5 + Math.cos(phase * (.38 + i * .06) + i) * (.08 + i * .035); value += Math.exp(-Math.hypot(x - cx, y - cy) * (22 + intensity * 38)) / i; } return clamp01(value * (.18 + intensity * .5) + (.5 + .5 * Math.sin(r * (30 + shape * 50) - phase * 2)) * Math.exp(-r * 3) * .2); }
    case "shader_bass_prism_choir": { const bars = .5 + .5 * Math.cos(qx * (14 + scale * 42) + Math.sin(qy * 8 + phase) * 2 - phase); const choir = Math.pow(Math.max(0, Math.cos(a * (3 + shape * 11) + phase * .7)), 4 + intensity * 10); const thump = Math.exp(-Math.abs(qy - Math.sin(qx * 8 + phase) * (.08 + scale * .12)) * (24 + intensity * 40)); return clamp01(bars * (.18 + intensity * .35) + choir * (.12 + intensity * .45) + thump * .3); }
    case "shader_lissajous_cascade": { let value = 0; for (let i = 1; i < 6; i += 1) { const ax = Math.sin(qx * (8 + i * 5 + scale * 20) + phase * (1 + i * .07)); const ay = Math.sin(qy * (9 + i * 4 + shape * 18) - phase * (.8 + i * .05)); value += Math.exp(-Math.abs(ax - ay) * (14 + intensity * 24)) / i; } return clamp01(value * (.12 + intensity * .35) + .1); }
    case "shader_percussion_orchard": { let value = 0; for (let i = 1; i < 8; i += 1) { const cx = ((i * .618 + phase * (.03 + scale * .04)) % 1); const cy = .5 + Math.sin(i * 2.31 + phase * .4) * .35; value += Math.exp(-Math.hypot(x - cx, y - cy) * (20 + intensity * 35)) * (.25 + intensity * .35) / i; } return clamp01(value + Math.exp(-r * 4) * .25); }
    case "shader_vocal_topography": { const ridge = Math.sin(qx * (18 + scale * 45) + Math.sin(qy * 7 + phase) * (2 + shape * 6) + phase); const contour = .5 + .5 * Math.cos(qy * (24 + intensity * 38) + ridge * 2.5 - phase * 1.5); return clamp01((.5 + .5 * ridge) * (.2 + intensity * .6) + contour * .2); }
    case "shader_flux_tapestry": { const warp = Math.sin(qy * (7 + scale * 18) + phase) * (.04 + intensity * .1); const a1 = Math.abs(Math.sin((qx + warp) * (28 + shape * 65) + qy * 13 - phase * 1.7)); const b1 = Math.abs(Math.sin(qy * (24 + intensity * 58) - qx * 9 + phase * 1.1)); return clamp01((1 - Math.min(a1, b1)) * (.16 + intensity * .62) + .1); }
    case "shader_barcode_horizon": { const row = Math.floor(y * (9 + shape * 25)); const bars = (((x * (8 + scale * 34) + Math.sin(row * 2.17 + phase) * .2) % 1) > .48) ? 1 : 0; const scan = Math.exp(-Math.abs(((y * 2 + phase * .18) % 1) - .5) * (16 + intensity * 30)); return clamp01(bars * (.15 + intensity * .65) + scan * .25); }
    case "shader_microtonal_spiral": { const spiral = .5 + .5 * Math.sin(a * (7 + shape * 18) + Math.log(r) * (16 + scale * 34) - phase * 1.4); const helix = Math.exp(-Math.abs(r - (.12 + .08 * Math.sin(phase * .7))) * (24 + intensity * 38)); return clamp01(spiral * helix * (.2 + intensity * .6) + Math.exp(-r * 9) * .2); }
    case "shader_drop_ripple_atlas": { let value = 0; for (let i = 1; i < 6; i += 1) { const center = ((phase * (.12 + i * .025) + i * .17) % 1) * .48; value += Math.exp(-Math.abs(r - center) * (25 + intensity * 45)) * (.2 + intensity * .8) / i; } return clamp01(value + Math.exp(-r * 14) * .35); }
    case "shader_phase_weave": { let value = 0; for (let i = 1; i < 6; i += 1) { const line = Math.sin(qx * (10 + i * 7 + scale * 24) + phase * (i * .23 + 1)) + Math.sin(qy * (12 + i * 5 + shape * 18) - phase * (.7 + i * .11)); value += Math.exp(-Math.abs(line) * (8 + intensity * 18)) / i; } return clamp01(value * (.14 + intensity * .5)); }
    case "shader_harmonic_mandala": { const petals = 5 + shape * 18; let value = 0; for (let i = 1; i < 7; i += 1) { const ring = Math.exp(-Math.abs(r - (.08 + i * .05 + Math.sin(phase * (.5 + i * .08)) * .025)) * (20 + scale * 28)); value += ring * Math.pow(Math.max(0, Math.cos(a * (petals + i) + phase * (.4 + i * .07))), 4 + intensity * 8) / i; } return clamp01(value * (.18 + intensity * .7) + Math.exp(-r * 12) * .2); }
    case "shader_bass_vortex": { let value = 0; for (let i = 1; i < 7; i += 1) value += Math.exp(-Math.abs(Math.sin(Math.log(r) * (8 + i * 3 + scale * 18) + a * (4 + shape * 9) - phase * (i * .35 + 1))) * (6 + intensity * 18)) * Math.exp(-r * i * .8) / i; return clamp01(value * (.16 + intensity * .7) + Math.exp(-Math.abs(r - (.12 + ((phase * .08) % 1) * .42)) * (26 + intensity * 44)) * .55); }
    case "shader_treble_prism_rain": { let value = 0; for (let i = 1; i < 9; i += 1) { const col = Math.abs(((x * (5 + i * 2.4 + scale * 18) + Math.sin(i * 2.1 + phase) * .2) % 1) - .5); const fall = (y * (2 + i * .43) - phase * (.35 + i * .05) + i * .17) % 1; value += Math.exp(-col * (48 + intensity * 80)) * Math.pow(1 - fall, 2 + shape * 6) / i; } return clamp01(value * (.18 + intensity * .75) + (.5 + .5 * Math.cos((x + y) * (18 + shape * 44) + phase)) * .15); }
    case "shader_syncopated_lattice": { let value = 0; for (let i = 1; i < 8; i += 1) { const aa = Math.sin(qx * (9 + i * 5 + scale * 24) + phase * (1 + i * .09)); const bb = Math.sin(qy * (11 + i * 4 + shape * 20) - phase * (.7 + i * .11)); value += Math.exp(-Math.abs(aa * bb) * (10 + intensity * 24)) * (.5 + .5 * Math.sin(phase * i + qx * 3)) / i; } return clamp01(value * (.12 + intensity * .7) + Math.exp(-r * 7) * .3); }
    case "shader_drop_sonic_fracture": { let value = 0; for (let i = 1; i < 8; i += 1) { const edge = Math.abs(Math.sin(a * (4 + shape * 15) + r * (20 + i * 13 + scale * 30) - phase * i)); value += Math.exp(-edge * (7 + intensity * 18)) / i; } return clamp01(value * (.1 + intensity * .7) + Math.exp(-Math.abs(r - (((phase * .11) % 1) * .5)) * (32 + intensity * 50)) * .65); }
    case "shader_chroma_kaleido_engine": { const sector = 5 + shape * 19; const mirrored = Math.abs(((a + phase * .12) % (Math.PI * 2 / sector)) - Math.PI / sector); const ray = Math.pow(Math.max(0, Math.cos(mirrored * sector)), 3 + intensity * 8); const bands = .5 + .5 * Math.sin(r * (32 + scale * 70) - phase * 2 + Math.sin(a * 8)); return clamp01(ray * bands * (.12 + intensity * .6) + Math.exp(-r * (3 + intensity * 8)) * .45); }
    case "shader_melodic_orbital_score": { let value = 0; for (let i = 1; i < 8; i += 1) { const orbit = phase * (.45 + i * .08) + i * 1.73; const cx = .5 + Math.cos(orbit) * (.06 + i * .045 + scale * .12); const cy = .5 + Math.sin(orbit * (.7 + shape * .25)) * (.06 + i * .04); value += Math.exp(-Math.hypot(x - cx, y - cy) * (20 + intensity * 45)) / i; } return clamp01(value * (.18 + intensity * .7)); }
    case "shader_ambient_moire_tide": { let value = 0; for (let i = 1; i < 6; i += 1) { const wa = Math.sin(qx * (5 + i * 4 + scale * 16) + phase * i + Math.sin(qy * 6 + phase) * (1 + shape * 3)); const wb = Math.sin(qy * (7 + i * 5 + intensity * 18) - phase * .7 * i); value += (.5 + .5 * wa * wb) / i; } return clamp01(value * (.16 + intensity * .55) + .12); }
    case "shader_rhythm_circuit_city": { const depth = Math.max(.02, .58 - qy); const gx = 1 - Math.min(1, Math.abs(((qx / depth) * (4 + scale * 18) + phase * .12) % 1 - .5) * (18 + intensity * 36)); const gy = 1 - Math.min(1, Math.abs(((1 / depth + phase) * (2 + shape * 8)) % 1 - .5) * 15); const horizon = Math.exp(-Math.abs(qy + .08) * (24 + intensity * 42)); const towers = Math.pow(Math.max(0, Math.cos(qx * (18 + scale * 46) + Math.sin(phase) * 1.4)), 8 + shape * 10); return clamp01(horizon * (gx * gy * (.15 + intensity * .55) + towers * .35)); }
    case "shader_spectral_helix": { let value = 0; for (let i = 1; i < 7; i += 1) { const helix = Math.sin(a * (4 + i * 1.8 + shape * 9) + Math.log(r) * (12 + scale * 28) - phase * (1 + i * .09)); value += Math.exp(-Math.abs(helix) * (9 + intensity * 20)) * Math.exp(-r * i * .7) / i; } return clamp01(value * (.14 + intensity * .72) + Math.exp(-r * 11) * .3); }
    default: return 0;
  }
}
