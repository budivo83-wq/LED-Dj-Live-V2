import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const tests = readdirSync(new URL('.', import.meta.url)).filter(name => /^test-artnet-.*\.mjs$/.test(name) && name !== 'test-artnet-suite.mjs').sort();
let failures = 0;
for (const name of tests) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(name, import.meta.url))], { stdio: 'inherit', timeout: 30000 });
  if (result.status !== 0 || result.error) { failures++; console.error(`FAIL ${name}: ${result.error?.message || result.status}`); }
}
console.log(`Art-Net suite: ${tests.length - failures}/${tests.length} passed`);
process.exitCode = failures ? 1 : 0;
