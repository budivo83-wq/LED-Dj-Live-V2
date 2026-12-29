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
const smoke = process.argv.includes('--scene-smoke');
const nativeGpu = process.argv.includes('--native-gpu');
const thumbnailOnly = process.argv.includes('--thumbnail-only');

const page = `<body><script type="module">
let report;
try {
  await fetch('/progress?phase=boot');
  const shaderWarnings = [];
  const originalWarn = console.warn.bind(console);
  console.warn = (...args) => {
    shaderWarnings.push(args.map(value => String(value)).join(' ').slice(0, 500));
    if (shaderWarnings.length > 12) shaderWarnings.shift();
    originalWarn(...args);
  };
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
  const files = ${smoke}
    ? LOCAL_MODULE_MANIFEST.l1_anims.filter((file) => file === 'shader_fractal_wave.js')
    : LOCAL_MODULE_MANIFEST.l1_anims;
  const modules = [];
  for (const file of files) modules.push(await import('/l1_anims/' + file));
  await fetch('/progress?phase=modules');

  const thumbProbe = document.createElement('canvas');
  const thumbGl = thumbProbe.getContext('webgl') || thumbProbe.getContext('experimental-webgl');
  const thumbnailParallelSupported = Boolean(thumbGl?.getExtension('KHR_parallel_shader_compile'));
  const thumbStartContexts = webglContexts;
  const missingThumbs = [];
  const thumbnailDiagnostics = [];
  let renderedThumbnails = 0;
  for (let index = 0; index < modules.length; index++) {
    const canvas = document.createElement('canvas');
    canvas.width = 72; canvas.height = 48;
    let compilePending = false;
    const options = {
      nonBlocking: true,
      onCompilePending: pending => { compilePending = pending; },
      time: .37 + index * .01, beat: .37, params: [.42,.63,.57,.71]
    };
    let ok = rendererModule.renderShaderLayerCanvas(canvas, modules[index].gpu, options);
    const compileDeadline = performance.now() + 1850;
    while (!ok && compilePending && performance.now() < compileDeadline) {
      await new Promise(resolve => setTimeout(resolve, 16));
      compilePending = false;
      ok = rendererModule.renderShaderLayerCanvas(canvas, modules[index].gpu, options);
    }
    const pixels = canvas.getContext('2d').getImageData(0,0,72,48).data;
    let energy = 0;
    for(let p=0;p<pixels.length;p+=4) energy += pixels[p]+pixels[p+1]+pixels[p+2];
    if(ok && energy > 0) renderedThumbnails++;
    if(!ok || energy === 0) thumbnailDiagnostics.push({file:files[index],ok,energy,compilePending});
    if(thumbnailParallelSupported && (!ok || energy === 0)) missingThumbs.push(files[index]);
  }
  const thumbnailWebglContexts = webglContexts - thumbStartContexts;
  if(thumbnailWebglContexts !== 1) throw Error('thumbnail WebGL contexts: '+thumbnailWebglContexts);
  if(missingThumbs.length) throw Error('missing thumbnails: '+JSON.stringify({
    missing:missingThumbs,diagnostics:thumbnailDiagnostics.slice(0,5),warnings:shaderWarnings
  }));
  await fetch('/progress?phase=thumbnails');

  if (${thumbnailOnly}) {
    report = {ok:true,animations:files.length,thumbnailWebglContexts,
      thumbnailParallelSupported,renderedThumbnails};
  } else {
  const canvas = document.createElement('canvas');
  const renderer = rendererModule.createShaderSceneRenderer(canvas, { asynchronousCompile:false });
  if(!renderer) throw Error('scene WebGL unavailable');
  renderer.resize(96,64);
  const makeLayer = (gpu, mix=1) => ({
    gpu, params:[.42,.63,.57,.71], time:0, master:1, visibility:1, mix,
    paletteFile:'aurora_voltage.js', manualPalette:{enabled:false,count:0,colors:new Float32Array(9)}
  });
  const makeScene = (l1,l2=modules[0].gpu) => ({
    enabled:true,width:30,height:10,time:0,beat:0,cross:0,master:1,gamma:1,
    brightnessLimit:1,blendMode:'add',layers:[makeLayer(l1,1),makeLayer(l2,0)]
  });
  const capture = scene => {
    if (!renderer.drawShaderScene(scene)) throw Error('scene draw failed');
    return Uint8Array.from(renderer.readFrame());
  };
  const delta = (a,b) => a.reduce((sum,value,index) => sum + Math.abs(value-b[index]),0);
  const audioModuleIndex = files.indexOf('shader_prism_field.js');
  const audioGpu = audioModuleIndex >= 0 ? modules[audioModuleIndex].gpu : modules[0].gpu;
  const secondaryGpu = modules[1]?.gpu || modules[0].gpu;
  const current = makeScene(audioGpu);
  current.layers[0].time = .73;
  const currentPixels = capture(current);
  const previous = {...makeLayer(secondaryGpu),time:1.13,progress:0};
  const previousScene = {...current,layers:[previous,current.layers[1]]};
  const previousPixels = capture(previousScene);
  const fading = {...current,layers:[{...current.layers[0],transition:previous},current.layers[1]]};
  if(delta(capture(fading),previousPixels)>currentPixels.length) throw Error('fade start differs from previous scene');
  fading.layers[0].transition = {...previous,progress:1};
  if(delta(capture(fading),currentPixels)>currentPixels.length) throw Error('fade end differs from current scene');
  fading.layers[0].transition = {...previous,progress:.5};
  const halfway = capture(fading);
  if(delta(halfway,currentPixels)<64 || delta(halfway,previousPixels)<64) throw Error('fade midpoint is not animated');
  const audioScene = {...current,
    audio:{enabled:true,bass:1,mid:.7,treble:.8,energy:1,beatPulse:1,onset:1},
    shaderAudio:{bass:1,mid:.7,treble:.8,energy:1,beatPulse:1,onset:1,impact:1,air:1,groove:1},
    shaderTargets:{shaderParam0:1,shaderParam1:.8,shaderParam2:.7,shaderParam3:1}
  };
  if(delta(capture(audioScene),currentPixels)<64) throw Error('live audio uniforms do not affect shader pixels');
  if(delta(capture({...audioScene,audio:{enabled:false},shaderAudio:{},shaderTargets:{}}),currentPixels)>currentPixels.length) throw Error('audio disable must restore baseline');
  const blendScene = {...current,blendMode:'multiply',layers:[current.layers[0],{...makeLayer(secondaryGpu,.6),time:1.13}]};
  const blendCurrent = capture(blendScene);
  const blendPrevious = capture({...blendScene,blendMode:'add'});
  if(delta(capture({...blendScene,blendTransition:{mode:'add',progress:0}}),blendPrevious)>currentPixels.length) throw Error('blend start mismatch');
  if(delta(capture({...blendScene,blendTransition:{mode:'add',progress:1}}),blendCurrent)>currentPixels.length) throw Error('blend end mismatch');
  if(delta(capture({...blendScene,blendTransition:{mode:'multiply',progress:.5}}),blendCurrent)>currentPixels.length) throw Error('identical blend mode must preserve pixels');
  await fetch('/progress?phase=fade-audio-pixels');
  const referenceModule = await import('/gpu_renderer.js?unpruned=1');
  const referenceRenderer = referenceModule.createShaderSceneRenderer(document.createElement('canvas'), { asynchronousCompile:false });
  referenceRenderer.resize(96,64);
  let zeroWeightCases = 0;
  for (const layerIndex of [0,1]) for (const zeroField of ['mix','master','visibility']) {
    for (const mode of ['none','invert','strobe']) for (const audio of [{enabled:false},audioScene.audio]) {
      const testScene = {...blendScene,audio,fx1:{flash:true,mode,amount:.6},fx2:{flash:true,mode,amount:.6},
        layers:blendScene.layers.map(layer=>({...layer,mix:.5}))};
      testScene.layers[layerIndex][zeroField] = 0;
      testScene.layers[layerIndex].transition = {...previous,progress:.4};
      if(!referenceRenderer.drawShaderScene(testScene)) throw Error('reference draw failed');
      const referencePixels = Uint8Array.from(referenceRenderer.readFrame());
      if(delta(capture(testScene),referencePixels)>referencePixels.length) throw Error('zero weight mismatch: '+[layerIndex,zeroField,mode,audio.enabled]);
      zeroWeightCases++;
    }
  }
  await fetch('/progress?phase=zero-weight-equivalence');
  const asyncCanvas = document.createElement('canvas');
  const asyncRenderer = rendererModule.createShaderSceneRenderer(asyncCanvas, { asynchronousCompile:true });
  asyncRenderer.resize(96,64);
  const parallelSupported = Boolean(asyncCanvas.getContext('webgl').getExtension('KHR_parallel_shader_compile'));
  const firstColdDraw = asyncRenderer.drawShaderScene(audioScene);
  if(parallelSupported && firstColdDraw !== false) throw Error('cold compilation must yield before querying completion');
  let compilePolls = 0;
  const deadline = performance.now() + 15000;
  while(!asyncRenderer.canDrawShaderScene(audioScene)) {
    if(performance.now()>deadline) throw Error('parallel scene compilation timeout');
    compilePolls++;
    await new Promise(resolve=>setTimeout(resolve,16));
  }
  if(!asyncRenderer.drawShaderScene(audioScene)) throw Error('compiled scene draw failed');
  if(delta(Uint8Array.from(asyncRenderer.readFrame()),capture(audioScene))>currentPixels.length) throw Error('parallel compilation changes audio pixels');
  await fetch('/progress?phase=parallel-compile');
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
    thumbnailWebglContexts,thumbnailParallelSupported,renderedThumbnails,
    transitionCacheHits:stats.cacheHits,zeroWeightCases,parallelSupported,compilePolls};
  }
} catch(error) {
  report = {ok:false,error:String(error?.stack || error)};
}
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
  if (url.pathname === "/progress") {
    console.log("[animation-audit] " + url.searchParams.get("phase"));
    res.end(); return;
  }
  if (url.pathname === "/" || url.pathname === "/webgl.html") {
    res.setHeader("Content-Type", "text/html"); res.end(page); return;
  }
  if (!/^\/(gpu_renderer|shader_anim_engine)\.js$/.test(url.pathname)
    && !/^\/runtime\/(local_module_manifest|audio_reactive_state|audio_router|audio_modulation_engine|scene_bank_key|parallel_shader_compile)\.js$/.test(url.pathname)
    && !/^\/l1_anims\/[a-z0-9_]+\.js$/.test(url.pathname)) {
    res.statusCode = 404; res.end(); return;
  }
  const file = new URL("." + url.pathname, publicRoot);
  res.setHeader("Content-Type", "text/javascript");
  let content = readFileSync(file, 'utf8');
  if (url.pathname === '/gpu_renderer.js' && url.searchParams.has('unpruned')) {
    content = content.replace('if (l1Mix != 0.0)', 'if (true)').replace('if (l2Mix != 0.0)', 'if (true)');
  }
  res.end(content);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const profile = mkdtempSync(join(tmpdir(), "led-animation-audit-"));
const browser = spawn(edge, [
  "--headless=new", "--no-first-run",
  "--disable-background-networking", "--disable-extensions",
  "--autoplay-policy=no-user-gesture-required", "--mute-audio",
  "--disable-gpu-sandbox",
  ...(nativeGpu ? [] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]),
  "--user-data-dir=" + profile,
  "http://127.0.0.1:" + server.address().port + "/webgl.html"
], { stdio: "ignore", windowsHide: true });
let stdout = "";
let stderr = "";
browser.stdout?.on("data", chunk => { stdout = (stdout + chunk.toString()).slice(-4000); });
browser.stderr?.on("data", chunk => { stderr = (stderr + chunk.toString()).slice(-4000); });
let timer;
let earlyExitTimer;
try {
  const result = await Promise.race([
    outcome,
    new Promise(resolve => {
      browser.once('error', error => resolve({ok:false,error:String(error)}));
      browser.once('exit', (code, signal) => {
        const error = `WebGL runner exited before /result (code=${code ?? "?"}, signal=${signal || "-"})\nstdout=${stdout || "<empty>"}\nstderr=${stderr || "<empty>"}`;
        // Edge can close its launcher process with code 0 while the browser
        // child is still finishing navigation. Do not close the HTTP server
        // or call this a success; allow the authoritative /result POST to win.
        if (code === 0 && !resultReceived) {
          earlyExitTimer = setTimeout(() => {
            if (!resultReceived) resolve({ ok: false, error: `${error}\n(grace period expired)` });
          }, 5000);
          return;
        }
        resolve({ ok: false, error });
      });
    }),
    new Promise(resolve => { timer = setTimeout(() => resolve({ok:false,error:"timeout"}), smoke ? 60000 : 240000); })
  ]);
  assert.equal(result.ok, true, result.error);
  console.log(JSON.stringify(result));
} finally {
  clearTimeout(timer);
  clearTimeout(earlyExitTimer);
  browser.kill();
  server.close();
  server.closeAllConnections();
}
