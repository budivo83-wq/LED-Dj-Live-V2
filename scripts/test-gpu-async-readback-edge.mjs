import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";

const edge = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles]
  .filter(Boolean).map(dir => join(dir, "Microsoft/Edge/Application/msedge.exe")).find(existsSync);
assert.ok(edge, "Microsoft Edge is required");

const page = `<body><script type="module">
let report;
try {
  const rendererModule = await import('/gpu_renderer.js');
  const {LOCAL_MODULE_MANIFEST} = await import('/runtime/local_module_manifest.js');
  const bankRepresentatives = new Map();
  for(const file of LOCAL_MODULE_MANIFEST.l1_anims) {
    const animation = await import('/l1_anims/' + file);
    const bank = rendererModule.gpuSceneBankId(animation.gpu);
    if(!bankRepresentatives.has(bank)) bankRepresentatives.set(bank,animation.gpu);
  }
  const renderer = rendererModule.createShaderSceneRenderer(document.createElement('canvas'), {
    webgl2:true, asyncReadbackWorker:true
  });
  if(!renderer?.supportsAsyncReadback) throw Error('WebGL2/PBO worker readback unavailable');
  renderer.resize(24,8);
  const makeLayer = (gpu, mix=1) => ({
    gpu, params:[.42,.63,.57,.71], time:.73, beat:.37, master:1, visibility:1, mix,
    paletteFile:'aurora_voltage.js', manualPalette:{enabled:false,count:0,colors:new Float32Array(9)}
  });
  const makeScene = gpu => ({
    enabled:true,width:30,height:10,time:.73,beat:.37,cross:0,master:1,gamma:1,contrast:1,
    brightnessLimit:1,blendMode:'add',layers:[makeLayer(gpu),makeLayer(gpu,0)]
  });
  let scene = null;
  for(const gpu of bankRepresentatives.values()) {
    scene = makeScene(gpu);
    if(!renderer.drawShaderScene(scene)) throw Error('WebGL2 scene draw failed for bank '+rendererModule.gpuSceneBankId(gpu));
  }
  if(!scene) throw Error('GPU animation bank catalog is empty');
  const reference = Uint8Array.from(renderer.readFrame());
  const asyncCallsMs = [];
  const requestAsyncFrame = () => {
    const started = performance.now();
    const next = renderer.readFrameAsync();
    asyncCallsMs.push(performance.now() - started);
    return next;
  };
  let result = requestAsyncFrame();
  let polls = 0;
  const deadline = performance.now() + 5000;
  while(!result.frame && performance.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve,16));
    polls += 1;
    if(!renderer.drawShaderScene(scene)) throw Error('WebGL2 scene redraw failed');
    result = requestAsyncFrame();
    if(!result.supported) throw Error('WebGL2/PBO worker readback failed');
  }
  if(!result.frame) throw Error('WebGL2/PBO worker readback timed out');
  if(result.frame.length !== reference.length) throw Error('async GPU frame length mismatch');
  for(let i=0;i<reference.length;i++) if(result.frame[i] !== reference[i]) {
    throw Error('async GPU pixels differ from synchronous readback at byte '+i);
  }
  report = {
    ok:true,renderer:'WebGL2/PBO+worker',shaderBanks:bankRepresentatives.size,frameBytes:result.frame.length,
    asyncCallMaxMs:Number(Math.max(...asyncCallsMs).toFixed(3)),polls
  };
} catch(error) {
  report = {ok:false,error:String(error?.stack || error)};
}
await fetch('/result',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(report)});
</script>`;

let finish;
const outcome = new Promise(resolve => { finish = resolve; });
let resultReceived = false;
const publicRoot = new URL("../public/", import.meta.url);
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if(url.pathname === "/result" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    res.end();
    resultReceived = true;
    try { finish(JSON.parse(body)); } catch(error) { finish({ok:false,error:String(error)}); }
    return;
  }
  if(url.pathname === "/") { res.setHeader("Content-Type","text/html"); res.end(page); return; }
  if(!/^\/(gpu_renderer|shader_anim_engine)\.js$/.test(url.pathname)
    && !/^\/runtime\/(local_module_manifest|audio_reactive_state|audio_router|audio_modulation_engine|scene_bank_key|parallel_shader_compile|gpu_readback_worker|gpu_readback_convert)\.js$/.test(url.pathname)
    && !/^\/l1_anims\/[a-z0-9_]+\.js$/.test(url.pathname)) {
    res.statusCode = 404; res.end(); return;
  }
  res.setHeader("Content-Type","text/javascript");
  res.end(readFileSync(new URL("." + url.pathname, publicRoot), "utf8"));
});
server.listen(0,"127.0.0.1");
await once(server,"listening");
const profile = mkdtempSync(join(tmpdir(),"led-gpu-async-readback-"));
const browser = spawn(edge,[
  "--headless=new","--no-first-run","--disable-background-networking","--disable-extensions",
  "--disable-gpu-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader",
  "--user-data-dir="+profile,"http://127.0.0.1:"+server.address().port+"/"
],{stdio:"ignore",windowsHide:true});
let timer;
try {
  const result = await Promise.race([
    outcome,
    new Promise(resolve => {
      browser.once("error",error=>resolve({ok:false,error:String(error)}));
      browser.once("exit",(code,signal)=>{
        if(!resultReceived) resolve({ok:false,error:`Edge exited before test result (${code ?? "?"}/${signal || "-"})`});
      });
    }),
    new Promise(resolve=>{timer=setTimeout(()=>resolve({ok:false,error:"WebGL2 async readback test timed out"}),60000);})
  ]);
  assert.equal(result.ok,true,result.error);
  console.log(JSON.stringify(result));
} finally {
  clearTimeout(timer);
  const browserExit = browser.exitCode === null
    ? once(browser,"exit").catch(() => [])
    : Promise.resolve();
  browser.kill();
  await Promise.race([browserExit,new Promise(resolve=>setTimeout(resolve,2500))]);
  server.close();
  server.closeAllConnections();
  rmSync(profile,{recursive:true,force:true,maxRetries:8,retryDelay:500});
}
