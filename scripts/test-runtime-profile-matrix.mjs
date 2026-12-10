import assert from 'node:assert/strict';
import { createRuntimeProfile } from '../src/server/runtime_profile.js';

const envKeys = [
  'LED_RPI_MODE', 'LED_RUNTIME_PRESET', 'LED_ADAPTIVE_FPS_MODE',
  'LED_PREVIEW_FPS', 'LED_DISABLE_SHADER_PREWARM', 'LED_DISABLE_THUMB_WARMUP'
];
const saved = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

function withEnv(values, callback) {
  for (const key of envKeys) {
    if (Object.hasOwn(values, key)) {
      if (values[key] == null) delete process.env[key];
      else process.env[key] = String(values[key]);
    } else delete process.env[key];
  }
  return callback(createRuntimeProfile());
}

try {
  const desktop = withEnv({ LED_RPI_MODE: '0', LED_RUNTIME_PRESET: 'normal-pc' }, profile => profile);
  assert.equal(desktop.runtimePreset, 'normal-pc');
  assert.equal(desktop.mode, 'normal');
  assert.equal(desktop.uiFull, true);
  assert.equal(desktop.outputPriority, true);
  assert.equal(desktop.previewFps, 60);
  assert.equal(desktop.disableShaderPrewarm, false);
  assert.equal(desktop.disableThumbWarmup, false);

  const burnIn = withEnv({ LED_RPI_MODE: '0', LED_RUNTIME_PRESET: 'burn-in' }, profile => profile);
  assert.equal(burnIn.mode, 'burnin');
  assert.equal(burnIn.uiFull, false);
  assert.equal(burnIn.outputPriority, true);
  assert.equal(burnIn.previewFps, 14);
  assert.equal(burnIn.disableShaderPrewarm, true);
  assert.equal(burnIn.disableThumbWarmup, true);
  assert.equal(burnIn.adaptiveFpsOutputMin, 20);

  const raspiSafe = withEnv({ LED_RPI_MODE: '1', LED_RUNTIME_PRESET: 'raspi-safe' }, profile => profile);
  assert.equal(raspiSafe.raspi, true);
  assert.equal(raspiSafe.mode, 'raspi-safe');
  assert.equal(raspiSafe.outputPriority, true);
  assert.equal(raspiSafe.previewFps, 24);
  assert.equal(raspiSafe.disableShaderPrewarm, true);
  assert.equal(raspiSafe.disableThumbWarmup, true);

  const raspiStable = withEnv({ LED_RPI_MODE: '1', LED_RUNTIME_PRESET: 'raspi-stable', LED_ADAPTIVE_FPS_MODE: 'auto' }, profile => profile);
  assert.equal(raspiStable.mode, 'raspi-stable');
  assert.equal(raspiStable.uiFull, false);
  assert.equal(raspiStable.thumbsEnabled, true);
  assert.equal(raspiStable.runtimeStableLiveMode, true);
  assert.equal(raspiStable.adaptiveFpsEnabled, true);
  assert.equal(raspiStable.adaptiveFpsOutputMin, 24);

  const ultraSafe = withEnv({ LED_RPI_MODE: '1', LED_RUNTIME_PRESET: 'raspi-ultra-safe' }, profile => profile);
  assert.equal(ultraSafe.mode, 'raspi-safe');
  assert.equal(ultraSafe.uiFull, false);
  assert.equal(ultraSafe.thumbsEnabled, false);
  assert.equal(ultraSafe.previewFps, 16);
  assert.equal(ultraSafe.disableShaderPrewarm, true);

  const normalLocksSafetyFlags = withEnv({
    LED_RPI_MODE: '0', LED_RUNTIME_PRESET: 'normal', LED_PREVIEW_FPS: '12',
    LED_DISABLE_SHADER_PREWARM: '1', LED_DISABLE_THUMB_WARMUP: '1'
  }, profile => profile);
  assert.equal(normalLocksSafetyFlags.previewFps, 60);
  assert.equal(normalLocksSafetyFlags.disableShaderPrewarm, false);
  assert.equal(normalLocksSafetyFlags.disableThumbWarmup, false);
} finally {
  for (const key of envKeys) {
    if (saved[key] == null) delete process.env[key];
    else process.env[key] = saved[key];
  }
}

console.log('Runtime profile matrix: PASS (desktop, burn-in, Raspberry safe/stable/ultra-safe and NORMAL locks).');
