export const SHADER_PENDING = Symbol('shader-pending');
export const SHADER_RETRY = Symbol('shader-retry');

// Never query link status or uniform locations while the driver is compiling.
const DEFAULT_PENDING_TIMEOUT_MS = 1800;

export function createParallelShaderCompiler(
  gl,
  onCompile = () => {},
  onFailure = () => {},
  options = {}
) {
  const extension = gl.getExtension('KHR_parallel_shader_compile');
  if (!extension) return null;
  const pendingTimeoutMs = Math.max(
    250,
    Number(options.pendingTimeoutMs) || DEFAULT_PENDING_TIMEOUT_MS
  );
  const retryBackoffMs = Math.max(100, Number(options.retryBackoffMs) || 750);
  const maxRetryBackoffMs = Math.max(retryBackoffMs, Number(options.maxRetryBackoffMs) || 8000);
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const pending = new Map();
  const retryAfter = new Map();
  const retryCounts = new Map();
  return {
    has: key => pending.has(key),
    isBusy: () => pending.size > 0,
    get(key, sources) {
      const blockedUntil = retryAfter.get(key) || 0;
      if (blockedUntil > now()) return SHADER_PENDING;
      if (blockedUntil) retryAfter.delete(key);
      let job = pending.get(key);
      if (!job) {
        // A rapid scene change must not submit another driver compilation
        // while the previous scene is still compiling. Poll without waiting;
        // the caller retains only its latest requested scene and retries it.
        for (const [previousKey, previous] of pending) {
          const completed = gl.getProgramParameter(previous.program, extension.COMPLETION_STATUS_KHR);
          if (!completed && now() - previous.startedAt < pendingTimeoutMs) return SHADER_RETRY;
          pending.delete(previousKey);
          gl.deleteShader(previous.vertex);
          gl.deleteShader(previous.fragment);
          gl.deleteProgram(previous.program);
        }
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
        pending.set(key, { program, vertex, fragment, startedAt: now() });
        onCompile();
        return SHADER_PENDING;
      }
      if (!gl.getProgramParameter(job.program, extension.COMPLETION_STATUS_KHR)) {
        if (now() - job.startedAt < pendingTimeoutMs) return SHADER_PENDING;

        // Some Chromium/GPU combinations never report completion for a large
        // shader bank. Leaving that entry pending forever makes every later
        // scene switch keep the last frame indefinitely. Abort the job so the
        // caller can cache a normal shader failure and recover on the next
        // animation switch.
        pending.delete(key);
        gl.deleteShader(job.vertex);
        gl.deleteShader(job.fragment);
        gl.deleteProgram(job.program);
        console.warn(`WebGL scene compile timed out after ${pendingTimeoutMs}ms`, key);
        const count = (retryCounts.get(key) || 0) + 1;
        retryCounts.set(key, count);
        const delay = Math.min(maxRetryBackoffMs, retryBackoffMs * (2 ** Math.min(count - 1, 4)));
        retryAfter.set(key, now() + delay);
        onFailure({ key, reason: 'timeout', pendingTimeoutMs, retryInMs: delay, retryCount: count });
        return SHADER_RETRY;
      }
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
      retryCounts.delete(key);
      retryAfter.delete(key);
      return job.program;
    }
  };
}
