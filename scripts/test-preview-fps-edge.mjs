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

const page = `<body data-preview-mode="pixel-big"><button id="previewWindowBtn">Preview</button><button id="previewCollapseToggle">Collapse</button><section id="previewPanel"><canvas id="ledCanvas"></canvas></section><script type="module">
let report;
try {
 await fetch('/progress?phase=loading');
 const {createRenderPipeline}=await import('/runtime/render_pipeline.js');
 const {createLedRenderer}=await import('/gpu_renderer.js');
 const {bindPreviewWindow}=await import('/runtime/preview_window.js');
 const errors=[]; const warn=console.warn;
 console.warn=(...args)=>{errors.push(args.map(String).join(' '));warn(...args);};
 localStorage.setItem('led-engine-settings-v1',JSON.stringify({previewFps:60}));
 localStorage.setItem('budilightShellLiveRawPreviewMonitor','0');
 const width=300,height=16,cell=8,canvas=document.getElementById('ledCanvas');
 canvas.width=width*cell;canvas.height=height*cell;
 const renderer=createLedRenderer(canvas,cell,{force2d:true});
 renderer.resize(canvas.width,canvas.height,width,height);
 let nextAt=0,fresh=0,draws=0,lastRenderer='',popup;
 const open=window.open.bind(window);window.open=(...args)=>popup=open(...args);
 document.getElementById('previewCollapseToggle').onclick=()=>document.getElementById('previewPanel').classList.toggle('is-collapsed');
 const frame=new Uint8Array(width*height*3);
 const noop=()=>{};
 const pipeline=createRenderPipeline({windowRef:window,documentRef:document,shellViewOnly:true,
  getTargetFrameMs:()=>1000/60,getPreviewTargetFrameMs:()=>1000/60,
  getRenderSchedulerNextAt:()=>nextAt,setRenderSchedulerNextAt:v=>nextAt=v,
  getPreviewMode:()=> 'pixel-big',getDimensions:()=>({width,height}),isOutputEnabled:()=>true,
  shouldRefreshPreviewFrame:()=>true,getForceCpuPreviewUntil:()=>0,getShaderPreviewFps:()=>60,
  isSerialPipelineEnabled:()=>false,createGpuScene:()=>null,
  renderGpuFrame:()=>{fresh++;for(let i=0;i<frame.length;i+=3){frame[i]=(fresh*5+i)%255;frame[i+1]=128;frame[i+2]=255;}return {frame};},
  previewRenderer:{draw(...args){draws++;renderer.draw(...args);}},
  getState:()=>({enabled:true,l1:{},l2:{},fx1:{},fx2:{},cross:0.5}),getTransitions:()=>({}),
  getBeatPosition:()=>performance.now()/500,setRenderTime:noop,reportOutputFrame:noop,
  drawLayerRawPreview:noop,updateStartupOverlayHealth:noop,getLastPreviewRenderer:()=>lastRenderer,
  setLastPreviewRenderer:v=>lastRenderer=v,schedulerDebugState:{},runtimeProfile:{},onMetrics:noop});
 bindPreviewWindow(document);document.getElementById('previewWindowBtn').click();
 if(!popup)throw Error('popup blocked');
 const video=popup.document.querySelector('video');
 const directCanvas=popup.document.getElementById('ledCanvas');
 if(!video && !directCanvas)throw Error('no detached presentation surface');
 pipeline.initBackgroundDrawWorker();
 pipeline.draw(performance.now());
 if(video) await video.play();
 let presented=0;const gaps=[];let last=0,active=true;
 function presentedFrame(now,meta){if(!active)return;presented++;if(last)gaps.push(now-last);last=now;video.requestVideoFrameCallback(presentedFrame);}
 const directFrame=()=>{const now=performance.now();presented++;if(last)gaps.push(now-last);last=now;};
 if(video) video.requestVideoFrameCallback(presentedFrame);
 else window.addEventListener('led-preview-frame',directFrame);
 await fetch('/progress?phase=measuring');
 await new Promise(r=>setTimeout(r,1500));
 fresh=0;draws=0;presented=0;gaps.length=0;last=0;
 const begin=performance.now();await new Promise(r=>setTimeout(r,8000));const seconds=(performance.now()-begin)/1000;
 active=false;window.removeEventListener('led-preview-frame',directFrame);pipeline.dispose();gaps.sort((a,b)=>a-b);
 const fpsBadge=popup.document.querySelector('[data-preview-fps]');
 const sourceBadge=popup.document.querySelector('[data-preview-source-fps]');
 const reportedVideoFps=video
  ? Number(String(fpsBadge?.textContent||'').match(/[0-9.]+/)?.[0]||0)
  : Number(String(sourceBadge?.textContent||'').match(/[0-9.]+/)?.[0]||0);
 const reportedSourceFps=Number(String(sourceBadge?.textContent||'').match(/[0-9.]+/)?.[0]||0);
 popup.close();
 report={ok:errors.length===0,errors,scope:'Actual pipeline + 2D pixel renderer + direct detached canvas, synthetic 300x16 scene, live-monitor mode; no physical output',
  seconds,freshFps:fresh/seconds,canvasFps:draws/seconds,presentedFps:presented/seconds,
  p95PresentationGapMs:gaps[Math.floor(gaps.length*.95)]||0,reportedVideoFps,reportedSourceFps};
}catch(error){report={ok:false,error:String(error.stack||error)};}
await fetch('/result',{method:'POST',body:JSON.stringify(report)});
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
    console.log("[pixel-preview] " + url.searchParams.get("phase"));
    res.end(); return;
  }
  if (url.pathname === "/") {
    console.log('[pixel-preview] page requested');
    res.setHeader("Content-Type", "text/html"); res.end(page); return;
  }
  if (!/^\/(gpu_renderer|shader_anim_engine)\.js$/.test(url.pathname) && !/^\/runtime\/[a-z0-9_]+\.js$/.test(url.pathname)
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
const profile = mkdtempSync(join(tmpdir(), "led-preview-fps-"));
const browser = spawn(edge, [
  "--headless=new", "--no-first-run", "--autoplay-policy=no-user-gesture-required", "--disable-popup-blocking",
  "--disable-background-networking", "--disable-extensions",
  "--user-data-dir=" + profile,
  "http://127.0.0.1:" + server.address().port
], { stdio: "ignore", windowsHide: true });
browser.on('error', error => finish({ok:false,error:String(error)}));
let timer;
try {
  const result = await Promise.race([
    outcome,
    new Promise(resolve => { timer = setTimeout(() => resolve({ok:false,error:"timeout"}), 60000); })
  ]);
  console.log(JSON.stringify(result));
  assert.equal(result.ok, true, result.error);
  // In monitor mode the canvas may correctly reuse an output-owned frame;
  // its presentation cadence, not the number of duplicate compositions, is
  // the user-visible Pixel Big FPS. Keep a floor only to catch a stopped
  // compositor while requiring 57+ for the actual canvas/presentation path.
  assert.ok(result.freshFps >= 40, `fresh render unexpectedly stalled: ${result.freshFps}`);
  assert.ok(result.canvasFps >= 57, `canvas below 57 FPS: ${result.canvasFps}`);
  assert.ok(result.presentedFps >= 57, `detached video below 57 FPS: ${result.presentedFps}`);
  assert.ok(result.p95PresentationGapMs <= 25, `presentation p95 above 25 ms: ${result.p95PresentationGapMs}`);
  assert.ok(result.reportedVideoFps >= 57, `visible video FPS badge below 57: ${result.reportedVideoFps}`);
  assert.ok(result.reportedSourceFps >= 57, `visible source FPS badge below 57: ${result.reportedSourceFps}`);
} finally {
  clearTimeout(timer);
  browser.kill();
  server.close();
  server.closeAllConnections();
}
