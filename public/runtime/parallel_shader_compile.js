export const SHADER_PENDING = Symbol('shader-pending');

// Never query link status or uniform locations while the driver is compiling.
export function createParallelShaderCompiler(gl, onCompile = () => {}, onFailure = () => {}) {
  const extension = gl.getExtension('KHR_parallel_shader_compile');
  if (!extension) return null;
  const pending = new Map();
  return {
    has: key => pending.has(key),
    get(key, sources) {
      let job = pending.get(key);
      if (!job) {
        const [vertexSource, fragmentSource] = sources();
        const vertex = gl.createShader(gl.VERTEX_SHADER);
        const fragment = gl.createShader(gl.FRAGMENT_SHADER);
        const program = gl.createProgram();
        if (!vertex || !fragment || !program) {
          if (vertex) gl.deleteShader(vertex);
          if (fragment) gl.deleteShader(fragment);
          if (program) gl.deleteProgram(program);
          onFailure();
          return null;
        }
        gl.shaderSource(vertex, vertexSource);
        gl.shaderSource(fragment, fragmentSource);
        gl.compileShader(vertex);
        gl.compileShader(fragment);
        gl.attachShader(program, vertex);
        gl.attachShader(program, fragment);
        gl.linkProgram(program);
        pending.set(key, { program, vertex, fragment });
        onCompile();
        return SHADER_PENDING;
      }
      if (!gl.getProgramParameter(job.program, extension.COMPLETION_STATUS_KHR)) return SHADER_PENDING;
      pending.delete(key);
      const linked = gl.getProgramParameter(job.program, gl.LINK_STATUS);
      gl.deleteShader(job.vertex);
      gl.deleteShader(job.fragment);
      if (!linked) {
        console.warn('Cannot link WebGL scene', gl.getProgramInfoLog(job.program));
        gl.deleteProgram(job.program);
        onFailure();
        return null;
      }
      return job.program;
    }
  };
}
