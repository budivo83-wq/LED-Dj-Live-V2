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
const offset = Math.max(0, Number.parseInt(argValue("offset") || process.env.WEBGL_BATCH_OFFSET || "0", 10));
const limit = Math.max(1, Number.parseInt(argValue("limit") || process.env.WEBGL_BATCH_LIMIT || "10", 10));
const timeoutMs = Math.max(1000, Number.parseInt(argValue("timeout-ms") || "90000", 10));
const width = Math.max(1, Number.parseInt(argValue("width") || "96", 10));
const height = Math.max(1, Number.parseInt(argValue("height") || "64", 10));
const prewarm = process.argv.includes("--prewarm");
const reverse = process.argv.includes("--reverse");
const discardFirstRead = process.argv.includes("--discard-first-read");
const deferReadback = process.argv.includes("--defer-readback");
const nativeGpu = process.argv.includes("--native-gpu");
const selectedFiles = LOCAL_MODULE_MANIFEST.l1_anims.slice(offset, offset + limit);
const files = reverse ? selectedFiles.reverse() : selectedFiles;
assert.ok(files.length, `No L1 shaders in batch offset=${offset} limit=${limit}`);

const page = `<body><script type="module">
let report;
try {
  const files = ${JSON.stringify(files)};
  const width = ${width};
  const height = ${height};
  const rendererModule = await import('/gpu_renderer.js');
  const modules = [];
  for (const file of files) modules.push(await import('/l1_anims/' + file));
  const canvas = document.createElement('canvas');
  const renderer = rendererModule.createShaderSceneRenderer(canvas, { asynchronousCompile:false });
  if (!renderer) throw Error('scene WebGL unavailable');
  renderer.resize(width, height);
  const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
  if (!gl) throw Error('WebGL context unavailable for readback profile');
  const profileRgba = new Uint8Array(width * height * 4);
  const profileRgb = new Uint8Array(width * height * 3);
  const layer = (gpu, time=.73) => ({gpu, params:[.42,.63,.57,.71], time, beat:.37, master:1,
    visibility:1, mix:1, paletteFile:'aurora_voltage.js', manualPalette:{enabled:false,count:0,colors:new Float32Array(9)}});
  const scene = (gpu, time=.73) => ({enabled:true,width,height,time,beat:.37,cross:0,master:1,gamma:1,
    brightnessLimit:1,blendMode:'add',layers:[layer(gpu,time),layer(gpu,time)]});
  let prewarmMs = 0;
  if (${prewarm}) {
    const prewarmStart = performance.now();
    for (const animation of modules) {
      if (!renderer.warmupShaderScene(scene(animation.gpu))) throw Error('prewarm failed: ' + animation.meta?.name);
    }
    prewarmMs = performance.now() - prewarmStart;
  }
  const energy = pixels => pixels.reduce((sum,value) => sum + value, 0);
  const drawMs = [];
  const readbackMs = [];
  const steadyDrawMs = [];
  const steadyReadbackMs = [];
  const directReadMs = [];
  const rgbaCopyMs = [];
  const coldReadSamples = [];
  const steadyReadSamples = [];
  const thumbnailParallelSupported = Boolean(
    document.createElement('canvas').getContext('webgl')?.getExtension('KHR_parallel_shader_compile')
  );
  const percentile = (values, fraction) => {
    const sorted = [...values].sort((a,b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] || 0;
  };
  const failures = [];
  for (let index = 0; index < modules.length; index++) {
    const thumb = document.createElement('canvas');
    thumb.width = 72; thumb.height = 48;
    let compilePending = false;
    const thumbOptions = {
      nonBlocking:true,
      onCompilePending:pending=>{compilePending=pending;},
      time:.37 + index * .01, beat:.37, params:[.42,.63,.57,.71]
    };
    let ok = rendererModule.renderShaderLayerCanvas(thumb, modules[index].gpu, thumbOptions);
    const compileDeadline = performance.now() + 1850;
    while(!ok && compilePending && performance.now()<compileDeadline) {
      await new Promise(resolve=>setTimeout(resolve,16));
      compilePending = false;
      ok = rendererModule.renderShaderLayerCanvas(thumb, modules[index].gpu, thumbOptions);
    }
    const thumbPixels = thumb.getContext('2d').getImageData(0,0,72,48).data;
    if (thumbnailParallelSupported && (!ok || energy(thumbPixels) === 0)) failures.push(files[index] + ':thumbnail');
    if (${discardFirstRead}) {
      renderer.drawShaderScene(scene(modules[index].gpu));
      renderer.readFrame();
    }
    const drawStart = performance.now();
    if (!renderer.drawShaderScene(scene(modules[index].gpu))) failures.push(files[index] + ':scene');
    drawMs.push(performance.now() - drawStart);
    if (${deferReadback}) await new Promise(resolve => requestAnimationFrame(resolve));
    const readStart = performance.now();
    const first = Uint8Array.from(renderer.readFrame());
    readbackMs.push(performance.now() - readStart);
    coldReadSamples.push({file:files[index],ms:readbackMs.at(-1)});
    const changed = scene(modules[index].gpu, 1.19);
    const steadyDrawStart = performance.now();
    renderer.drawShaderScene(changed);
    steadyDrawMs.push(performance.now() - steadyDrawStart);
    if (${deferReadback}) await new Promise(resolve => requestAnimationFrame(resolve));
    const directReadStart = performance.now();
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, profileRgba);
    directReadMs.push(performance.now() - directReadStart);
    const copyStart = performance.now();
    for (let y = 0; y < height; y += 1) {
      const sourceRow = height - 1 - y;
      for (let x = 0; x < width; x += 1) {
        const source = (sourceRow * width + x) * 4;
        const target = (y * width + x) * 3;
        profileRgb[target] = profileRgba[source];
        profileRgb[target + 1] = profileRgba[source + 1];
        profileRgb[target + 2] = profileRgba[source + 2];
      }
    }
    rgbaCopyMs.push(performance.now() - copyStart);
    const steadyReadStart = performance.now();
    const second = Uint8Array.from(renderer.readFrame());
    steadyReadbackMs.push(performance.now() - steadyReadStart);
    steadyReadSamples.push({file:files[index],ms:steadyReadbackMs.at(-1)});
    const delta = first.reduce((sum,value,pixel) => sum + Math.abs(value-second[pixel]),0);
    if (delta < 64) failures.push(files[index] + ':static');
  }
  if (failures.length) throw Error('batch failures: ' + failures.join(','));
  report = {ok:true,offset:${offset},limit:${limit},count:files.length,width,height,
    renderer:gl.getParameter(gl.RENDERER),version:gl.getParameter(gl.VERSION),vendor:gl.getParameter(gl.VENDOR),
    thumbnailParallelSupported,
    deferReadback:${deferReadback},nativeGpu:${nativeGpu},prewarm:${prewarm},reverse:${reverse},discardFirstRead:${discardFirstRead},prewarmMs,files,
    drawMs:{median:percentile(drawMs,.5),p95:percentile(drawMs,.95),max:Math.max(...drawMs)},
    readbackMs:{median:percentile(readbackMs,.5),p95:percentile(readbackMs,.95),max:Math.max(...readbackMs)},
    steadyDrawMs:{median:percentile(steadyDrawMs,.5),p95:percentile(steadyDrawMs,.95),max:Math.max(...steadyDrawMs)},
    steadyReadbackMs:{median:percentile(steadyReadbackMs,.5),p95:percentile(steadyReadbackMs,.95),max:Math.max(...steadyReadbackMs)},
    directReadMs:{median:percentile(directReadMs,.5),p95:percentile(directReadMs,.95),max:Math.max(...directReadMs)},
    rgbaCopyMs:{median:percentile(rgbaCopyMs,.5),p95:percentile(rgbaCopyMs,.95),max:Math.max(...rgbaCopyMs)},
    coldReadOutliers:coldReadSamples.sort((a,b) => b.ms - a.ms).slice(0,5),
    steadyReadOutliers:steadyReadSamples.sort((a,b) => b.ms - a.ms).slice(0,5)};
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
const profile = mkdtempSync(join(tmpdir(), "led-animation-batch-"));
let stdout = "";
let stderr = "";
const browserArgs = ["--headless=new", "--no-first-run", "--disable-background-networking", "--disable-extensions"];
if (!nativeGpu) browserArgs.push("--disable-gpu-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader");
browserArgs.push("--user-data-dir=" + profile, "http://127.0.0.1:" + server.address().port);
const browser = spawn(edge, browserArgs, {stdio:["ignore","pipe","pipe"], windowsHide:true});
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
    timer = setTimeout(() => resolve({
      ok: false,
      error: `timeout after ${timeoutMs}ms\nstdout=${stdout || "<empty>"}\nstderr=${stderr || "<empty>"}`
    }), timeoutMs);
  })]);
  assert.equal(result.ok, true, result.error);
  console.log(JSON.stringify(result));
} finally {
  clearTimeout(timer); clearTimeout(earlyExitTimer); browser.kill(); server.close(); server.closeAllConnections();
}
