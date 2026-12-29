import assert from 'node:assert/strict';
import { createParallelShaderCompiler, SHADER_PENDING, SHADER_RETRY } from '../public/runtime/parallel_shader_compile.js';
let complete = false, built = 0, linked = true, statusReads = 0, deletedShaders = 0, deletedPrograms = 0;
const gl = {
  VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, LINK_STATUS: 3,
  getExtension: () => ({ COMPLETION_STATUS_KHR: 4 }),
  createShader: () => ({}), createProgram: () => ({}), shaderSource() {}, compileShader() {}, attachShader() {}, linkProgram() {},
  getProgramParameter(_, parameter) {
    if(parameter === 4) return complete;
    assert.ok(complete, 'link status must never block on pending driver compilation');
    statusReads++; return linked;
  },
  deleteShader() { deletedShaders++; }, deleteProgram() { deletedPrograms++; }, getProgramInfoLog: () => 'expected test failure'
};
const compiler = createParallelShaderCompiler(gl);
const sources = () => { built++; return ['vertex','fragment']; };
assert.equal(compiler.isBusy(), false);
assert.equal(compiler.get('a',sources), SHADER_PENDING);
assert.equal(compiler.isBusy(), true);
assert.equal(statusReads,0);
for(let i=0;i<10;i++) assert.equal(compiler.get('a',sources),SHADER_PENDING);
assert.equal(built,1,'polling must not rebuild sources or submit compilation again');
complete=true;
assert.ok(compiler.get('a',sources));
assert.equal(compiler.has('a'),false);
assert.equal(compiler.isBusy(), false);
assert.equal(statusReads,1);
assert.equal(deletedShaders,2);
linked=false;
assert.equal(compiler.get('b',sources),SHADER_PENDING);
assert.equal(compiler.get('b',sources),null);
assert.equal(deletedPrograms,1);
assert.equal(createParallelShaderCompiler({...gl,getExtension:()=>null}),null);

let clock = 0, timeoutBuilt = 0, timeoutComplete = false;
const timeoutGl = {
  ...gl,
  getProgramParameter(_, parameter) {
    if(parameter === 4) return timeoutComplete;
    throw new Error('timed out program must not query link status');
  },
  createProgram: () => { timeoutBuilt += 1; return {}; }
};
const timeoutCompiler = createParallelShaderCompiler(timeoutGl, () => {}, () => {}, {
  pendingTimeoutMs: 250, retryBackoffMs: 100, maxRetryBackoffMs: 200, now: () => clock
});
const timeoutSources = () => ['vertex', 'fragment'];
assert.equal(timeoutCompiler.get('timeout', timeoutSources), SHADER_PENDING);
assert.equal(timeoutCompiler.isBusy(), true);
clock = 251;
assert.equal(timeoutCompiler.get('timeout', timeoutSources), SHADER_RETRY);
assert.equal(timeoutCompiler.isBusy(), false);
assert.equal(timeoutBuilt, 1);
assert.equal(timeoutCompiler.get('timeout', timeoutSources), SHADER_PENDING, 'timeout backoff must suppress immediate resubmission');
clock = 352;
assert.equal(timeoutCompiler.get('timeout', timeoutSources), SHADER_PENDING, 'retry must be allowed after backoff');
assert.equal(timeoutBuilt, 2);
let rapidClock = 0, submissions = 0, rapidComplete = false;
const rapidCompiler = createParallelShaderCompiler({
  ...gl,
  createProgram() { submissions++; return {}; },
  getProgramParameter(_, parameter) {
    assert.equal(parameter, 4, 'superseded programs must never query LINK_STATUS');
    return rapidComplete;
  }
}, () => {}, () => {}, { now: () => rapidClock, pendingTimeoutMs: 250 });
assert.equal(rapidCompiler.get('old', sources), SHADER_PENDING);
for (let i = 0; i < 100; i++) {
  assert.equal(rapidCompiler.get('scene-' + i, sources), SHADER_RETRY);
}
assert.equal(submissions, 1, 'rapid switches must not flood the driver');
rapidComplete = true;
assert.equal(rapidCompiler.get('latest', sources), SHADER_PENDING);
assert.equal(rapidCompiler.has('old'), false);
assert.equal(submissions, 2);
rapidComplete = false;
rapidClock = 251;
assert.equal(rapidCompiler.get('after-timeout', sources), SHADER_PENDING);
assert.equal(rapidCompiler.has('latest'), false);
assert.equal(submissions, 3, 'stale job must not prevent the latest scene from starting');
console.log('Parallel compiler: PASS (polling, retries, rapid switches, stale job cleanup).');
