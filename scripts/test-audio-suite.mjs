import { spawnSync } from 'node:child_process';

const checks = [
  'scripts/test-audio-scheduler.mjs',
  'scripts/test-audio-hidden-render.mjs',
  'scripts/test-audio-visibility-contract.mjs',
  'scripts/test-audio-bpm-publisher.mjs',
  'scripts/test-audio-live-timeline.mjs',
  'scripts/test-audio-import-render.mjs',
  'scripts/test-audio-analysis-benchmark.mjs',
  'scripts/test-audio-analysis-regression.mjs',
  'scripts/test-audio-fixture-contract.mjs',
  'scripts/test-audio-fixture-signal-contract.mjs',
  'scripts/test-beat-intelligence-metrics.mjs',
  'scripts/test-event-detection-metrics.mjs',
  'scripts/test-harmonic-percussive-metrics.mjs',
  'scripts/test-structure-intelligence-metrics.mjs',
  'scripts/test-audio-baseline-contract.mjs',
  'scripts/test-audio-graph-render-contract.mjs',
  'scripts/test-audio-lifecycle-contract.mjs',
  'scripts/test-audio-input-switch-contract.mjs',
  'scripts/test-audio-error-recovery-contract.mjs',
  'scripts/test-audio-event-observability-contract.mjs',
  'scripts/test-audio-beat-intelligence-contract.mjs',
  'scripts/test-audio-structure-contract.mjs',
  'scripts/test-audio-generator-bridge-contract.mjs',
  'scripts/test-audio-mapping-contract.mjs',
  'scripts/test-audio-state-contract.mjs',
  'scripts/test-audio-safety-contract.mjs'
];

for (const check of checks) {
  const result = spawnSync(process.execPath, [check], { encoding: 'utf8', stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`Audio suite failed at ${check}`);
    process.exitCode = result.status || 1;
    break;
  }
}
if (!process.exitCode) console.log(`Audio suite: PASS (${checks.length} checks).`);
