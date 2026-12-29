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
const publicRoot = new URL('../public/', import.meta.url);
const page = `<!doctype html><html><head><link rel="stylesheet" href="/performance.css"></head><body class="performance-page" data-preview-mode="dual-small"><main class="center-stage center-stage-sortable-ready"><section class="preview-box" data-center-block-id="previewPanel"><canvas id="ledCanvas"></canvas><canvas id="shaderPreviewCanvas"></canvas></section><section id="audioReactivePanel" class="audio-reactive-panel center-sortable-block" data-center-block-id="audioReactivePanel"><div class="center-block-drag-handle">↕</div><div id="audioReactivePanelMount"></div></section></main><script type="module">
const errors=[]; window.addEventListener('error', e=>errors.push(String(e.message))); window.addEventListener('unhandledrejection', e=>errors.push(String(e.reason)));
let result;
try {
  const { initAudioControlPlane } = await import('/runtime/audio_control_plane.js');
  initAudioControlPlane({mount:document.getElementById('audioReactivePanelMount')});
  await new Promise(resolve=>setTimeout(resolve,250));
  const box=document.querySelector('.preview-box'); const panel=document.getElementById('audioReactivePanel');
  const controls=[...panel.querySelectorAll('select,input')];
  const boxStyle=getComputedStyle(box); const panelRect=panel.getBoundingClientRect();
  const visible=controls.length > 4 && controls.every(node=>{const r=node.getBoundingClientRect(); return r.width>0 && r.height>0;});
  const collapse=panel.querySelector('#audioControlCollapse'); collapse.click();
  const collapsed=panel.classList.contains('collapsed') && panel.querySelector('.audio-control-settings').getBoundingClientRect().height===0;
  collapse.click();
  const expanded=panel.querySelector('.audio-control-settings').getBoundingClientRect().height>0;
  result={ok:boxStyle.overflow==='hidden' && panel.parentElement.classList.contains('center-stage') && panelRect.height>200 && visible && collapsed && expanded, overflow:boxStyle.overflow, boxHeight:box.getBoundingClientRect().height, panelHeight:panelRect.height, controlCount:controls.length, controlsVisible:visible, central:panel.parentElement.classList.contains('center-stage'), collapsed, expanded, errors};
} catch(error) { result={ok:false,error:String(error?.stack||error),errors}; }
await fetch('/result',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(result)});
</script></main></body></html>`;
const outcome = new Promise(resolve=>globalThis.finishLayout=resolve);
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/result'&&req.method==='POST'){let body='';for await(const chunk of req)body+=chunk;res.end();globalThis.finishLayout(JSON.parse(body));return;}
  if(url.pathname==='/'){res.setHeader('Content-Type','text/html');res.end(page);return;}
  if(url.pathname==='/performance.css'){res.setHeader('Content-Type','text/css');res.end(readFileSync(new URL('../public/performance.css',import.meta.url)));return;}
  if(url.pathname.startsWith('/runtime/')){try{res.setHeader('Content-Type','text/javascript');res.end(readFileSync(new URL('../public'+url.pathname,import.meta.url),'utf8'));}catch{res.writeHead(404);res.end();}return;}
  res.writeHead(404);res.end();
});
server.listen(0,'127.0.0.1'); await once(server,'listening');
const profile=mkdtempSync(join(tmpdir(),'led-dual-small-layout-'));
const browser=spawn(edge,['--headless=new','--no-first-run','--disable-background-networking','--disable-extensions','--user-data-dir='+profile,'--window-size=1280,720','http://127.0.0.1:'+server.address().port],{stdio:'ignore',windowsHide:true});
let timer;
try { const result=await Promise.race([outcome,new Promise(resolve=>{timer=setTimeout(()=>resolve({ok:false,error:'browser timeout'}),30000);})]); console.log(JSON.stringify(result,null,2)); assert.equal(result.ok,true,result.error); }
finally { clearTimeout(timer); browser.kill(); server.close(); server.closeAllConnections(); }
