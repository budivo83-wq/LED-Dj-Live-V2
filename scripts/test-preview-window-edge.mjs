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
const open = window.open.bind(window);
let popup;
window.open = (...args) => popup = open(...args);
try {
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
    const track = video?.srcObject?.getVideoTracks()[0];
    if (!popup.document.title.endsWith(title) || track?.readyState !== 'live') throw Error(title);
    const sizes = window.__ledPreviewWindowSizes;
    if (!Object.values(sizes).every(s=>s.width===popup.innerWidth && s.height===popup.innerHeight)) throw Error('projection dimensions');
    if (popup.getComputedStyle(video).objectFit !== 'fill') throw Error('preview does not fill window');
    const canvas = document.getElementById({shader:'shaderPreviewCanvas',stage:'stagePreviewCanvas','pixel-big':'ledCanvas'}[mode]);
    const ctx = canvas.getContext('2d');
    for(let i=0;i<60 && video.readyState<2;i++) {
      ctx.fillStyle = '#ff0000'; ctx.fillRect(0,0,canvas.width,canvas.height);
      await new Promise(r=>setTimeout(r,30));
    }
    const sample = document.createElement('canvas').getContext('2d');
    sample.drawImage(video,0,0);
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
  res.setHeader('Content-Type','text/html'); res.end(page);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const browser = spawn(edge,['--headless=new','--remote-debugging-port=0','--disable-popup-blocking','--no-first-run',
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
