import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { LOCAL_MODULE_MANIFEST } from "../public/runtime/local_module_manifest.js";

const edge = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles]
  .filter(Boolean).map(dir => join(dir, "Microsoft/Edge/Application/msedge.exe")).find(existsSync);
assert.ok(edge, "Microsoft Edge is required");
const argValue = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const bankOffset = Math.max(0, Number.parseInt(argValue("bank-offset") || "0", 10));
const bankLimit = Math.max(1, Number.parseInt(argValue("bank-limit") || "3", 10));
const setOffset = Math.max(0, Number.parseInt(argValue("set-offset") || "0", 10));
const setLimit = Math.max(1, Number.parseInt(argValue("set-limit") || "1000", 10));
const page = `<body><script type="module">
let report;
try {
  const files = ${JSON.stringify(LOCAL_MODULE_MANIFEST.l1_anims)};
  const rendererModule = await import('/gpu_renderer.js');
  const modules = [];
  for (const file of files) modules.push(await import('/l1_anims/' + file));
  const reps = new Map();
  for (const animation of modules) {
    const bank = rendererModule.gpuSceneBankId(animation.gpu);
    if (!reps.has(bank)) reps.set(bank, animation.gpu);
  }
  const allBanks = Array.from(reps.keys()).sort((a,b) => a - b);
  const banks = allBanks.slice(${bankOffset}, ${bankOffset + bankLimit});
  if (!banks.length) throw Error('empty transition bank batch');
  const sets = [];
  const collect = (start, selected) => {
    if (selected.length) sets.push([...selected]);
    if (selected.length >= 3) return;
    for (let index = start; index < banks.length; index++) {
      selected.push(banks[index]); collect(index + 1, selected); selected.pop();
    }
  };
  collect(0, []);
  const selectedSets = sets.slice(${setOffset}, ${setOffset + setLimit});
  if (!selectedSets.length) throw Error('empty transition set batch');
  const canvas = document.createElement('canvas');
  const renderer = rendererModule.createShaderSceneRenderer(canvas, {asynchronousCompile:false});
  if (!renderer) throw Error('scene WebGL unavailable');
  renderer.resize(96, 64);
  const layer = gpu => ({gpu, params:[.42,.63,.57,.71], time:.73, beat:.37, master:1,
    visibility:1, mix:1, paletteFile:'aurora_voltage.js', manualPalette:{enabled:false,count:0,colors:new Float32Array(9)}});
  const scene = (a,b,c) => ({enabled:true,width:30,height:10,time:.73,beat:.37,cross:0,master:1,gamma:1,
    brightnessLimit:1,blendMode:'add',layers:[{...layer(a),transition:c ? {...layer(c),progress:.5} : null},{...layer(b),mix:0}]});
  for (const set of selectedSets) {
    if (!renderer.warmupShaderScene(scene(reps.get(set[0]), reps.get(set[1] ?? set[0]), set[2] ? reps.get(set[2]) : null))) {
      throw Error('transition warmup failed: ' + set.join(','));
    }
  }
  rendererModule.resetGpuShaderStats();
  for (const set of selectedSets) {
    const a = reps.get(set[0]); const b = reps.get(set[1] ?? set[0]); const c = set[2] ? reps.get(set[2]) : a;
    if (!renderer.drawShaderScene(scene(a,b,c))) throw Error('transition draw failed: ' + set.join(','));
    if (!renderer.drawShaderScene(scene(b,a,c))) throw Error('reverse transition draw failed: ' + set.join(','));
  }
  const stats = rendererModule.getGpuShaderStats();
  if (stats.compileCount !== 0) throw Error('transition batch compiled after warmup: ' + stats.compileCount);
  report = {ok:true,files:files.length,banks:banks.length,sets:selectedSets.length,setOffset:${setOffset},cacheHits:stats.cacheHits};
} catch (error) { report = {ok:false,error:String(error?.stack || error)}; }
const resultPayload = JSON.stringify(report);
try {
  await fetch('/result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: resultPayload, keepalive: true });
} catch (error) {
  try { navigator.sendBeacon('/result', new Blob([resultPayload], { type: 'application/json' })); } catch {}
  throw error;
}
</script>`;

let finish;
let resultReceived = false;
const outcome = new Promise(resolve => { finish = resolve; });
const publicRoot = new URL("../public/", import.meta.url);
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (url.pathname === "/result" && req.method === "POST") {
    let body = ""; for await (const chunk of req) body += chunk;
    res.end();
    if (resultReceived) return;
    resultReceived = true;
    try {
      const result = JSON.parse(body);
      finish(result && typeof result.ok === "boolean" ? result : { ok: false, error: "invalid WebGL result envelope" });
    } catch (error) {
      finish({ ok: false, error: `malformed WebGL result JSON: ${error.message}` });
    }
    return;
  }
  if (url.pathname === "/") { res.setHeader("Content-Type", "text/html"); res.end(page); return; }
  if (!/^\/(gpu_renderer|shader_anim_engine)\.js$/.test(url.pathname)
    && !/^\/runtime\/(audio_reactive_state|audio_router|audio_modulation_engine|scene_bank_key|parallel_shader_compile)\.js$/.test(url.pathname)
    && !/^\/l1_anims\/[a-z0-9_]+\.js$/.test(url.pathname)) { res.statusCode = 404; res.end(); return; }
  res.setHeader("Content-Type", "text/javascript");
  res.end(readFileSync(new URL("." + url.pathname, publicRoot)));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const profile = mkdtempSync(join(tmpdir(), "led-transition-batch-"));
let stdout = "";
let stderr = "";
const browser = spawn(edge, ["--headless=new", "--no-first-run", "--disable-background-networking",
  "--disable-extensions", "--disable-gpu-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
  "--user-data-dir=" + profile, "http://127.0.0.1:" + server.address().port], {stdio:["ignore","pipe","pipe"], windowsHide:true});
browser.stdout?.on("data", chunk => { stdout = (stdout + chunk.toString()).slice(-4000); });
browser.stderr?.on("data", chunk => { stderr = (stderr + chunk.toString()).slice(-4000); });
let timer;
let earlyExitTimer;
try {
  const result = await Promise.race([outcome, new Promise(resolve => {
    browser.once("error", error => resolve({ok:false,error:String(error)}));
    browser.once("exit", (code, signal) => {
      const error = `WebGL runner exited before /result (code=${code ?? "?"}, signal=${signal || "-"})\nstdout=${stdout || "<empty>"}\nstderr=${stderr || "<empty>"}`;
      if (code === 0 && !resultReceived) {
        earlyExitTimer = setTimeout(() => {
          if (!resultReceived) resolve({ ok: false, error: `${error}\n(grace period expired)` });
        }, 5000);
        return;
      }
      resolve({ ok: false, error });
    });
  }), new Promise(resolve => {
    timer = setTimeout(() => resolve({ok:false,error:"timeout"}), 120000);
  })]);
  assert.equal(result.ok, true, result.error);
  console.log(JSON.stringify(result));
} finally {
  clearTimeout(timer); clearTimeout(earlyExitTimer); browser.kill(); server.close(); server.closeAllConnections();
}
