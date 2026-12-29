import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const GROUPS = {
  core: [
    'check',
    'check:gpu-gallery-sync',
    'check:layers',
    'audit:imports',
    'test:contracts',
    'test:shell-runner-output-contract',
    'test:artnet-settings-boundary',
    'test:artnet-server-boundary',
    'test:artnet-live-source-policy',
    'test:serial-zero-copy-write',
    'test:serial-worker-latest-frame',
    'test:ui-staged-boundary',
    'test:migration-flags',
    'test:runtime-profile-contract',
    'test:runtime-profile-matrix',
  ],
  frame: ['test:frame-contract', 'test:frame-authority-contract', 'test:output-pipeline-scheduler'],
  audio: ['test:audio-suite', 'test:audio-performance-contract', 'test:audio-transport-contract', 'test:audio-frame-cache'],
  startup: ['test:startup-prewarm-contract', 'test:selector-shader-loading', 'test:preview-topmost', 'test:quit-contract'],
  performance: ['test:render-backend-policy', 'test:gpu-hotpath-contract', 'test:gpu-scene-audio', 'test:cpu-hot-cache-contract', 'test:animation-library-health', 'audit:gpu-readback', 'audit:gpu-shader-complexity', 'test:gpu-readback-stabilization-contract', 'test:gpu-readback-worker', 'test:gpu-readback-stabilizer', 'test:gpu-prewarm-readback-bridge', 'test:gpu-async-readback-edge', 'test:animation-webgl-edge-smoke', 'test:animation-webgl-transition-batch'],
  output: [
    'test:centered-strip',
    'test:preview-fps-contract',
    'test:preview-budget-pressure-contract',
    'test:live-output-driver-bridge-plan',
    'test:output-route-registry',
    'test:artnet-packet-prep',
    'test:artnet-mirror-queue',
    'test:artnet-output-fps-stability',
    'test:output-burnin-metrics',
  ],
};

const ALL_GROUPS = Object.keys(GROUPS);
const DEFAULT_TIMEOUT_MS = Number.parseInt(process.env.QA_STEP_TIMEOUT_MS || '180000', 10);
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const availableScripts = new Set(Object.keys(packageJson.scripts || {}));

function parseRequestedGroups(argv) {
  const groupArg = argv.find((arg) => arg.startsWith('--group='));
  if (!groupArg) return ALL_GROUPS;
  const requested = groupArg.slice('--group='.length).split(',').map((x) => x.trim()).filter(Boolean);
  if (!requested.length) {
    console.error('[qa] Empty group selection');
    process.exit(2);
  }
  const unknown = requested.filter((name) => !Object.hasOwn(GROUPS, name));
  if (unknown.length) {
    console.error(`[qa] Unknown group(s): ${unknown.join(', ')}`);
    console.error(`[qa] Available groups: ${ALL_GROUPS.join(', ')}`);
    process.exit(2);
  }
  return requested;
}

function runNpmScript(scriptName) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const command = process.platform === 'win32' ? 'cmd.exe' : 'npm';
    const args = process.platform === 'win32'
      ? ['/d', '/s', '/c', 'npm', 'run', scriptName]
      : ['run', scriptName];
    const child = spawn(command, args, {
      cwd: process.cwd(),
      stdio: 'inherit',
      env: process.env,
    });

    const timer = setTimeout(() => {
      console.error(`\n[qa] TIMEOUT after ${DEFAULT_TIMEOUT_MS}ms: npm run ${scriptName}`);
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 3000).unref();
    }, DEFAULT_TIMEOUT_MS);

    child.on('close', (code, signal) => {
      clearTimeout(timer);
      const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
      resolve({ scriptName, code, signal, elapsed });
    });
  });
}

const selectedGroups = parseRequestedGroups(process.argv.slice(2));
const failures = [];
const startedAt = Date.now();

console.log(`[qa] Running groups: ${selectedGroups.join(', ')}`);
console.log(`[qa] Per-script timeout: ${DEFAULT_TIMEOUT_MS}ms`);

for (const groupName of selectedGroups) {
  const scripts = GROUPS[groupName];
  const missing = scripts.filter(name => !availableScripts.has(name));
  if (missing.length || !scripts.length) {
    console.error(`[qa] Invalid group ${groupName}: ${missing.join(', ') || 'no scripts'}`);
    process.exit(2);
  }
  console.log(`\n[qa] === ${groupName} (${scripts.length}) ===`);
  for (const scriptName of scripts) {
    console.log(`\n[qa] -> npm run ${scriptName}`);
    const result = await runNpmScript(scriptName);
    if (result.code !== 0) {
      failures.push(result);
      console.error(`[qa] FAILED ${scriptName} code=${result.code} signal=${result.signal || '-'} elapsed=${result.elapsed}s`);
      break;
    }
    console.log(`[qa] OK ${scriptName} elapsed=${result.elapsed}s`);
  }
  if (failures.length) break;
}

const elapsedTotal = ((Date.now() - startedAt) / 1000).toFixed(1);
if (failures.length) {
  console.error(`\n[qa] FAILED after ${elapsedTotal}s`);
  for (const failure of failures) {
    console.error(`[qa] - ${failure.scriptName} code=${failure.code} signal=${failure.signal || '-'} elapsed=${failure.elapsed}s`);
  }
  process.exit(1);
}

console.log(`\n[qa] PASS after ${elapsedTotal}s`);
