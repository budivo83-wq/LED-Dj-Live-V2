// Standalone Windows smoke test. Serves only a fixture page and the preview module.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
  .filter(Boolean).map(dir => join(dir, 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
assert.ok(edge, 'Microsoft Edge is required');
const moduleSource = readFileSync(new URL('../public/runtime/preview_window.js', import.meta.url));
const page = `<body data-preview-mode="pixel-big"><button id="previewWindowBtn">OPEN</button>
<section id="previewPanel"><button id="previewCollapseToggle">Collapse</button></section>
<canvas id="ledCanvas"></canvas><canvas id="shaderPreviewCanvas"></canvas><canvas id="stagePreviewCanvas"></canvas>
<script type="module">
import {bindPreviewWindow} from '/preview.js';
import {createShaderSceneRenderer} from '/gpu_renderer.js';
import {gpuFor} from '/shader_anim_engine.js';
const open = window.open.bind(window);
let popup;
window.open = (...args) => popup = open(...args);
try {
  const target = document.createElement('canvas');
  target.id = 'aspectTest';
  const renderer = createShaderSceneRenderer(target);
  if (!renderer) throw Error('WebGL unavailable');
  const layer = {gpu:gpuFor('shader_moire_rings'),params:[.5,.5,.5,.5],
    time:0,master:1,visibility:1,mix:1};
  const scene = {enabled:true,width:30,height:10,time:0,beat:0,cross:0,
    master:1,gamma:1,brightnessLimit:1,layers:[layer,layer]};
  // Central 100x100 pixels must depict the same scene at every window aspect.
  const frames = [];
  for (const [width,height] of [[100,100],[200,100],[100,200]]) {
    window.__ledPreviewWindowSizes = {aspectTest:{width,height}};
    renderer.resize(width,height);
    if (!renderer.drawShaderScene(scene)) throw Error('shader compile failed');
    const pixels = renderer.readFrame();
    const center = [];
    for(let y=0;y<100;y++) for(let x=0;x<100;x++) {
      const offset = ((y+(height-100)/2)*width+x+(width-100)/2)*3;
      center.push(...pixels.subarray(offset,offset+3));
    }
    frames.push(center);
  }
  if (!frames[0].some(v=>v>20)) throw Error('shader rendered black');
  for(const frame of frames.slice(1)) {
    const error = frame.reduce((sum,v,i)=>sum+Math.abs(v-frames[0][i]),0)/frame.length;
    if(error>2) throw Error('shader aspect distortion: '+error);
  }
  delete window.__ledPreviewWindowSizes;
  const panel = document.getElementById('previewPanel');
  const collapse = document.getElementById('previewCollapseToggle');
  collapse.onclick = () => panel.classList.toggle('is-collapsed');
  bindPreviewWindow(document);
  document.querySelector('button').click();
  if (!panel.classList.contains('is-collapsed')) throw Error('main preview did not collapse');
  for (const [mode,title] of [['pixel-big','Pixel Big'],['shader','Shader Big'],['stage','Stage']]) {
    document.body.dataset.previewMode = mode;
    document.body.dataset.shaderPreviewSize = 'big';
    await new Promise(r => setTimeout(r,50));
    const video = popup.document.querySelector('video');
    const directCanvas = popup.document.getElementById('ledCanvas');
    const track = video?.srcObject?.getVideoTracks()[0];
    const presentationReady = mode === 'pixel-big' ? Boolean(directCanvas) : track?.readyState === 'live';
    if (!popup.document.title.endsWith(title) || !presentationReady) throw Error(title);
    const sizes = window.__ledPreviewWindowSizes;
    if (!Object.values(sizes).every(s=>s.width===popup.innerWidth && s.height===popup.innerHeight)) throw Error('projection dimensions');
    if (video && popup.getComputedStyle(video).objectFit !== (mode === 'shader' ? 'contain' : 'fill')) throw Error('preview sizing policy');
    const canvas = mode === 'pixel-big'
      ? directCanvas
      : document.getElementById({shader:'shaderPreviewCanvas',stage:'stagePreviewCanvas'}[mode]);
    const ctx = canvas.getContext('2d');
    for(let i=0;i<60 && video && video.readyState<2;i++) {
      ctx.fillStyle = '#ff0000'; ctx.fillRect(0,0,canvas.width,canvas.height);
      await new Promise(r=>setTimeout(r,30));
    }
    ctx.fillStyle = '#ff0000'; ctx.fillRect(0,0,canvas.width,canvas.height);
    const sample = document.createElement('canvas').getContext('2d');
    sample.drawImage(video || canvas,0,0);
    if (sample.getImageData(0,0,1,1).data[0]<200) throw Error(title+' missing pixels');
  }
  const track = popup.document.querySelector('video').srcObject.getVideoTracks()[0];
  const activated = await fetch('/activate');
  if (!activated.ok) throw Error(await activated.text());
  if (!popup.document.fullscreenElement || document.fullscreenElement) throw Error('fullscreen owner');
  await popup.document.exitFullscreen();
  if (popup.closed || popup.document.fullscreenElement) throw Error('return to movable window');
  popup.close();
  for(let i=0;i<30 && track.readyState !== 'ended';i++) await new Promise(r=>setTimeout(r,50));
  if(track.readyState !== 'ended') throw Error('track cleanup');
  if(panel.classList.contains('is-collapsed')) throw Error('main preview not restored');
  document.getElementById('previewWindowBtn').click();
  collapse.click();
  await new Promise(r=>setTimeout(r,100));
  if(!popup.closed) throw Error('expanding main preview did not close projection');
  await fetch('/result',{method:'POST',body:'PASS'});
} catch(e) { await fetch('/result',{method:'POST',body:String(e)}); }
</script>`;
let report;
const outcome = new Promise(resolve => { report = resolve; });
const profile = mkdtempSync(join(tmpdir(),'led-preview-edge-'));
const server = createServer(async (req,res) => {
  if (req.url === '/activate') {
    let ws;
    try {
      // Browser fullscreen requires a user gesture in the projection window.
      const port = Number(readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);
      const pages = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
      const target = pages.find(p => p.title === 'LED Dj Live · Stage');
      ws = new WebSocket(target.webSocketDebuggerUrl);
      await once(ws, 'open');
      const response = once(ws, 'message');
      ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{
        expression:"new Promise(resolve => {document.addEventListener('fullscreenchange',()=>resolve(true),{once:true});document.querySelector('button').click()})",
        awaitPromise:true,userGesture:true,returnByValue:true
      }}));
      const [event] = await response;
      assert.equal(JSON.parse(event.data).result?.result?.value,true);
      res.end('ok');
    } catch (error) { res.statusCode = 500; res.end(String(error)); }
    finally { ws?.close(); }
    return;
  }
  if(req.url === '/result' && req.method === 'POST') {
    let message = ''; for await (const chunk of req) message += chunk;
    res.end(); report(message); return;
  }
  if(req.url === '/preview.js') { res.setHeader('Content-Type','text/javascript'); res.end(moduleSource); return; }
  const moduleName = req.url.split('?')[0];
  if (['/gpu_renderer.js','/shader_anim_engine.js'].includes(moduleName)) {
    res.setHeader('Content-Type','text/javascript');
    res.end(readFileSync(new URL('../public'+moduleName, import.meta.url))); return;
  }
  if (/^\/runtime\/(audio_reactive_state|scene_bank_key|parallel_shader_compile)\.js$/.test(moduleName)) {
    res.setHeader('Content-Type','text/javascript');
    res.end(readFileSync(new URL('../public'+moduleName, import.meta.url))); return;
  }
  res.setHeader('Content-Type','text/html'); res.end(page);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const browser = spawn(edge,['--headless=new','--remote-debugging-port=0','--disable-popup-blocking','--no-first-run',
  '--use-angle=swiftshader','--enable-unsafe-swiftshader',
  '--disable-background-networking','--disable-extensions','--disable-background-timer-throttling',
  '--user-data-dir='+profile,'http://127.0.0.1:'+server.address().port],{stdio:'ignore',windowsHide:true});
let timer;
try {
  const result = await Promise.race([outcome,new Promise(resolve => {timer=setTimeout(()=>resolve('timeout'),25000);})]);
  assert.equal(result,'PASS');
  console.log('Edge popup, mode switches and track cleanup passed.');
} finally {
  clearTimeout(timer); browser.kill(); server.close(); server.closeAllConnections();
}
