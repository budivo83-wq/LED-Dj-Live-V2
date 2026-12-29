import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const port = 32100 + Math.floor(Math.random() * 500);
const child = spawn(process.execPath, ['server.js'], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(port) },
  stdio: 'ignore',
  windowsHide: true
});

const base = `http://127.0.0.1:${port}`;
const deadline = Date.now() + 15000;
let ready = false;
while (Date.now() < deadline) {
  if (child.exitCode != null) break;
  try {
    const response = await fetch(`${base}/api/health`);
    if (response.ok) { ready = true; break; }
  } catch {}
  await new Promise(resolve => setTimeout(resolve, 150));
}

try {
  assert.equal(ready, true, `server did not become ready on ${base}`);
  for (const path of ['/', '/l1_anims/shader_prism_field.js', '/runtime/local_module_manifest.js']) {
    const response = await fetch(base + path);
    assert.equal(response.ok, true, `${path} returned ${response.status}`);
  }
  console.log(JSON.stringify({ok:true, port, checked:['/api/health','/','/l1_anims/shader_prism_field.js','/runtime/local_module_manifest.js']}));
} finally {
  child.kill();
}
