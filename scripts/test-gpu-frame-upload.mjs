import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../public/gpu_renderer.js', import.meta.url), 'utf8');
const calls = [];
const gl = new Proxy({}, { get: (_, name) => {
  if (/^[A-Z_0-9]+$/.test(name)) return name;
  return (...args) => { calls.push({ name, args }); return {}; };
} });
const context = vm.createContext({ createProgram: () => ({}), canvas: { getContext: () => gl } });
const code = source.slice(source.indexOf('export function createShaderSceneRenderer('), source.indexOf('export function shaderPaletteId('))
  .replace('export function', 'function')
  .replace(/import\.meta\.url/g, '"file:///gpu_renderer.js"');
vm.runInContext(code + '\nvar renderer = createShaderSceneRenderer(canvas, { asynchronousCompile: false });', context);
const renderer = context.renderer;
const first = new Uint8Array(18);
const second = new Uint8Array(18).fill(128);
renderer.draw(first, 3, 2, true);
renderer.draw(second, 3, 2, true);
renderer.draw(new Uint8Array(36), 3, 4, true);
renderer.draw(second, 3, 2, false);
const allocations = calls.filter(c => c.name === 'texImage2D');
const updates = calls.filter(c => c.name === 'texSubImage2D');
assert.equal(allocations.length, 2, 'allocate only on first upload and size change');
assert.equal(updates.length, 1);
assert.equal(updates[0].args.at(-1), second, 'upload the current frame');
assert.equal(allocations[1].args[4], 4, 'resize uses the new height');
console.log('GPU frame upload: PASS (reuse, current pixels, resize, disabled output).');

// Reproduce a warm output context and a cold inspector context after a switch.
const jobs = [];
const contextCaches = new WeakMap();
const submissions = [];
const cacheForGl = contextGl => {
  if (!contextCaches.has(contextGl)) contextCaches.set(contextGl, new Map());
  return contextCaches.get(contextGl);
};
const makeGl = () => new Proxy({}, { get: (_, name) => {
  if (name === 'isContextLost') return () => false;
  if (/^[A-Z_0-9]+$/.test(name)) return name;
  return () => ({});
} });
const testContext = vm.createContext({
  createProgram: () => ({}), setUniforms() {}, cacheForGl,
  FAILED_SHADER: Symbol('failed'), sceneShaderKey: scene => scene.key,
  setTimeout: fn => jobs.push(fn),
  shaderForScene(contextGl, _, scene, compile) {
    const cache = cacheForGl(contextGl);
    if (compile && !cache.has(scene.key)) {
      submissions.push(scene.key);
      cache.set(scene.key, { program: {}, locations: {}, uniforms: {} });
    }
    return cache.get(scene.key);
  }
});
vm.runInContext(code, testContext);
const makeRenderer = () => testContext.createShaderSceneRenderer(
  { width: 10, height: 10, getContext: () => makeGl() }, { compileOnDraw: false });
const output = makeRenderer();
const inspector = makeRenderer();
const scene = { enabled: true, key: 'next-animation' };
assert.equal(output.drawShaderScene(scene), false);
assert.equal(submissions.length, 0, 'draw must not submit compilation inline');
assert.equal(jobs.length, 0, 'no async compiler means no deferred blocking compile');
assert.equal(inspector.canDrawShaderScene(scene), false, 'output program cannot warm another context');
assert.equal(inspector.drawShaderScene(scene), false);
assert.equal(jobs.length, 0, 'repeated misses stay non-blocking');
const newest = { enabled: true, key: 'latest-animation' };
assert.equal(inspector.canDrawShaderScene(newest), false);
assert.deepEqual(submissions, []);
assert.equal(inspector.drawShaderScene(newest), false, 'cold inspector stays on safe fallback');
assert.equal(jobs.length, 0);
console.log('GPU scene preparation: PASS (context isolation, no blocking fallback compile).');

const layerShaderStart = source.indexOf('function layerShaderForGpu(');
const layerShaderEnd = source.indexOf('\nfunction buildLedUvs', layerShaderStart);
const layerShaderCode = source.slice(layerShaderStart, layerShaderEnd);
const layerPending = Symbol('pending');
const layerRetry = Symbol('retry');
const syncLayerCompiles = [];
const layerTestContext = vm.createContext({
  Map,
  WeakMap,
  layerGpuKeyCache: new WeakMap(),
  hashString: () => 'shader-hash',
  shaderHelpers: () => '',
  parallelSceneCompilers: new Map(),
  createParallelShaderCompiler: () => null,
  getCachedShader(_gl, _key, compile, options) {
    if (!options.compileIfMissing) return null;
    const result = compile();
    return result === layerPending || result === layerRetry ? null : result;
  },
  FAILED_SHADER: Symbol('failed'),
  SHADER_PENDING: layerPending,
  SHADER_RETRY: layerRetry,
  createProgram() {
    syncLayerCompiles.push('createProgram');
    return {};
  }
});
vm.runInContext(`${layerShaderCode}
  const gl = {};
  const gpu = { functionName: 'cold-layer', code: 'float shade() { return 1.0; }' };
  var shader = layerShaderForGpu(gl, new Map(), gpu, true);`, layerTestContext);
assert.equal(layerTestContext.shader, null);
assert.equal(syncLayerCompiles.length, 0, 'non-blocking layer previews must not sync compile without KHR support');

let parallelLayerSubmissions = 0;
const parallelLayerCompiler = {
  get() {
    parallelLayerSubmissions++;
    return layerPending;
  },
  has() { return true; }
};
const parallelLayerContext = vm.createContext({
  Map,
  WeakMap,
  layerGpuKeyCache: new WeakMap(),
  hashString: () => 'shader-hash',
  shaderHelpers: () => '',
  parallelSceneCompilers: new Map(),
  parallelLayerCompiler,
  createParallelShaderCompiler: () => null,
  getCachedShader(_gl, _key, compile, options) {
    if (!options.compileIfMissing) return null;
    const result = compile();
    return result === layerPending || result === layerRetry ? null : result;
  },
  FAILED_SHADER: Symbol('failed'),
  SHADER_PENDING: layerPending,
  SHADER_RETRY: layerRetry,
  createProgram() {
    syncLayerCompiles.push('unexpected');
    return {};
  }
});
vm.runInContext(`${layerShaderCode}
  const gl = {};
  parallelSceneCompilers.set(gl, parallelLayerCompiler);
  const gpu = { functionName: 'cold-layer', code: 'float shade() { return 1.0; }' };
  var shader = layerShaderForGpu(gl, new Map(), gpu, true);`, parallelLayerContext);
assert.equal(parallelLayerSubmissions, 1, 'non-blocking layer previews should submit async compilation when supported');
assert.equal(syncLayerCompiles.length, 0);
console.log('Layer shader compilation: PASS (non-blocking path never falls through to sync compile).');
