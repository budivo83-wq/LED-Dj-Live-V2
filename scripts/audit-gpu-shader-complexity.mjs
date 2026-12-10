import { LOCAL_MODULE_MANIFEST } from "../public/runtime/local_module_manifest.js";

const metrics = [];
for (const file of LOCAL_MODULE_MANIFEST.l1_anims) {
  const module = await import(`../public/l1_anims/${file}`);
  const code = String(module.gpu?.code || "");
  const count = pattern => (code.match(pattern) || []).length;
  metrics.push({
    file,
    bytes: code.length,
    loops: count(/\bfor\s*\(/g),
    trig: count(/\b(sin|cos|tan|pow|exp|sqrt|log|atan|length)\s*\(/g),
    noise: count(/\b(noise|fbm|hash|smoothstep)\b/g),
    audio: count(/\baudio[A-Z][A-Za-z0-9_]*\s*\(/g),
  });
}

const score = item => item.loops * 12 + item.trig * 2 + item.noise * 3 + item.audio;
const ranked = metrics.map(item => ({...item, score:score(item)}))
  .sort((a,b) => b.score - a.score || b.bytes - a.bytes);
console.log(`GPU_SHADER_COMPLEXITY: PASS ${JSON.stringify({count:metrics.length,top:ranked.slice(0,10)})}`);
