import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";

const edge = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles]
  .filter(Boolean).map(dir => join(dir, "Microsoft/Edge/Application/msedge.exe")).find(existsSync);
assert.ok(edge, "Microsoft Edge is required");

const page = `<body><script type="module">
let report;
try {
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  let webglContexts = 0;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    if ((type === 'webgl' || type === 'experimental-webgl') && !this.__auditWebglCounted) {
      this.__auditWebglCounted = true;
      webglContexts++;
    }
    return originalGetContext.call(this, type, ...args);
  };
  const rendererModule = await import('/gpu_renderer.js');
  const {LOCAL_MODULE_MANIFEST} = await import('/runtime/local_module_manifest.js');
  const files = LOCAL_MODULE_MANIFEST.l1_anims;
  const modules = [];
  for (const file of files) modules.push(await import('/l1_anims/' + file));
  await fetch('/progress?phase=modules');

  const thumbStartContexts = webglContexts;
  const missingThumbs = [];
  for (let index = 0; index < modules.length; index++) {
    const canvas = document.createElement('canvas');
    canvas.width = 72; canvas.height = 48;
    const ok = rendererModule.renderShaderLayerCanvas(canvas, modules[index].gpu, {
      time: .37 + index * .01, beat: .37, params: [.42,.63,.57,.71]
    });
    const pixels = canvas.getContext('2d').getImageData(0,0,72,48).data;
    let energy = 0;
    for(let p=0;p<pixels.length;p+=4) energy += pixels[p]+pixels[p+1]+pixels[p+2];
    if(!ok || energy === 0) missingThumbs.push(files[index]);
  }
  const thumbnailWebglContexts = webglContexts - thumbStartContexts;
  if(thumbnailWebglContexts !== 1) throw Error('thumbnail WebGL contexts: '+thumbnailWebglContexts);
  if(missingThumbs.length) throw Error('missing thumbnails: '+missingThumbs.join(','));
  await fetch('/progress?phase=thumbnails');

  const canvas = document.createElement('canvas');
  const renderer = rendererModule.createShaderSceneRenderer(canvas);
  if(!renderer) throw Error('scene WebGL unavailable');
  renderer.resize(96,64);
  const makeLayer = (gpu, mix=1) => ({
    gpu, params:[.42,.63,.57,.71], time:0, master:1, visibility:1, mix,
    paletteFile:'neon.js', manualPalette:{enabled:false,count:0,colors:new Float32Array(9)}
  });
  const makeScene = (l1,l2=modules[0].gpu) => ({
    enabled:true,width:30,height:10,time:0,beat:0,cross:0,master:1,gamma:1,
    brightnessLimit:1,blendMode:'add',layers:[makeLayer(l1,1),makeLayer(l2,0)]
  });
  const staticGpu = [];
  const blackGpu = [];
  for(let index=0;index<modules.length;index++) {
    const snapshots = [];
    for(const time of [.37,1.19,2.13]) {
      const scene = makeScene(modules[index].gpu);
      scene.time=time; scene.layers[0].time=time; scene.layers[1].time=time;
      if(!renderer.drawShaderScene(scene)) throw Error('draw failed: '+files[index]);
      snapshots.push(Uint8Array.from(renderer.readFrame()));
    }
    const energy = snapshots[0].reduce((sum,value)=>sum+value,0);
    let difference = 0;
    for(let frame=1;frame<snapshots.length;frame++) {
      difference = Math.max(difference, snapshots[0].reduce(
        (sum,value,pixel)=>sum+Math.abs(value-snapshots[frame][pixel]),0));
    }
    if(energy === 0) blackGpu.push(files[index]);
    if(difference < 64) staticGpu.push(files[index]);
  }
  if(blackGpu.length) throw Error('black GPU animations: '+blackGpu.join(','));
  if(staticGpu.length) throw Error('static GPU animations: '+staticGpu.join(','));
  await fetch('/progress?phase=animations');

  const reps = new Map();
  for(const animation of modules) {
    const bank = rendererModule.gpuSceneBankId(animation.gpu);
    if(!reps.has(bank)) reps.set(bank, animation.gpu);
  }
  const banks = Array.from(reps.keys()).sort((a,b)=>a-b);
  const sets = [];
  const collect = (start, selected) => {
    if(selected.length) sets.push([...selected]);
    if(selected.length >= 3) return;
    for(let i=start;i<banks.length;i++) { selected.push(banks[i]); collect(i+1,selected); selected.pop(); }
  };
  collect(0,[]);
  const transition = (gpu) => ({...makeLayer(gpu),progress:.5});
  for(const set of sets) {
    const scene = makeScene(reps.get(set[0]), reps.get(set[1] ?? set[0]));
    if(set[2] !== undefined) scene.layers[0].transition = transition(reps.get(set[2]));
    if(!renderer.warmupShaderScene(scene)) throw Error('transition warmup failed: '+set.join(','));
  }
  await fetch('/progress?phase=warmup');
  rendererModule.resetGpuShaderStats();
  for(const a of banks) for(const b of banks) for(const c of banks) {
    const scene = makeScene(reps.get(a), reps.get(b));
    scene.layers[0].transition = transition(reps.get(c));
    if(!renderer.drawShaderScene(scene)) throw Error('cold L1 transition '+[a,b,c].join(','));
    delete scene.layers[0].transition;
    scene.layers[1].transition = transition(reps.get(c));
    if(!renderer.drawShaderScene(scene)) throw Error('cold L2 transition '+[a,b,c].join(','));
  }
  const stats = rendererModule.getGpuShaderStats();
  if(stats.compileCount !== 0) throw Error('runtime transition compiled '+stats.compileCount+' shaders');
  report = {ok:true,animations:files.length,banks:banks.length,programSets:sets.length,
    thumbnailWebglContexts,transitionCacheHits:stats.cacheHits};
} catch(error) {
  report = {ok:false,error:String(error?.stack || error)};
}
await fetch('/result',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(report)});
</script>`;

let finish;
const outcome = new Promise(resolve => { finish = resolve; });
const publicRoot = new URL("../public/", import.meta.url);
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (url.pathname === "/result" && req.method === "POST") {
    let body = ""; for await (const chunk of req) body += chunk;
    res.end(); finish(JSON.parse(body)); return;
  }
  if (url.pathname === "/progress") {
    console.log("[animation-audit] " + url.searchParams.get("phase"));
    res.end(); return;
  }
  if (url.pathname === "/") {
    res.setHeader("Content-Type", "text/html"); res.end(page); return;
  }
  if (!/^\/(gpu_renderer|shader_anim_engine)\.js$/.test(url.pathname)
    && !/^\/runtime\/local_module_manifest\.js$/.test(url.pathname)
    && !/^\/l1_anims\/[a-z0-9_]+\.js$/.test(url.pathname)) {
    res.statusCode = 404; res.end(); return;
  }
  const file = new URL("." + url.pathname, publicRoot);
  res.setHeader("Content-Type", "text/javascript");
  res.end(readFileSync(file));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const profile = mkdtempSync(join(tmpdir(), "led-animation-audit-"));
const browser = spawn(edge, [
  "--headless=new", "--remote-debugging-port=0", "--no-first-run",
  "--disable-background-networking", "--disable-extensions",
  "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
  "--user-data-dir=" + profile,
  "http://127.0.0.1:" + server.address().port
], { stdio: "ignore", windowsHide: true });
let timer;
try {
  const result = await Promise.race([
    outcome,
    new Promise(resolve => { timer = setTimeout(() => resolve({ok:false,error:"timeout"}), 240000); })
  ]);
  assert.equal(result.ok, true, result.error);
  console.log(JSON.stringify(result));
} finally {
  clearTimeout(timer);
  browser.kill();
  server.close();
  server.closeAllConnections();
}
