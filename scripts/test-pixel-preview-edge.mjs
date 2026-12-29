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
 await fetch('/progress?phase=start');
 const {createLedRenderer} = await import('/gpu_renderer.js');
 const results = [];
 for(const force2d of [true,false]) {
  await fetch('/progress?phase='+(force2d?'2d':'webgl'));
  const canvas=document.createElement('canvas');
  const cell=8, columns=300, rows=16;
  canvas.width=columns*cell; canvas.height=rows*cell;
  const renderer=createLedRenderer(canvas,cell,{force2d});
  if(renderer.kind !== (force2d?'2d':'webgl')) throw Error('Backend unavailable');
  renderer.resize(canvas.width,canvas.height,columns,rows);
  const frame=new Uint8Array(columns*rows*3).fill(255);
  renderer.draw(frame,columns,rows,true);
  const scaled=document.createElement('canvas');
  scaled.width=1007; scaled.height=427;
  const ctx=scaled.getContext('2d'); ctx.imageSmoothingEnabled=false;
  ctx.drawImage(canvas,0,0,scaled.width,scaled.height);
  const data=ctx.getImageData(0,0,scaled.width,scaled.height).data;
  for(let i=0;i<data.length;i++) if(data[i]!==255) throw Error(renderer.kind+' gap at byte '+i);
  // Alternating rows/columns must preserve colors and cover shared edges.
  for(let y=0;y<rows;y++) for(let x=0;x<columns;x++) {
   const i=(y*columns+x)*3; frame[i]=x%2?255:32; frame[i+1]=y%2?255:32; frame[i+2]=128;
  }
  renderer.draw(frame,columns,rows,true);
  const raw=renderer.kind==='webgl'?renderer.readFrame():canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  const stride=renderer.kind==='webgl'?3:4;
  for(let y=0;y<canvas.height;y++) for(let x=0;x<canvas.width;x++) {
   const expected=(Math.floor(y/cell)*columns+Math.floor(x/cell))*3;
   for(let c=0;c<3;c++) if(raw[(y*canvas.width+x)*stride+c]!==frame[expected+c]) throw Error(renderer.kind+' color/edge mismatch at '+x+','+y);
  }
  results.push({backend:renderer.kind, matrix:[columns,rows],scaled:[1007,427],gaps:0});
 }
 report={ok:true,results};
} catch(error) { report={ok:false,error:String(error.stack||error)}; }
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
    res.setHeader("Content-Type", "text/html"); res.end(page); return;
  }
  if (!/^\/(gpu_renderer|shader_anim_engine)\.js$/.test(url.pathname)
    && !/^\/runtime\/(local_module_manifest|audio_reactive_state|audio_router|audio_modulation_engine|scene_bank_key|parallel_shader_compile)\.js$/.test(url.pathname)
    && !/^\/l1_anims\/[a-z0-9_]+\.js$/.test(url.pathname)) {
    res.statusCode = 404; res.end(); return;
  }
  const file = new URL("." + url.pathname, publicRoot);
  res.setHeader("Content-Type", "text/javascript");
  res.end(readFileSync(file));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const profile = mkdtempSync(join(tmpdir(), "led-pixel-preview-"));
const browser = spawn(edge, [
  "--headless=new", "--no-first-run",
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
  assert.equal(result.ok, true, result.error);
  console.log(JSON.stringify(result));
} finally {
  clearTimeout(timer);
  browser.kill();
  server.close();
  server.closeAllConnections();
}
