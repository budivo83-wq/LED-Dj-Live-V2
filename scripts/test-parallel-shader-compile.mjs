import assert from 'node:assert/strict';
import { createParallelShaderCompiler, SHADER_PENDING } from '../public/runtime/parallel_shader_compile.js';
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
assert.equal(compiler.get('a',sources), SHADER_PENDING);
assert.equal(statusReads,0);
for(let i=0;i<10;i++) assert.equal(compiler.get('a',sources),SHADER_PENDING);
assert.equal(built,1,'polling must not rebuild sources or submit compilation again');
complete=true;
assert.ok(compiler.get('a',sources));
assert.equal(compiler.has('a'),false);
assert.equal(statusReads,1);
assert.equal(deletedShaders,2);
linked=false;
assert.equal(compiler.get('b',sources),SHADER_PENDING);
assert.equal(compiler.get('b',sources),null);
assert.equal(deletedPrograms,1);
assert.equal(createParallelShaderCompiler({...gl,getExtension:()=>null}),null);
console.log('Parallel compiler: PASS (nonblocking polls, single submission, failure cleanup, extension fallback).');
