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

const page = "<body><script type=\"module\">\nlet report;\ntry {\n const {renderShaderLayerCanvas}=await import('/gpu_renderer.js');\n const R=await import('/runtime/audio_router.js');\n const canvas=document.createElement('canvas'); canvas.width=32; canvas.height=32;\n const gpu={functionName:'routeProbe',code:'float routeProbe(vec2 uv,float t,vec4 p){return p.x;}'};\n const read=(params,a,g=gpu)=>{\n   if(!renderShaderLayerCanvas(canvas,g,{params,time:1,beat:0,audio:a,paletteFile:'rainbow.js'})) throw Error('WebGL draw failed');\n   return Array.from(canvas.getContext('2d').getImageData(0,0,32,32).data);\n };\n const checks=[];\n const route={source:'bass',target:'shaderParam0',amount:.5,threshold:.2,min:.1,max:.9,curve:'linear'};\n const a={enabled:true,bass:.6,beatPulse:.5,downbeat:.25,at:1000};\n const compare=(actual,expected,label)=>{\n   if(actual.some((v,i)=>Math.abs(v-expected[i])>1)) throw Error(label+' pixel mismatch');\n   checks.push(label);\n };\n for(const [mode,value] of Object.entries({add:.45,multiply:.25,replace:.35,pulse:.45,trigger:.45,quantizeToBeat:.325,quantizeToBar:.2625})){\n   const config=R.saveAudioRouterConfig({active:true,smoothing:0,routes:[{...route,mode}]});\n   const params=R.applyAudioRouter([.2,.5,.5,.5],a,config).params;\n   const pixels=read(params,a);\n   R.saveAudioRouterConfig({active:false,routes:config.routes});\n   compare(pixels,read([value,.5,.5,.5],a),mode);\n }\n\n const config=R.saveAudioRouterConfig({active:true,routes:[{...route,mode:'pulse',threshold:.2,min:.2,max:.8,attackMs:100,releaseMs:200}]});\n for(const [at,bass,value] of [[2000,0,.1],[2100,1,.1],[2150,1,.3],[2200,1,.5],[2300,1,.3],[2400,1,.1],[2500,1,.1],[2600,0,.1],[2700,1,.1],[2800,1,.5]]){\n   const audio={enabled:true,bass,at};\n   const params=R.applyAudioRouter([.1,.5,.5,.5],audio,config).params;\n   const pixels=read(params,audio);\n   // Probe shader consumes only u_params, so reference uses identical draw path.\n   compare(pixels,read([value,.5,.5,.5],audio),'PULSE '+at);\n   const helper={functionName:'busProbe',code:'float busProbe(vec2 uv,float t,vec4 p){return audioBass();}'};\n   compare(read(params,audio,helper),read([value-.1,.5,.5,.5],audio),'GPU bus '+at);\n }\n report={ok:true,checks};\n\n} catch(error){report={ok:false,error:String(error.stack||error)};}\nawait fetch('/result',{method:'POST',body:JSON.stringify(report)});\n</script>";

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
