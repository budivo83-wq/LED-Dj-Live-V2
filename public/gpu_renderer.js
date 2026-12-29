import { gpuCatalog } from "./shader_anim_engine.js?v=20260512r1";
import { getAudioReactiveState, getEffectiveAudioReactiveState } from "./runtime/audio_reactive_state.js";
import { getAudioRouterConfig, getAudioRouterShaderState } from "./runtime/audio_router.js";
import { createSceneBankKeyCache } from './runtime/scene_bank_key.js';
import { createParallelShaderCompiler, SHADER_PENDING, SHADER_RETRY } from './runtime/parallel_shader_compile.js';
const EMPTY_MANUAL_COLORS = new Float32Array(9);
const DEFAULT_PARAMS = new Float32Array([0.5, 0.5, 0.5, 0.5]);
const staticUniformCache = new WeakMap();
const FAILED_SHADER = Symbol("FAILED_SHADER");
const PALETTE_IDS = Object.freeze({
  aurora_voltage: 1, velvet_circuit: 2, lunar_coral: 3, acid_mandala: 4,
  desert_neon: 5, deep_space: 6, rose_circuit: 7, plasma_forest: 8,
  chrome_sunset: 9, midnight_rave: 10, abyss_cyan: 11, ember_violet: 12,
  royal_gold: 13, tropical_punch: 14, sakura_night: 15, electric_cyan: 16,
  lava_gold: 17, mint_purple: 18, cobalt_rose: 19, neon_citrus: 20,
  blue_hour: 21, coral_reef: 22, emerald_amber: 23, infrared: 24,
  violet_storm: 25, candy_synth: 26, white_ice: 27, jungle_pulse: 28,
  ocean_depth: 29, ultraviolet: 30, mono_silver: 31, rgb_spectrum: 32,
  copper_blue: 33, frosted_lilac: 34, toxic_sunset: 35, signal_red: 36,
  deep_teal: 37, rose_gold: 38, solar_flare: 39, arctic_laser: 40,
  forest_fire: 41, electric_pink: 42, rainbow_rave: 43, ice: 44
  // Compatibility aliases for profiles saved before the expanded palette
  // catalog. A stale selection must still resolve to a real GPU palette.
  ,aurora: 1, candy: 26, deep_ocean: 29, ember: 5, fire: 35, lava: 35,
  magma: 12, neon: 42, neonlight: 16, purple_fire: 12, rainbow: 43,
  sunset: 9, toxic: 35, laser_rgb: 32, gold_violet: 13,
  arctic_sunrise: 40, blacklight: 37, brass_teal: 37,
  cherry_mint: 18, cobalt_gold: 13, cyber_lime: 23, dusty_rose: 38,
  emerald_ruby: 23, moonlit: 21, synthvawe: 32, synthwave: 32,
  desert_sky: 21, ember_ice: 40, mint_heat: 18, ocean_glow: 11,
  polar_night: 29, retro_arcade: 32, ultraviolet_old: 30
});
const BLEND_MODE_IDS = Object.freeze({
  screen: 1, multiply: 2, mix: 3, max: 4, difference: 5, overlay: 6, darken: 7,
  subtract: 8, lumaMask: 9, strobeGate: 10, beatCut: 11, glitchMix: 12,
  softlight: 13, colorDodge: 14, hardLight: 15, exclusion: 16, colorBurn: 17,
  linearLight: 18, chromatic: 19
});
const FX_MODE_IDS = Object.freeze({
  pulse: 1, strobe: 2, shimmer: 3, spark: 4, gate: 5, wave: 6, crush: 7,
  invert: 8, strobeGate: 9, beatCut: 10, glitchMix: 11
});
const paletteIdCache = new Map();
// Keep scene fragment shaders small. A transition can reference the current
// and previous animation on both layers; with banks of eight that produced up
// to 32 animation functions in one program and created long ANGLE compile
// bursts. Four-function banks cap the same worst case at 16 functions while
// preserving the existing bank-key cache and selector behavior.
const SCENE_SHADER_BANK_SIZE = 4;
const shaderProgramCacheByGl = new WeakMap();
const parallelSceneCompilers = new WeakMap();
const layerGpuKeyCache = new WeakMap();
const shaderStats = {
  cacheHits: 0,
  cacheMisses: 0,
  compileCount: 0,
  compileFailures: 0,
  totalCompileMs: 0,
  lastCompileMs: 0,
  lastCompileAt: 0
};

export function getGpuShaderStats() {
  const avgCompileMs = shaderStats.compileCount > 0 ? (shaderStats.totalCompileMs / shaderStats.compileCount) : 0;
  return {
    ...shaderStats,
    avgCompileMs
  };
}

export function resetGpuShaderStats() {
  shaderStats.cacheHits = 0;
  shaderStats.cacheMisses = 0;
  shaderStats.compileCount = 0;
  shaderStats.compileFailures = 0;
  shaderStats.totalCompileMs = 0;
  shaderStats.lastCompileMs = 0;
  shaderStats.lastCompileAt = 0;
}

export function createLedRenderer(canvas, cellSize, options = {}) {
  if (options?.force2d) return createCanvas2dRenderer(canvas, cellSize, options);
  const glRenderer = createWebGlRenderer(canvas, cellSize, options);
  if (glRenderer) return glRenderer;
  return createCanvas2dRenderer(canvas, cellSize, options);
}

function cacheForGl(gl) {
  let cache = shaderProgramCacheByGl.get(gl);
  if (!cache) {
    cache = new Map();
    shaderProgramCacheByGl.set(gl, cache);
  }
  return cache;
}

function getCachedShader(gl, shaderId, compileFn, options = {}) {
  const { compileIfMissing = true, localCache = null } = options;
  const globalCache = cacheForGl(gl);

  const localHit = localCache?.get(shaderId);
  if (localHit !== undefined) {
    shaderStats.cacheHits += 1;
    return localHit === FAILED_SHADER ? null : localHit;
  }

  const globalHit = globalCache.get(shaderId);
  if (globalHit !== undefined) {
    shaderStats.cacheHits += 1;
    if (localCache) localCache.set(shaderId, globalHit);
    return globalHit === FAILED_SHADER ? null : globalHit;
  }

  if (!compileIfMissing) return null;
  shaderStats.cacheMisses += 1;

  const compiled = compileFn?.();
  if (compiled === SHADER_PENDING || compiled === SHADER_RETRY) return null;
  const cachedValue = compiled || FAILED_SHADER;
  globalCache.set(shaderId, cachedValue);
  if (localCache) localCache.set(shaderId, cachedValue);
  return compiled || null;
}

const layerPreviewRenderers = new WeakMap();

export function renderShaderLayerCanvas(targetCanvas, gpu, options) {
  if (!targetCanvas || !gpu?.code || !gpu?.functionName) return false;
  const context = targetCanvas.getContext("2d");
  if (!context) return false;

  const ownerDocument = targetCanvas.ownerDocument || document;
  let renderer = layerPreviewRenderers.get(ownerDocument);
  if (!renderer) {
    renderer = createLayerShaderRenderer(ownerDocument);
    if (!renderer) return false;
    // Thumbnail tasks are serialized, so one shared WebGL context is enough
    // for the entire selector. A context per tile exceeded Chromium's context
    // limit and made later thumbnails disappear.
    layerPreviewRenderers.set(ownerDocument, renderer);
  }

  const drawOptions = options?.nonBlocking === false
    ? options
    : { ...options, nonBlocking: true };
  if (!renderer.draw(gpu, targetCanvas.width, targetCanvas.height, drawOptions)) return false;
  context.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  context.drawImage(renderer.canvas, 0, 0, targetCanvas.width, targetCanvas.height);
  return true;
}

// The async extension is useful for diagnostics, but some Chromium/ANGLE
// drivers never report completion for programs containing large shader banks.
// Keep the live renderer deterministic; callers that explicitly opt in still
// get the non-blocking compiler for controlled prewarm tests.
export function createShaderSceneRenderer(canvas, {
  asynchronousCompile = false,
  compileOnDraw = true,
  webgl2 = false,
  asyncReadbackWorker = false,
  onContextLost = null,
  onContextRestored = null
} = {}) {
  const contextAttributes = {
    alpha: false,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: false,
    stencil: false
  };
  const gl = (webgl2 ? canvas.getContext("webgl2", contextAttributes) : null)
    || canvas.getContext("webgl", contextAttributes)
    || canvas.getContext("experimental-webgl", contextAttributes);

  if (!gl) return null;
  const supportsAsyncReadback = typeof gl.PIXEL_PACK_BUFFER === "number"
    && typeof gl.fenceSync === "function"
    && typeof gl.getBufferSubData === "function";

  canvas.addEventListener?.("webglcontextlost", (event) => {
    event.preventDefault();
    onContextLost?.(event);
  });
  canvas.addEventListener?.("webglcontextrestored", (event) => {
    onContextRestored?.(event);
  });

  const parallelCompiler = asynchronousCompile
    ? createParallelShaderCompiler(gl,
      () => { shaderStats.compileCount += 2; shaderStats.lastCompileAt = performance.now(); },
      () => { shaderStats.compileFailures += 1; })
    : null;
  if (parallelCompiler) parallelSceneCompilers.set(gl, parallelCompiler);

  const positionBuffer = gl.createBuffer();
  const uvBuffer = gl.createBuffer();
  const sceneUvBuffer = gl.createBuffer();
  const programs = new Map();
  let readySceneKey = '';
  let readySceneShader = null;
  // Programs belong to this WebGL context. A warm output context cannot
  // prepare the separate shader inspector. Coalesce misses outside draw/click.
  let requestedScene = null;
  let preparationScheduled = false;
  function requestScenePreparation(scene) {
    // There is no non-blocking shader compiler without KHR_parallel_shader_compile.
    // Scheduling createProgram from idle still blocks the browser later, often
    // just after READY. Leave the scene cold and let the render backend choose
    // its safe CPU/hold fallback instead of freezing the whole application.
    const parallelCompiler = typeof parallelSceneCompilers !== "undefined"
      ? parallelSceneCompilers.get(gl)
      : null;
    if (!compileOnDraw && !parallelCompiler) return;
    if (cacheForGl(gl).get(`scene:${sceneShaderKey(scene)}`) === FAILED_SHADER) return;
    requestedScene = scene;
    if (preparationScheduled) return;
    preparationScheduled = true;
    const prepare = () => {
      preparationScheduled = false;
      const target = requestedScene;
      requestedScene = null;
      if (gl.isContextLost?.()) return;
      shaderForScene(gl, programs, target, true);
    };
    if (parallelCompiler) {
      // Start non-blocking compilation promptly; waiting for an idle slot can
      // consume much of a short transition before its target shader is ready.
      setTimeout(prepare, 0);
    } else if (typeof requestIdleCallback === "function") {
      requestIdleCallback(prepare, { timeout: 120 });
    } else {
      setTimeout(prepare, 16);
    }
  }
  const frameTexture = gl.createTexture();
  let frameTextureWidth = 0;
  let frameTextureHeight = 0;
  const frameProgram = createProgram(gl, `
    attribute vec2 a_position;
    attribute vec2 a_uv;
    varying vec2 v_uv;

    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
      v_uv = a_uv;
    }
  `, `
    precision mediump float;
    varying vec2 v_uv;
    uniform sampler2D u_frame;

    void main() {
      gl_FragColor = texture2D(u_frame, v_uv);
    }
  `);
  const frameLocations = frameProgram ? {
    position: gl.getAttribLocation(frameProgram, "a_position"),
    uv: gl.getAttribLocation(frameProgram, "a_uv"),
    frame: gl.getUniformLocation(frameProgram, "u_frame")
  } : null;
  const positions = new Float32Array([-1, 1, 1, 1, -1, -1, -1, -1, 1, 1, 1, -1]);
  const uvs = new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]);

  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, sceneUvBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.DYNAMIC_DRAW);
  if (frameTexture) {
    gl.bindTexture(gl.TEXTURE_2D, frameTexture);
    // STEP37ED: when shader preview falls back to the low-resolution master
    // LED buffer during live output, LINEAR filtering smears the 30x10 pixels
    // across the large preview. Use nearest-neighbour for that frame texture so
    // the monitor stays crisp; real GPU shader-scene rendering remains full-res.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);

  let lastWidth = 0;
  let lastHeight = 0;
  let lastSceneScaleX = 1;
  let lastSceneScaleY = 1;
  let readbackRgba = null;
  let readbackFrames = [null, null];
  let readbackFrameIndex = 0;
  let drawRevision = 0;
  let readbackRevision = -1;
  let readbackFrame = null;
  let readbackWorker = null;
  let readbackWorkerFailed = false;
  let readbackWorkerBusy = false;
  let readbackPbo = null;
  let readbackFence = null;
  let readbackRgbaForWorker = null;
  let asyncReadbackFrame = null;
  let asyncReadbackFrameAt = 0;
  let asyncReadbackGeneration = 0;
  let asyncReadbackSequence = 0;
  if (asyncReadbackWorker && supportsAsyncReadback && typeof Worker === "function") {
    try {
      readbackWorker = new Worker(new URL("./runtime/gpu_readback_worker.js", import.meta.url), { type: "module" });
      readbackWorker.onmessage = (event) => {
        const data = event?.data || {};
        readbackWorkerBusy = false;
        if (data.type !== "frame" || !(data.rgbBuffer instanceof ArrayBuffer)
          || !(data.rgbaBuffer instanceof ArrayBuffer)) {
          console.warn("GPU async readback worker returned an invalid frame", data.message || data.type || "unknown");
          readbackWorkerFailed = true;
          return;
        }
        if (data.generation === asyncReadbackGeneration) {
          asyncReadbackFrame = new Uint8Array(data.rgbBuffer);
          asyncReadbackFrameAt = performance.now();
          readbackRgbaForWorker = new Uint8Array(data.rgbaBuffer);
        }
      };
      readbackWorker.onerror = (event) => {
        console.warn("GPU async readback worker crashed", event?.message || "unknown worker error");
        readbackWorkerFailed = true;
        readbackWorkerBusy = false;
        readbackWorker.terminate();
        readbackWorker = null;
      };
      readbackWorker.onmessageerror = () => {
        console.warn("GPU async readback worker message could not be decoded");
        readbackWorkerFailed = true;
        readbackWorkerBusy = false;
        readbackWorker.terminate();
        readbackWorker = null;
      };
    } catch (error) {
      console.warn("GPU async readback worker unavailable", error);
      readbackWorkerFailed = true;
    }
  }
  const canReadBackAsync = () => supportsAsyncReadback
    && Boolean(readbackWorker)
    && !readbackWorkerFailed;

  function readFrameAsync() {
    if (!canReadBackAsync() || !lastWidth || !lastHeight) {
      return { supported: false, frame: null, ageMs: Infinity };
    }
    const rgbaSize = lastWidth * lastHeight * 4;
    if (readbackFence) {
      const status = gl.clientWaitSync(readbackFence, 0, 0);
      if (status === gl.WAIT_FAILED) {
        readbackWorkerFailed = true;
        gl.deleteSync(readbackFence);
        readbackFence = null;
        return { supported: false, frame: null, ageMs: Infinity };
      }
      if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
        if (!readbackRgbaForWorker || readbackRgbaForWorker.byteLength !== rgbaSize) {
          readbackRgbaForWorker = new Uint8Array(rgbaSize);
        }
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, readbackPbo);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, readbackRgbaForWorker);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.deleteSync(readbackFence);
        readbackFence = null;
        const generation = asyncReadbackGeneration;
        const sequence = ++asyncReadbackSequence;
        const rgbaBuffer = readbackRgbaForWorker.buffer;
        readbackRgbaForWorker = null;
        readbackWorkerBusy = true;
        try {
          readbackWorker.postMessage({
            type: "convert",
            width: lastWidth,
            height: lastHeight,
            generation,
            sequence,
            rgbaBuffer
          }, [rgbaBuffer]);
        } catch (error) {
          readbackWorkerBusy = false;
          readbackWorkerFailed = true;
          console.warn("GPU async readback worker rejected a frame", error);
          return { supported: false, frame: null, ageMs: Infinity };
        }
      }
    }
    if (!readbackFence && !readbackWorkerBusy) {
      if (!readbackPbo) readbackPbo = gl.createBuffer();
      if (!readbackPbo) {
        readbackWorkerFailed = true;
        return { supported: false, frame: null, ageMs: Infinity };
      }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, readbackPbo);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, rgbaSize, gl.STREAM_READ);
      gl.readPixels(0, 0, lastWidth, lastHeight, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      readbackFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      if (!readbackFence) {
        readbackWorkerFailed = true;
        return { supported: false, frame: null, ageMs: Infinity };
      }
      gl.flush();
    }
    return {
      supported: true,
      frame: asyncReadbackFrame,
      ageMs: asyncReadbackFrame ? Math.max(0, performance.now() - asyncReadbackFrameAt) : Infinity
    };
  }

  return {
    kind: "webgl",
    supportsAsyncShaderCompile: Boolean(parallelCompiler),
    get supportsAsyncReadback() {
      return canReadBackAsync();
    },
    resize(width, height) {
      const detached = canvas.ownerDocument?.defaultView?.__ledPreviewWindowSizes?.[canvas.id];
      const shortest = Math.max(1, Math.min(width, height));
      const sceneScaleX = detached ? width / shortest : 1;
      const sceneScaleY = detached ? height / shortest : 1;
      if (width === lastWidth && height === lastHeight
        && sceneScaleX === lastSceneScaleX && sceneScaleY === lastSceneScaleY) return;
      lastWidth = width;
      lastHeight = height;
      lastSceneScaleX = sceneScaleX;
      lastSceneScaleY = sceneScaleY;
      readbackRevision = -1;
      readbackFrame = null;
      asyncReadbackGeneration += 1;
      asyncReadbackFrame = null;
      asyncReadbackFrameAt = 0;
      if (readbackFence) {
        gl.deleteSync(readbackFence);
        readbackFence = null;
      }
      readbackRgbaForWorker = null;
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const sceneUvs = new Float32Array(uvs.length);
      for (let index = 0; index < uvs.length; index += 2) {
        sceneUvs[index] = (uvs[index] - 0.5) * sceneScaleX + 0.5;
        sceneUvs[index + 1] = (uvs[index + 1] - 0.5) * sceneScaleY + 0.5;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, sceneUvBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, sceneUvs, gl.DYNAMIC_DRAW);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    drawShaderScene(scene) {
      if (canvas.width !== lastWidth || canvas.height !== lastHeight) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      if (!scene?.enabled) {
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        drawRevision += 1;
        return true;
      }

      // The dedicated Shader preview must remain visibly GPU-backed even if a
      // scene was not present in the startup cache. This renderer is isolated
      // from the LED/output path; the output renderer below stays compile-free.
      const sceneKey = sceneShaderKey(scene);
      const shader = readySceneKey === sceneKey && readySceneShader
        ? readySceneShader
        : shaderForScene(gl, programs, scene, compileOnDraw);
      if (!shader) {
        requestScenePreparation(scene);
        return false;
      }
      readySceneKey = sceneKey;
      readySceneShader = shader;

      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(shader.program);

      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(shader.locations.position);
      gl.vertexAttribPointer(shader.locations.position, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, sceneUvBuffer);
      gl.enableVertexAttribArray(shader.locations.uv);
      gl.vertexAttribPointer(shader.locations.uv, 2, gl.FLOAT, false, 0, 0);

      setUniforms(gl, shader.uniforms, scene);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      drawRevision += 1;
      return true;
    },
    draw(frame, matrixWidth, matrixHeight, enabled) {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!enabled || !frame?.length || !frameLocations || !frameTexture) {
        drawRevision += 1;
        return;
      }

      gl.bindTexture(gl.TEXTURE_2D, frameTexture);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      const textureWidth = Math.max(1, matrixWidth);
      const textureHeight = Math.max(1, matrixHeight);
      if (frameTextureWidth === textureWidth && frameTextureHeight === textureHeight) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, textureWidth, textureHeight, gl.RGB, gl.UNSIGNED_BYTE, frame);
      } else {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGB,
          textureWidth,
          textureHeight,
          0,
          gl.RGB,
          gl.UNSIGNED_BYTE,
          frame
        );
        frameTextureWidth = textureWidth;
        frameTextureHeight = textureHeight;
      }

      gl.useProgram(frameProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(frameLocations.position);
      gl.vertexAttribPointer(frameLocations.position, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
      gl.enableVertexAttribArray(frameLocations.uv);
      gl.vertexAttribPointer(frameLocations.uv, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(frameLocations.frame, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      drawRevision += 1;
    },
    readFrame() {
      if (!lastWidth || !lastHeight) return null;
      if (readbackRevision === drawRevision && readbackFrame) return readbackFrame;
      const rgbaSize = lastWidth * lastHeight * 4;
      const frameSize = lastWidth * lastHeight * 3;
      if (!readbackRgba || readbackRgba.length !== rgbaSize) readbackRgba = new Uint8Array(rgbaSize);
      if (!readbackFrames[0] || readbackFrames[0].length !== frameSize) {
        readbackFrames = [new Uint8Array(frameSize), new Uint8Array(frameSize)];
        readbackFrameIndex = 0;
        readbackFrame = null;
      }
      gl.readPixels(0, 0, lastWidth, lastHeight, gl.RGBA, gl.UNSIGNED_BYTE, readbackRgba);
      const frame = readbackFrames[readbackFrameIndex];
      readbackFrameIndex = 1 - readbackFrameIndex;
      // Copy bottom-up RGBA readback to top-down RGB with linear indices.
      // Keeping the row offsets outside the pixel loop avoids repeated
      // multiplications on every output tick.
      for (let sourceRow = lastHeight - 1, targetRow = 0; sourceRow >= 0; sourceRow -= 1, targetRow += 1) {
        let source = sourceRow * lastWidth * 4;
        let target = targetRow * lastWidth * 3;
        const sourceEnd = source + lastWidth * 4;
        for (; source < sourceEnd; source += 4, target += 3) {
          frame[target] = readbackRgba[source];
          frame[target + 1] = readbackRgba[source + 1];
          frame[target + 2] = readbackRgba[source + 2];
        }
      }
      readbackFrame = frame;
      readbackRevision = drawRevision;
      return frame;
    },
    readFrameAsync,
    canDrawShaderScene(scene) {
      if (!scene?.enabled) return false;
      const sceneKey = sceneShaderKey(scene);
      if (readySceneKey === sceneKey && readySceneShader) return true;
      const shader = shaderForScene(gl, programs, scene, false);
      if (shader) {
        readySceneKey = sceneKey;
        readySceneShader = shader;
      } else {
        requestScenePreparation(scene);
      }
      return Boolean(shader);
    },
    isShaderSceneReady(scene) {
      if (!scene?.enabled) return false;
      const sceneKey = sceneShaderKey(scene);
      const shader = shaderForScene(gl, programs, scene, false);
      if (shader) {
        readySceneKey = sceneKey;
        readySceneShader = shader;
      }
      // Pure cache/pending probe: unlike canDrawShaderScene(), never enqueue
      // an idle compile while the live transition is running.
      return Boolean(shader);
    },
    warmupShaderScene(scene) {
      if (!scene?.enabled) return false;
      // This method is an explicit startup operation. It is allowed to finish
      // a program even when normal draw calls are cache-only; drawShaderScene
      // still never compiles a cold program during live interaction.
      const shader = shaderForScene(gl, programs, scene, true);
      if (!shader) return false;
      gl.useProgram(shader.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(shader.locations.position);
      gl.vertexAttribPointer(shader.locations.position, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
      gl.enableVertexAttribArray(shader.locations.uv);
      gl.vertexAttribPointer(shader.locations.uv, 2, gl.FLOAT, false, 0, 0);
      setUniforms(gl, shader.uniforms, scene);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      return true;
    }
  };
}

export function shaderPaletteId(file) {
  return paletteId(file);
}

export function warmupLayerPreviewShaders(onProgress) {
  const renderer = createLayerShaderRenderer();
  if (!renderer) return Promise.resolve();
  const catalog = gpuCatalog() || {};
  const list = Object.values(catalog).filter((gpu) => gpu?.code && gpu?.functionName);
  if (!list.length) return Promise.resolve();
  let index = 0;
  onProgress?.(0, list.length);

  return new Promise((resolve) => {
    const step = (deadline) => {
      let count = 0;
      while (index < list.length) {
        const timeLeft = typeof deadline?.timeRemaining === "function" ? deadline.timeRemaining() : 8;
        if (count > 0 && timeLeft < 3) break;
        renderer.draw(list[index], 16, 16, {
          time: 0,
          beat: 0,
          params: DEFAULT_PARAMS,
          paletteFile: "aurora_voltage",
          manualPalette: null,
          flip: false,
          mirrorX: false,
          mirrorY: false
        });
        index += 1;
        count += 1;
        onProgress?.(index, list.length);
        if (count >= 1) break;
      }
      if (index < list.length) {
        if ("requestIdleCallback" in window) requestIdleCallback(step, { timeout: 120 });
        else setTimeout(() => step({ timeRemaining: () => 8 }), 16);
        return;
      }
      resolve();
    };

    if ("requestIdleCallback" in window) requestIdleCallback(step, { timeout: 120 });
    else setTimeout(() => step({ timeRemaining: () => 8 }), 16);
  });
}

function createWebGlRenderer(canvas, cellSize, options = {}) {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: false,
    stencil: false
  }) || canvas.getContext("experimental-webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: false,
    stencil: false
  });

  if (!gl) return null;

  const program = createProgram(gl, `
    attribute vec2 a_position;
    attribute vec3 a_color;
    varying vec3 v_color;

    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
      v_color = a_color;
    }
  `, `
    precision mediump float;
    varying vec3 v_color;

    void main() {
      gl_FragColor = vec4(v_color, 1.0);
    }
  `);

  if (!program) return null;

  const positionBuffer = gl.createBuffer();
  const uvBuffer = gl.createBuffer();
  const colorBuffer = gl.createBuffer();
  const positionLocation = gl.getAttribLocation(program, "a_position");
  const colorLocation = gl.getAttribLocation(program, "a_color");
  const shaderPrograms = new Map();

  let lastWidth = 0;
  let lastHeight = 0;
  let lastMatrixWidth = 0;
  let lastMatrixHeight = 0;
  let currentFlipY = Boolean(options.flipY);
  let vertexCount = 0;
  let colorData = new Float32Array(0);
  // Keep the live readback path allocation-free. A single reusable frame is
  // unsafe because the frame bus/output writer can still consume the previous
  // packet while the next render tick is filling its buffer.
  let readbackRgba = null;
  let readbackFrames = [null, null];
  let readbackFrameIndex = 0;
  let drawRevision = 0;
  let readbackRevision = -1;
  let readbackFrame = null;

  gl.useProgram(program);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);

  return {
    kind: "webgl",
    resize(width, height, matrixWidth, matrixHeight) {
      if (
        width === lastWidth &&
        height === lastHeight &&
        matrixWidth === lastMatrixWidth &&
        matrixHeight === lastMatrixHeight
      ) {
        return;
      }

      lastWidth = width;
      lastHeight = height;
      lastMatrixWidth = matrixWidth;
      lastMatrixHeight = matrixHeight;
      readbackRevision = -1;
      readbackFrame = null;
      gl.viewport(0, 0, width, height);

      currentFlipY = Boolean(options.flipY);
      const positions = buildLedPositions(width, height, matrixWidth, matrixHeight, cellSize, { flipY: currentFlipY });
      const uvs = buildLedUvs(matrixWidth, matrixHeight);
      vertexCount = positions.length / 2;
      colorData = new Float32Array(vertexCount * 3);

      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, colorData.byteLength, gl.DYNAMIC_DRAW);
    },
    draw(frame, matrixWidth, matrixHeight, enabled, drawOptions = {}) {
      const flipY = drawOptions.flipY == null ? Boolean(options.flipY) : Boolean(drawOptions.flipY);
      if (flipY !== currentFlipY && lastWidth && lastHeight) {
        currentFlipY = flipY;
        const positions = buildLedPositions(lastWidth, lastHeight, lastMatrixWidth, lastMatrixHeight, cellSize, { flipY });
        gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
      }
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!enabled || !frame?.length || !vertexCount) {
        drawRevision += 1;
        return;
      }

      let colorOffset = 0;
      for (let i = 0; i < matrixWidth * matrixHeight; i += 1) {
        const r = frame[i * 3] / 255;
        const g = frame[i * 3 + 1] / 255;
        const b = frame[i * 3 + 2] / 255;
        for (let v = 0; v < 6; v += 1) {
          colorData[colorOffset] = r;
          colorData[colorOffset + 1] = g;
          colorData[colorOffset + 2] = b;
          colorOffset += 3;
        }
      }

      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, colorData);
      gl.enableVertexAttribArray(colorLocation);
      gl.vertexAttribPointer(colorLocation, 3, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
      drawRevision += 1;
    },
    drawShaderScene(scene) {
      if (!scene?.enabled || !vertexCount) {
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        drawRevision += 1;
        return true;
      }

      // Do not compile synchronously from the live render tick. Startup
      // prewarm owns compilation; a miss returns false and the caller keeps a
      // valid fallback frame.
      const shader = shaderForScene(gl, shaderPrograms, scene, false);
      if (!shader) return false;

      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(shader.program);

      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(shader.locations.position);
      gl.vertexAttribPointer(shader.locations.position, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
      gl.enableVertexAttribArray(shader.locations.uv);
      gl.vertexAttribPointer(shader.locations.uv, 2, gl.FLOAT, false, 0, 0);

      setUniforms(gl, shader.uniforms, scene);
      gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
      drawRevision += 1;
      return true;
    },
    readFrame() {
      if (!lastWidth || !lastHeight) return null;
      if (readbackRevision === drawRevision && readbackFrame) return readbackFrame;
      const rgbaSize = lastWidth * lastHeight * 4;
      const frameSize = lastWidth * lastHeight * 3;
      if (!readbackRgba || readbackRgba.length !== rgbaSize) readbackRgba = new Uint8Array(rgbaSize);
      if (!readbackFrames[0] || readbackFrames[0].length !== frameSize) {
        readbackFrames = [new Uint8Array(frameSize), new Uint8Array(frameSize)];
        readbackFrameIndex = 0;
        readbackFrame = null;
      }
      gl.readPixels(0, 0, lastWidth, lastHeight, gl.RGBA, gl.UNSIGNED_BYTE, readbackRgba);
      const frame = readbackFrames[readbackFrameIndex];
      readbackFrameIndex = 1 - readbackFrameIndex;
      for (let sourceRow = lastHeight - 1, targetRow = 0; sourceRow >= 0; sourceRow -= 1, targetRow += 1) {
        let source = sourceRow * lastWidth * 4;
        let target = targetRow * lastWidth * 3;
        const sourceEnd = source + lastWidth * 4;
        for (; source < sourceEnd; source += 4, target += 3) {
          frame[target] = readbackRgba[source];
          frame[target + 1] = readbackRgba[source + 1];
          frame[target + 2] = readbackRgba[source + 2];
        }
      }
      readbackFrame = frame;
      readbackRevision = drawRevision;
      return frame;
    },
    canDrawShaderScene(scene) {
      if (!scene?.enabled || !vertexCount) return false;
      return Boolean(shaderForScene(gl, shaderPrograms, scene, false));
    },
    warmupShaderScene(scene) {
      if (!scene?.enabled) return false;
      const shader = shaderForScene(gl, shaderPrograms, scene, true);
      if (!shader || !vertexCount) return Boolean(shader);

      // One offscreen-style draw call right after compile/load to avoid first-use GPU hitch.
      gl.useProgram(shader.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(shader.locations.position);
      gl.vertexAttribPointer(shader.locations.position, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
      gl.enableVertexAttribArray(shader.locations.uv);
      gl.vertexAttribPointer(shader.locations.uv, 2, gl.FLOAT, false, 0, 0);
      setUniforms(gl, shader.uniforms, scene);
      gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
      return true;
    }
  };
}

function createCanvas2dRenderer(canvas, cellSize, options = {}) {
  const context = canvas.getContext("2d");
  const pixels = canvas.ownerDocument.createElement("canvas");
  const pixelContext = pixels.getContext("2d", { alpha: false });
  let image = null;
  return {
    kind: "2d",
    resize() {},
    drawShaderScene() {
      return false;
    },
    readFrame() {
      return null;
    },
    draw(frame, matrixWidth, matrixHeight, enabled, drawOptions = {}) {
      if (!enabled || !frame?.length) {
        context.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      if (!image || pixels.width !== matrixWidth || pixels.height !== matrixHeight) {
        pixels.width = matrixWidth;
        pixels.height = matrixHeight;
        image = pixelContext.createImageData(matrixWidth, matrixHeight);
        for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
      }
      let target = 0;
      for (let y = 0; y < matrixHeight; y += 1) {
        const flipY = drawOptions.flipY == null ? Boolean(options.flipY) : Boolean(drawOptions.flipY);
        const sourceY = flipY ? matrixHeight - 1 - y : y;
        for (let x = 0; x < matrixWidth; x += 1) {
          const offset = (sourceY * matrixWidth + x) * 3;
          image.data[target] = frame[offset];
          image.data[target + 1] = frame[offset + 1];
          image.data[target + 2] = frame[offset + 2];
          target += 4;
        }
      }
      // Pixel Big's direct projection keeps the destination at the native
      // matrix dimensions. Avoid an otherwise redundant offscreen upload plus
      // drawImage copy; CSS performs the one visible fullscreen scale.
      if (canvas.width === matrixWidth && canvas.height === matrixHeight) {
        context.putImageData(image, 0, 0);
        return;
      }
      pixelContext.putImageData(image, 0, 0);
      const targetWidth = Math.max(1, canvas.width || matrixWidth * cellSize);
      const targetHeight = Math.max(1, canvas.height || matrixHeight * cellSize);
      if (targetWidth !== matrixWidth * cellSize || targetHeight !== matrixHeight * cellSize) {
        context.clearRect(0, 0, canvas.width, canvas.height);
      }
      context.imageSmoothingEnabled = false;
      // Direct Pixel Big keeps a matrix-sized backing canvas and is enlarged
      // once by CSS in its popup. The old fixed cell-size destination (8x)
      // overflowed that 300x16 backing store and clipped almost the entire
      // frame. Normal embedded preview still has the same 8x dimensions, so
      // it follows this exact path without a visual change.
      context.drawImage(pixels, 0, 0, targetWidth, targetHeight);
    }
  };
}

function createLayerShaderRenderer(documentRef = document) {
  const canvas = documentRef.createElement("canvas");
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    // This renderer is copied into a 2D target immediately after each draw.
    // Keep its backbuffer stable across the WebGL -> Canvas2D hand-off;
    // Chromium/ANGLE may otherwise expose the previous thumbnail when the
    // default discardable drawing buffer is used.
    preserveDrawingBuffer: true,
    stencil: false
  });
  if (!gl) return null;

  const positionBuffer = gl.createBuffer();
  const uvBuffer = gl.createBuffer();
  const programs = new Map();
  const positions = new Float32Array([-1, 1, 1, 1, -1, -1, -1, -1, 1, 1, 1, -1]);
  const uvs = new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]);
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);

  return {
    canvas,
    draw(gpu, width, height, options) {
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      gl.viewport(0, 0, width, height);

      const shader = layerShaderForGpu(gl, programs, gpu, options?.nonBlocking === true);
      if (!shader) {
        const key = layerGpuKeyCache.get(gpu);
        const parallel = parallelSceneCompilers.get(gl);
        options?.onCompilePending?.(Boolean(
          (key && parallel?.has(`layer:${key}`)) || parallel?.isBusy?.()
        ));
        return false;
      }

      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(shader.program);

      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(shader.locations.position);
      gl.vertexAttribPointer(shader.locations.position, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
      gl.enableVertexAttribArray(shader.locations.uv);
      gl.vertexAttribPointer(shader.locations.uv, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(shader.uniforms.u_resolution, width, height);
      gl.uniform1f(shader.uniforms.u_time, options?.time ?? 0);
      gl.uniform1f(shader.uniforms.u_beat, options?.beat ?? 0);
      // Keep layer rendering on the authoritative live router path. The
      // shared audio-frame cache already deduplicates the output/scene path;
      // this preview path may receive mutable audio objects from legacy UI
      // callers, so object-identity caching here can freeze reactivity.
      const sourceAudio = options?.audio ?? getAudioReactiveState();
      // Isolated gallery previews intentionally bypass the live router. Keep
      // their deterministic test signal intact even when the live audio
      // router is disabled; otherwise getEffectiveAudioReactiveState() would
      // replace it with an all-zero default and many reactive shaders appear
      // completely black.
      const effectiveAudio = options?.bypassAudioRouter === true
        ? sourceAudio
        : getEffectiveAudioReactiveState(sourceAudio);
      // Gallery thumbnails may use an isolated deterministic test signal. It
      // must remain visible even when the live Audio Router is disabled, while
      // all Performance/output calls continue through the authoritative route.
      const shaderState = options?.bypassAudioRouter === true
        ? { shader: effectiveAudio, targetBus: {} }
        : getAudioRouterShaderState(effectiveAudio, getAudioRouterConfig());
      const shaderAudio = shaderState.shader;
      const shaderTargets = shaderState.targetBus;
      gl.uniform4f(shader.uniforms.u_audioBands, shaderAudio.bass || 0, shaderAudio.mid || 0, shaderAudio.treble || 0, shaderAudio.energy || 0);
      gl.uniform4f(shader.uniforms.u_audioEvents, shaderAudio.beatPulse || 0, shaderAudio.onset || 0, shaderAudio.bpm || 0, shaderAudio.confidence || 0);
      gl.uniform4f(shader.uniforms.u_audioRhythm, shaderAudio.beatPhase || 0, shaderAudio.barPhase || 0, shaderAudio.impact || 0, shaderAudio.air || 0);
      gl.uniform4f(shader.uniforms.u_audioInstruments, shaderAudio.kick || 0, shaderAudio.snare || 0, shaderAudio.hihat || 0, shaderAudio.drop || 0);
      gl.uniform4f(shader.uniforms.u_audioStructure, shaderAudio.groove || 0, shaderAudio.downbeat || 0, shaderAudio.brightness || 0, shaderAudio.spectralFlux || 0);
      gl.uniform4f(shader.uniforms.u_audioTargets, shaderTargets.shaderParam0 || 0, shaderTargets.shaderParam1 || 0, shaderTargets.shaderParam2 || 0, shaderTargets.shaderParam3 || 0);
      gl.uniform4fv(shader.uniforms.u_params, options?.params ?? DEFAULT_PARAMS);
      gl.uniform1i(shader.uniforms.u_palette, paletteId(options?.paletteFile));
      gl.uniform1i(shader.uniforms.u_manualEnabled, options?.manualPalette?.enabled ? 1 : 0);
      gl.uniform1i(shader.uniforms.u_manualCount, options?.manualPalette?.count ?? 0);
      gl.uniform3fv(shader.uniforms.u_manualColors, options?.manualPalette?.colors ?? EMPTY_MANUAL_COLORS);
      gl.uniform2f(shader.uniforms.u_mirror, options?.mirrorX ? 1 : 0, options?.mirrorY ? 1 : 0);
      gl.uniform1f(shader.uniforms.u_flip, options?.flip ? 1 : 0);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      return true;
    }
  };
}

function layerShaderForGpu(gl, cache, gpu, nonBlocking = false) {
  // GPU descriptors are stable module objects. Hashing the full GLSL source
  // on every preview frame was unnecessary work once the program was cached.
  let key = layerGpuKeyCache.get(gpu);
  if (!key) {
    key = `${gpu.functionName}::${hashString(gpu.code || "")}`;
    layerGpuKeyCache.set(gpu, key);
  }
  if (nonBlocking && !parallelSceneCompilers.has(gl)) {
    parallelSceneCompilers.set(gl, createParallelShaderCompiler(gl));
  }
  const parallel = nonBlocking ? parallelSceneCompilers.get(gl) : null;
  const compile = (context, vertex, fragment) => parallel
    ? parallel.get(`layer:${key}`, () => [vertex, fragment])
    : createProgram(context, vertex, fragment);
  return getCachedShader(gl, `layer:${key}`, () => {
    const program = compile(gl, `
    attribute vec2 a_position;
    attribute vec2 a_uv;
    varying vec2 v_uv;

    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
      v_uv = a_uv;
    }
  `, `
    precision highp float;
    varying vec2 v_uv;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_beat;
    uniform vec4 u_audioBands;
    uniform vec4 u_audioEvents;
    uniform vec4 u_audioRhythm;
    uniform vec4 u_audioInstruments;
    uniform vec4 u_audioStructure;
    uniform vec4 u_audioTargets;
    uniform vec4 u_params;
    uniform int u_palette;
    uniform int u_manualEnabled;
    uniform int u_manualCount;
    uniform vec3 u_manualColors[3];
    uniform vec2 u_mirror;
    uniform float u_flip;

    ${shaderHelpers()}
    ${gpu.code}

    void main() {
      vec2 uv = layerUv(v_uv, u_mirror, u_flip);
      g_audioTargets = u_audioTargets;
      float value = clamp(${gpu.functionName}(uv, u_time, u_params), 0.0, 1.0);
      gl_FragColor = vec4(resolvePaletteColor(u_palette, u_manualEnabled, u_manualCount, u_manualColors, value), 1.0);
    }
  `);
    if (program === SHADER_PENDING || program === SHADER_RETRY) return program;
    if (!program) return null;

    return {
      program,
      locations: {
        position: gl.getAttribLocation(program, "a_position"),
        uv: gl.getAttribLocation(program, "a_uv")
      },
      uniforms: {
        u_resolution: gl.getUniformLocation(program, "u_resolution"),
        u_time: gl.getUniformLocation(program, "u_time"),
        u_beat: gl.getUniformLocation(program, "u_beat"),
        u_audioBands: gl.getUniformLocation(program, "u_audioBands"),
        u_audioEvents: gl.getUniformLocation(program, "u_audioEvents"),
        u_audioRhythm: gl.getUniformLocation(program, "u_audioRhythm"),
        u_audioInstruments: gl.getUniformLocation(program, "u_audioInstruments"),
        u_audioStructure: gl.getUniformLocation(program, "u_audioStructure"),
        u_audioTargets: gl.getUniformLocation(program, "u_audioTargets"),
        u_params: gl.getUniformLocation(program, "u_params"),
        u_palette: gl.getUniformLocation(program, "u_palette"),
        u_manualEnabled: gl.getUniformLocation(program, "u_manualEnabled"),
        u_manualCount: gl.getUniformLocation(program, "u_manualCount"),
        u_manualColors: gl.getUniformLocation(program, "u_manualColors[0]"),
        u_mirror: gl.getUniformLocation(program, "u_mirror"),
        u_flip: gl.getUniformLocation(program, "u_flip")
      }
    };
  }, { localCache: cache, compileIfMissing: !nonBlocking || Boolean(parallel) });
}

function buildLedUvs(matrixWidth, matrixHeight) {
  const uvs = new Float32Array(matrixWidth * matrixHeight * 6 * 2);
  let offset = 0;

  for (let y = 0; y < matrixHeight; y += 1) {
    for (let x = 0; x < matrixWidth; x += 1) {
      const u = matrixWidth <= 1 ? 0 : x / (matrixWidth - 1);
      const v = matrixHeight <= 1 ? 0 : y / (matrixHeight - 1);
      for (let i = 0; i < 6; i += 1) {
        uvs[offset++] = u;
        uvs[offset++] = v;
      }
    }
  }

  return uvs;
}

const GPU_LIBRARY = buildGpuLibrary();

function buildGpuLibrary() {
  const catalog = gpuCatalog() || {};
  const idByName = new Map();
  const entries = [];
  let nextId = 1;

  for (const gpu of Object.values(catalog)) {
    const name = gpu?.functionName;
    const code = gpu?.code;
    if (!name || !code || idByName.has(name)) continue;
    const id = nextId++;
    idByName.set(name, id);
    entries.push({ id, name, code });
  }

  return {
    idByName,
    entries
  };
}

function sceneAnimId(gpu) {
  return GPU_LIBRARY.idByName.get(gpu?.functionName) || 0;
}

function sceneAnimBank(gpu) {
  const id = sceneAnimId(gpu);
  return id > 0 ? Math.floor((id - 1) / SCENE_SHADER_BANK_SIZE) : -1;
}

export function gpuSceneBankId(gpu) {
  return sceneAnimBank(gpu);
}

function shaderForScene(gl, cache, scene, compileIfMissing = true) {
  const key = sceneShaderKey(scene);
  const parallel = parallelSceneCompilers.get(gl);
  const pollPending = parallel?.has(key) === true;
  return getCachedShader(gl, `scene:${key}`, () => {
    const vertexSource = `
    attribute vec2 a_position;
    attribute vec2 a_uv;
    varying vec2 v_uv;

    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
      v_uv = a_uv;
    }
  `;

    const program = parallel
      ? parallel.get(key, () => [vertexSource, buildSceneFragmentSource(scene)])
      : createProgram(gl, vertexSource, buildSceneFragmentSource(scene));
    if (program === SHADER_PENDING || program === SHADER_RETRY) return program;
    if (!program) return null;

    return {
      program,
      locations: {
        position: gl.getAttribLocation(program, "a_position"),
        uv: gl.getAttribLocation(program, "a_uv")
      },
      uniforms: collectSceneUniforms(gl, program)
    };
  }, { compileIfMissing: compileIfMissing || pollPending, localCache: cache });
}

const cachedSceneBankKey = createSceneBankKeyCache();
function sceneShaderKey(scene) {
  return cachedSceneBankKey(
    sceneAnimBank(scene?.layers?.[0]?.gpu),
    sceneAnimBank(scene?.layers?.[1]?.gpu),
    sceneAnimBank(scene?.layers?.[0]?.transition?.gpu),
    sceneAnimBank(scene?.layers?.[1]?.transition?.gpu)
  );
}

function buildSceneGpuLibrary(scene) {
  const banks = new Set([
    sceneAnimBank(scene?.layers?.[0]?.gpu),
    sceneAnimBank(scene?.layers?.[1]?.gpu),
    sceneAnimBank(scene?.layers?.[0]?.transition?.gpu),
    sceneAnimBank(scene?.layers?.[1]?.transition?.gpu)
  ]);
  banks.delete(-1);

  const entries = GPU_LIBRARY.entries.filter((entry) => banks.has(Math.floor((entry.id - 1) / SCENE_SHADER_BANK_SIZE)));
  const selectorLines = ["float evalGpuAnim(int animId, vec2 uv, float t, vec4 p) {"];
  for (const entry of entries) {
    selectorLines.push(`  if (animId == ${entry.id}) return ${entry.name}(uv, t, p);`);
  }
  selectorLines.push("  return 0.0;");
  selectorLines.push("}");

  return {
    code: entries.map((entry) => entry.code).join("\n"),
    selector: selectorLines.join("\n")
  };
}

function buildGpuSelector(entries) {
  const selectorLines = ["float evalGpuAnim(int animId, vec2 uv, float t, vec4 p) {"];
  for (const entry of entries) {
    selectorLines.push(`  if (animId == ${entry.id}) return ${entry.name}(uv, t, p);`);
  }
  selectorLines.push("  return 0.0;");
  selectorLines.push("}");
  return selectorLines.join("\n");
}

function buildSceneFragmentSource(scene) {
  const library = buildSceneGpuLibrary(scene);
  return `
    precision highp float;
    varying vec2 v_uv;

    uniform vec2 u_matrix;
    uniform float u_time;
    uniform float u_beat;
    uniform vec4 u_audioBands;
    uniform vec4 u_audioEvents;
    uniform vec4 u_audioRhythm;
    uniform vec4 u_audioInstruments;
    uniform vec4 u_audioStructure;
    uniform vec4 u_l1AudioTargets;
    uniform vec4 u_l2AudioTargets;
    uniform float u_cross;
    uniform float u_master;
    uniform float u_gamma;
    uniform float u_contrast;
    uniform float u_brightnessLimit;
    uniform int u_blendMode;
    uniform int u_previousBlendMode;
    uniform float u_blendTransition;

    uniform vec4 u_l1Params;
    uniform vec4 u_l2Params;
    uniform float u_l1Time;
    uniform float u_l2Time;
    uniform float u_l1Master;
    uniform float u_l2Master;
    uniform float u_l1Visibility;
    uniform float u_l2Visibility;
    uniform float u_l1Mix;
    uniform float u_l2Mix;
    uniform int u_l1Palette;
    uniform int u_l2Palette;
    uniform int u_l1ManualEnabled;
    uniform int u_l2ManualEnabled;
    uniform int u_l1ManualCount;
    uniform int u_l2ManualCount;
    uniform vec3 u_l1ManualColors[3];
    uniform vec3 u_l2ManualColors[3];
    uniform vec2 u_l1Mirror;
    uniform vec2 u_l2Mirror;
    uniform float u_l1Flip;
    uniform float u_l2Flip;
    uniform int u_l1AnimId;
    uniform int u_l2AnimId;
    uniform vec4 u_l1PrevParams;
    uniform vec4 u_l2PrevParams;
    uniform float u_l1PrevTime;
    uniform float u_l2PrevTime;
    uniform int u_l1PrevAnimId;
    uniform int u_l2PrevAnimId;
    uniform int u_l1PrevPalette;
    uniform int u_l2PrevPalette;
    uniform int u_l1PrevManualEnabled;
    uniform int u_l2PrevManualEnabled;
    uniform int u_l1PrevManualCount;
    uniform int u_l2PrevManualCount;
    uniform vec3 u_l1PrevManualColors[3];
    uniform vec3 u_l2PrevManualColors[3];
    uniform vec2 u_l1PrevMirror;
    uniform vec2 u_l2PrevMirror;
    uniform float u_l1PrevFlip;
    uniform float u_l2PrevFlip;
    uniform float u_l1Transition;
    uniform float u_l2Transition;

    uniform int u_fx1Mode;
    uniform int u_fx2Mode;
    uniform int u_fxMasterMode;
    uniform float u_fx1Amount;
    uniform float u_fx2Amount;
    uniform float u_fxMasterAmount;
    uniform float u_fx1Rate;
    uniform float u_fx2Rate;
    uniform float u_fxMasterRate;

    ${shaderHelpers()}
    ${library.code}
    ${library.selector}

    void main() {
      vec2 cell = floor(v_uv * max(vec2(1.0), u_matrix - 1.0) + 0.5);
      float l1Mix = u_l1Visibility * u_l1Mix * u_l1Master;
      float l2Mix = u_l2Visibility * u_l2Mix * u_l2Master;

      vec3 l1Raw = vec3(0.0);
      vec3 l2Raw = vec3(0.0);
      // Skip procedural animation and palette work for zero-weight layers.
      // FX stay outside: inversion can produce light even from black input.
      if (l1Mix != 0.0) {
        g_audioTargets = u_l1AudioTargets;
        vec2 uv1 = layerUv(v_uv, u_l1Mirror, u_l1Flip);
        float l1Value = clamp(evalGpuAnim(u_l1AnimId, uv1, u_l1Time, u_l1Params), 0.0, 1.0);
        l1Raw = resolvePaletteColor(u_l1Palette, u_l1ManualEnabled, u_l1ManualCount, u_l1ManualColors, l1Value);
        // Uniform branches are shared by all fragments: steady scenes need
        // neither previous-animation evaluation nor previous-palette lookup.
        if (u_l1Transition < 1.0) {
          g_audioTargets = u_l1AudioTargets;
          vec2 uv1Prev = layerUv(v_uv, u_l1PrevMirror, u_l1PrevFlip);
          float l1PrevValue = clamp(evalGpuAnim(u_l1PrevAnimId, uv1Prev, u_l1PrevTime, u_l1PrevParams), 0.0, 1.0);
          l1Raw = mix(resolvePaletteColor(u_l1PrevPalette, u_l1PrevManualEnabled, u_l1PrevManualCount, u_l1PrevManualColors, l1PrevValue), l1Raw, u_l1Transition);
        }
      }
      if (l2Mix != 0.0) {
        g_audioTargets = u_l2AudioTargets;
        vec2 uv2 = layerUv(v_uv, u_l2Mirror, u_l2Flip);
        float l2Value = clamp(evalGpuAnim(u_l2AnimId, uv2, u_l2Time, u_l2Params), 0.0, 1.0);
        l2Raw = resolvePaletteColor(u_l2Palette, u_l2ManualEnabled, u_l2ManualCount, u_l2ManualColors, l2Value);
        if (u_l2Transition < 1.0) {
          g_audioTargets = u_l2AudioTargets;
          vec2 uv2Prev = layerUv(v_uv, u_l2PrevMirror, u_l2PrevFlip);
          float l2PrevValue = clamp(evalGpuAnim(u_l2PrevAnimId, uv2Prev, u_l2PrevTime, u_l2PrevParams), 0.0, 1.0);
          l2Raw = mix(resolvePaletteColor(u_l2PrevPalette, u_l2PrevManualEnabled, u_l2PrevManualCount, u_l2PrevManualColors, l2PrevValue), l2Raw, u_l2Transition);
        }
      }
      vec3 l1Color = applyFx(l1Raw * l1Mix, u_fx1Mode, u_fx1Amount, u_fx1Rate, cell, 0.0);
      vec3 l2Color = applyFx(l2Raw * l2Mix, u_fx2Mode, u_fx2Amount, u_fx2Rate, cell, 1.0);
      vec3 blended = u_blendMode == 0 ? saturatingAdd(l1Color, l2Color) : blendColors(l1Color, l2Color, u_blendMode);
      if (u_blendTransition < 1.0 && u_previousBlendMode != u_blendMode) {
        vec3 previous = u_previousBlendMode == 0 ? saturatingAdd(l1Color, l2Color) : blendColors(l1Color, l2Color, u_previousBlendMode);
        blended = mix(previous, blended, u_blendTransition);
      }
      vec3 color = applyFx(blended, u_fxMasterMode, u_fxMasterAmount, u_fxMasterRate, cell, 2.0);
      color = clamp((color * u_master * u_brightnessLimit - 0.5) * u_contrast + 0.5, 0.0, 1.0);
      // Match the CPU output correction: gamma 2.2 must open the midtones,
      // not crush them. Keep gamma 1.0 neutral.
      color = pow(color, vec3(1.0 / max(u_gamma, 0.1)));
      gl_FragColor = vec4(color, 1.0);
    }
  `;
}

function shaderHelpers() {
  return `
    const float PI = 3.141592653589793;
    const float TAU = 6.283185307179586;

    // Built-in shaders historically read the live analysis lanes directly.
    // Keep that contract intact: the Performance Audio Router adds optional
    // target modulation, but must not turn audioBass()/audioBeat() into zero
    // merely because a route targets Shader P1..P4 instead of a named band.
    float audioBass() { return u_audioBands.x; }
    float audioMid() { return u_audioBands.y; }
    float audioTreble() { return u_audioBands.z; }
    float audioEnergy() { return u_audioBands.w; }
    float audioBeat() { return u_audioEvents.x; }
    float audioOnset() { return u_audioEvents.y; }
    float audioBpm() { return u_audioEvents.z * 240.0; }
    float audioConfidence() { return u_audioEvents.w; }
    float audioBeatPhase() { return u_audioRhythm.x; }
    float audioBarPhase() { return u_audioRhythm.y; }
    float audioImpact() { return u_audioRhythm.z; }
    float audioAir() { return u_audioRhythm.w; }
    float audioKick() { return u_audioInstruments.x; }
    float audioSnare() { return u_audioInstruments.y; }
    float audioHihat() { return u_audioInstruments.z; }
    float audioDrop() { return u_audioInstruments.w; }
    float audioGroove() { return u_audioStructure.x; }
    float audioDownbeat() { return u_audioStructure.y; }
    float audioBrightness() { return u_audioStructure.z; }
    float audioFlux() { return u_audioStructure.w; }

    // Explicit raw routed-source helpers are available for advanced custom
    // shaders. Built-in helpers above remain target-controlled by design.
    float audioSourceBass() { return u_audioBands.x; }
    float audioSourceMid() { return u_audioBands.y; }
    float audioSourceTreble() { return u_audioBands.z; }
    float audioSourceEnergy() { return u_audioBands.w; }
    float audioSourceKick() { return u_audioInstruments.x; }
    float audioSourceImpact() { return u_audioRhythm.z; }
    vec4 g_audioTargets;
    float audioTargetScale() { return g_audioTargets.x; }
    float audioTargetSpeed() { return g_audioTargets.y; }
    float audioTargetShape() { return g_audioTargets.z; }
    float audioTargetIntensity() { return g_audioTargets.w; }

    vec2 layerUv(vec2 uv, vec2 mirror, float flip) {
      vec2 nextUv = uv;
      if (mirror.x > 0.5) nextUv.x = nextUv.x < 0.5 ? nextUv.x * 2.0 : (1.0 - nextUv.x) * 2.0;
      if (mirror.y > 0.5) nextUv.y = nextUv.y < 0.5 ? nextUv.y * 2.0 : (1.0 - nextUv.y) * 2.0;
      if (flip > 0.5) nextUv = vec2(1.0 - nextUv.x, 1.0 - nextUv.y);
      return nextUv;
    }

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise2(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
        mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 5; i++) {
        v += noise2(p) * a;
        p = mat2(1.6, 1.2, -1.2, 1.6) * p;
        a *= 0.5;
      }
      return v;
    }

    vec3 sinePalette(float v, float freq, vec3 phase) {
      return sin(vec3(v * TAU * freq) + phase) * 0.498 + 0.502;
    }

    vec3 stopMix(float v, vec4 a, vec4 b) {
      float t = clamp((v - a.x) / max(0.0001, b.x - a.x), 0.0, 1.0);
      vec3 color = mix(a.yzw, b.yzw, t);
      float high = max(max(color.r, color.g), color.b);
      return color / (high <= 1.0 ? 1.0 : 255.0);
    }

    vec3 stops3(float v, vec4 a, vec4 b, vec4 c) {
      if (v <= b.x) return stopMix(v, a, b);
      return stopMix(v, b, c);
    }

    vec3 stops4(float v, vec4 a, vec4 b, vec4 c, vec4 d) {
      if (v <= b.x) return stopMix(v, a, b);
      if (v <= c.x) return stopMix(v, b, c);
      return stopMix(v, c, d);
    }

    vec3 stops5(float v, vec4 a, vec4 b, vec4 c, vec4 d, vec4 e) {
      if (v <= b.x) return stopMix(v, a, b);
      if (v <= c.x) return stopMix(v, b, c);
      if (v <= d.x) return stopMix(v, c, d);
      return stopMix(v, d, e);
    }

    vec3 stops6(float v, vec4 a, vec4 b, vec4 c, vec4 d, vec4 e, vec4 f) {
      if (v <= b.x) return stopMix(v, a, b);
      if (v <= c.x) return stopMix(v, b, c);
      if (v <= d.x) return stopMix(v, c, d);
      if (v <= e.x) return stopMix(v, d, e);
      return stopMix(v, e, f);
    }

    vec3 paletteColor(int id, float v) {
      v = clamp(v, 0.0, 1.0);
      if (id == 1) return stops5(v, vec4(0, 0.015686, 0.047059, 0.141176), vec4(0.25, 0.000000, 0.705882, 0.745098), vec4(0.55, 0.156863, 1.000000, 0.823529), vec4(0.8, 1.000000, 0.274510, 0.705882), vec4(1, 1.000000, 0.960784, 0.705882));
      if (id == 2) return stops5(v, vec4(0, 0.039216, 0.000000, 0.086275), vec4(0.3, 0.431373, 0.000000, 0.588235), vec4(0.55, 1.000000, 0.058824, 0.431373), vec4(0.78, 0.078431, 1.000000, 0.745098), vec4(1, 0.901961, 1.000000, 0.960784));
      if (id == 3) return stops5(v, vec4(0, 0.011765, 0.031373, 0.094118), vec4(0.3, 0.133333, 0.337255, 0.647059), vec4(0.56, 0.627451, 0.313725, 1.000000), vec4(0.78, 1.000000, 0.294118, 0.529412), vec4(1, 1.000000, 0.921569, 0.823529));
      if (id == 4) return stops5(v, vec4(0, 0.007843, 0.078431, 0.047059), vec4(0.28, 0.352941, 0.000000, 1.000000), vec4(0.52, 0.000000, 1.000000, 0.352941), vec4(0.75, 0.941176, 1.000000, 0.000000), vec4(1, 1.000000, 1.000000, 0.745098));
      if (id == 5) return stops5(v, vec4(0, 0.062745, 0.031373, 0.125490), vec4(0.28, 0.725490, 0.137255, 0.156863), vec4(0.56, 1.000000, 0.392157, 0.098039), vec4(0.78, 0.980392, 0.823529, 0.313725), vec4(1, 0.313725, 0.862745, 1.000000));
      if (id == 6) return stops5(v, vec4(0, 0.000000, 0.007843, 0.070588), vec4(0.3, 0.039216, 0.070588, 0.411765), vec4(0.55, 0.156863, 0.098039, 0.823529), vec4(0.76, 0.490196, 0.137255, 1.000000), vec4(1, 0.921569, 0.588235, 1.000000));
      if (id == 7) return stops5(v, vec4(0, 0.035294, 0.070588, 0.156863), vec4(0.3, 0.470588, 0.078431, 0.431373), vec4(0.58, 1.000000, 0.156863, 0.470588), vec4(0.78, 1.000000, 0.568627, 0.823529), vec4(1, 1.000000, 0.960784, 0.941176));
      if (id == 8) return stops5(v, vec4(0, 0.000000, 0.047059, 0.101961), vec4(0.3, 0.000000, 0.431373, 0.352941), vec4(0.55, 0.000000, 1.000000, 0.470588), vec4(0.78, 0.666667, 1.000000, 0.156863), vec4(1, 1.000000, 0.980392, 0.470588));
      if (id == 9) return stops5(v, vec4(0, 0.031373, 0.094118, 0.215686), vec4(0.27, 0.156863, 0.568627, 0.901961), vec4(0.52, 1.000000, 0.215686, 0.352941), vec4(0.75, 1.000000, 0.666667, 0.235294), vec4(1, 1.000000, 1.000000, 0.862745));
      if (id == 10) return stops5(v, vec4(0, 0.000000, 0.000000, 0.070588), vec4(0.28, 0.078431, 0.000000, 0.470588), vec4(0.52, 0.392157, 0.000000, 1.000000), vec4(0.74, 0.000000, 0.705882, 1.000000), vec4(1, 1.000000, 0.156863, 0.862745));
      if (id == 11) return stops5(v, vec4(0, 0.000000, 0.015686, 0.070588), vec4(0.25, 0.000000, 0.137255, 0.372549), vec4(0.5, 0.000000, 0.705882, 0.862745), vec4(0.76, 0.313725, 1.000000, 1.000000), vec4(1, 0.862745, 1.000000, 1.000000));
      if (id == 12) return stops5(v, vec4(0, 0.031373, 0.015686, 0.086275), vec4(0.25, 0.470588, 0.039216, 0.117647), vec4(0.5, 1.000000, 0.176471, 0.109804), vec4(0.75, 0.921569, 0.156863, 0.705882), vec4(1, 1.000000, 0.823529, 1.000000));
      if (id == 13) return stops5(v, vec4(0, 0.019608, 0.007843, 0.078431), vec4(0.28, 0.137255, 0.039216, 0.352941), vec4(0.52, 0.274510, 0.098039, 0.862745), vec4(0.78, 0.823529, 0.431373, 1.000000), vec4(1, 1.000000, 0.960784, 0.705882));
      if (id == 14) return stops5(v, vec4(0, 0.000000, 0.137255, 0.109804), vec4(0.25, 0.000000, 0.627451, 0.470588), vec4(0.5, 0.000000, 1.000000, 0.705882), vec4(0.73, 1.000000, 0.921569, 0.000000), vec4(1, 1.000000, 0.215686, 0.392157));
      if (id == 15) return stops5(v, vec4(0, 0.007843, 0.070588, 0.117647), vec4(0.3, 0.137255, 0.039216, 0.470588), vec4(0.55, 0.686275, 0.098039, 0.862745), vec4(0.78, 1.000000, 0.411765, 0.725490), vec4(1, 1.000000, 0.882353, 0.960784));
      if (id == 16) return stops5(v, vec4(0, 0.000000, 0.047059, 0.094118), vec4(0.3, 0.000000, 0.392157, 0.588235), vec4(0.55, 0.000000, 0.921569, 1.000000), vec4(0.8, 0.392157, 1.000000, 1.000000), vec4(1, 0.921569, 1.000000, 1.000000));
      if (id == 17) return stops5(v, vec4(0, 0.019608, 0.000000, 0.070588), vec4(0.25, 0.411765, 0.000000, 0.047059), vec4(0.5, 0.960784, 0.098039, 0.039216), vec4(0.74, 1.000000, 0.568627, 0.070588), vec4(1, 1.000000, 1.000000, 0.549020));
      if (id == 18) return stops5(v, vec4(0, 0.019608, 0.070588, 0.137255), vec4(0.28, 0.137255, 0.000000, 0.470588), vec4(0.52, 0.607843, 0.000000, 0.823529), vec4(0.76, 0.117647, 1.000000, 0.745098), vec4(1, 0.803922, 1.000000, 0.921569));
      if (id == 19) return stops5(v, vec4(0, 0.011765, 0.098039, 0.109804), vec4(0.28, 0.058824, 0.274510, 0.686275), vec4(0.53, 0.137255, 0.568627, 1.000000), vec4(0.77, 0.862745, 0.137255, 0.588235), vec4(1, 1.000000, 0.784314, 0.862745));
      if (id == 20) return stops5(v, vec4(0, 0.019608, 0.058824, 0.086275), vec4(0.26, 0.156863, 0.392157, 0.823529), vec4(0.5, 0.000000, 0.960784, 0.607843), vec4(0.73, 0.764706, 1.000000, 0.000000), vec4(1, 1.000000, 1.000000, 0.725490));
      if (id == 21) return stops5(v, vec4(0, 0.007843, 0.031373, 0.070588), vec4(0.3, 0.031373, 0.117647, 0.392157), vec4(0.55, 0.098039, 0.352941, 0.803922), vec4(0.78, 0.470588, 0.647059, 1.000000), vec4(1, 0.882353, 0.941176, 1.000000));
      if (id == 22) return stops5(v, vec4(0, 0.000000, 0.070588, 0.101961), vec4(0.28, 0.000000, 0.411765, 0.490196), vec4(0.52, 0.000000, 0.862745, 0.705882), vec4(0.76, 1.000000, 0.352941, 0.372549), vec4(1, 1.000000, 0.921569, 0.647059));
      if (id == 23) return stops5(v, vec4(0, 0.031373, 0.015686, 0.078431), vec4(0.27, 0.000000, 0.313725, 0.196078), vec4(0.53, 0.000000, 0.862745, 0.431373), vec4(0.77, 0.686275, 1.000000, 0.156863), vec4(1, 1.000000, 0.862745, 0.352941));
      if (id == 24) return stops5(v, vec4(0, 0.031373, 0.000000, 0.000000), vec4(0.28, 0.274510, 0.000000, 0.000000), vec4(0.52, 0.823529, 0.000000, 0.000000), vec4(0.76, 1.000000, 0.176471, 0.000000), vec4(1, 1.000000, 0.803922, 0.313725));
      if (id == 25) return stops5(v, vec4(0, 0.000000, 0.070588, 0.117647), vec4(0.26, 0.156863, 0.000000, 0.490196), vec4(0.5, 0.509804, 0.000000, 0.960784), vec4(0.74, 0.156863, 0.352941, 1.000000), vec4(1, 0.823529, 0.745098, 1.000000));
      if (id == 26) return stops5(v, vec4(0, 0.058824, 0.117647, 0.156863), vec4(0.25, 0.078431, 0.705882, 0.666667), vec4(0.5, 1.000000, 0.274510, 0.725490), vec4(0.75, 1.000000, 0.392157, 0.862745), vec4(1, 1.000000, 0.921569, 1.000000));
      if (id == 27) return stops5(v, vec4(0, 0.000000, 0.019608, 0.078431), vec4(0.28, 0.039216, 0.196078, 0.392157), vec4(0.55, 0.313725, 0.607843, 0.862745), vec4(0.78, 0.745098, 0.921569, 1.000000), vec4(1, 1.000000, 1.000000, 1.000000));
      if (id == 28) return stops5(v, vec4(0, 0.007843, 0.015686, 0.058824), vec4(0.25, 0.000000, 0.215686, 0.176471), vec4(0.5, 0.000000, 0.666667, 0.215686), vec4(0.76, 0.392157, 1.000000, 0.098039), vec4(1, 0.882353, 1.000000, 0.392157));
      if (id == 29) return stops5(v, vec4(0, 0.000000, 0.007843, 0.031373), vec4(0.3, 0.000000, 0.070588, 0.215686), vec4(0.55, 0.000000, 0.313725, 0.588235), vec4(0.78, 0.000000, 0.764706, 0.901961), vec4(1, 0.588235, 1.000000, 1.000000));
      if (id == 30) return stops5(v, vec4(0, 0.000000, 0.019608, 0.078431), vec4(0.25, 0.098039, 0.000000, 0.431373), vec4(0.5, 0.411765, 0.000000, 1.000000), vec4(0.76, 0.862745, 0.000000, 0.960784), vec4(1, 1.000000, 0.607843, 1.000000));
      if (id == 31) return stops5(v, vec4(0, 0.000000, 0.000000, 0.031373), vec4(0.25, 0.109804, 0.137255, 0.188235), vec4(0.5, 0.352941, 0.392157, 0.470588), vec4(0.76, 0.745098, 0.784314, 0.823529), vec4(1, 1.000000, 1.000000, 1.000000));
      if (id == 32) return stops5(v, vec4(0, 1.000000, 0.000000, 0.000000), vec4(0.25, 1.000000, 0.313725, 0.000000), vec4(0.5, 0.000000, 1.000000, 0.000000), vec4(0.75, 0.000000, 0.313725, 1.000000), vec4(1, 1.000000, 0.000000, 0.705882));
      if (id == 33) return stops5(v, vec4(0, 0.015686, 0.047059, 0.098039), vec4(0.28, 0.137255, 0.137255, 0.431373), vec4(0.52, 0.745098, 0.274510, 0.098039), vec4(0.76, 1.000000, 0.627451, 0.215686), vec4(1, 0.705882, 0.941176, 1.000000));
      if (id == 34) return stops5(v, vec4(0, 0.031373, 0.031373, 0.094118), vec4(0.3, 0.235294, 0.098039, 0.411765), vec4(0.55, 0.588235, 0.392157, 0.823529), vec4(0.78, 0.882353, 0.725490, 1.000000), vec4(1, 1.000000, 0.960784, 1.000000));
      if (id == 35) return stops5(v, vec4(0, 0.047059, 0.007843, 0.070588), vec4(0.25, 0.470588, 0.000000, 0.294118), vec4(0.5, 1.000000, 0.078431, 0.117647), vec4(0.75, 0.549020, 1.000000, 0.000000), vec4(1, 0.921569, 1.000000, 0.470588));
      if (id == 36) return stops5(v, vec4(0, 0.019608, 0.000000, 0.039216), vec4(0.3, 0.274510, 0.000000, 0.058824), vec4(0.55, 0.862745, 0.000000, 0.070588), vec4(0.8, 1.000000, 0.215686, 0.137255), vec4(1, 1.000000, 0.862745, 0.705882));
      if (id == 37) return stops5(v, vec4(0, 0.000000, 0.031373, 0.062745), vec4(0.3, 0.000000, 0.196078, 0.294118), vec4(0.55, 0.000000, 0.607843, 0.568627), vec4(0.78, 0.137255, 0.901961, 0.803922), vec4(1, 0.823529, 1.000000, 0.960784));
      if (id == 38) return stops5(v, vec4(0, 0.039216, 0.023529, 0.094118), vec4(0.28, 0.274510, 0.047059, 0.313725), vec4(0.52, 0.823529, 0.176471, 0.392157), vec4(0.76, 1.000000, 0.588235, 0.490196), vec4(1, 1.000000, 0.941176, 0.823529));
      if (id == 39) return stops5(v, vec4(0, 0.058824, 0.000000, 0.039216), vec4(0.24, 0.607843, 0.019608, 0.000000), vec4(0.5, 1.000000, 0.176471, 0.000000), vec4(0.75, 1.000000, 0.686275, 0.078431), vec4(1, 1.000000, 1.000000, 0.627451));
      if (id == 40) return stops5(v, vec4(0, 0.007843, 0.047059, 0.109804), vec4(0.28, 0.000000, 0.470588, 0.705882), vec4(0.52, 0.117647, 1.000000, 1.000000), vec4(0.76, 0.705882, 1.000000, 1.000000), vec4(1, 1.000000, 1.000000, 1.000000));
      if (id == 41) return stops5(v, vec4(0, 0.007843, 0.019608, 0.047059), vec4(0.28, 0.000000, 0.313725, 0.078431), vec4(0.52, 0.313725, 0.627451, 0.000000), vec4(0.76, 1.000000, 0.294118, 0.000000), vec4(1, 1.000000, 0.901961, 0.392157));
      if (id == 42) return stops5(v, vec4(0, 0.047059, 0.000000, 0.094118), vec4(0.27, 0.352941, 0.000000, 0.470588), vec4(0.52, 1.000000, 0.000000, 0.686275), vec4(0.76, 1.000000, 0.274510, 0.862745), vec4(1, 1.000000, 0.901961, 1.000000));
      if (id == 43) return stops6(v, vec4(0, 1.000000, 0.000000, 0.000000), vec4(0.2, 1.000000, 0.549020, 0.000000), vec4(0.4, 1.000000, 1.000000, 0.000000), vec4(0.6, 0.000000, 1.000000, 0.313725), vec4(0.8, 0.000000, 0.509804, 1.000000), vec4(1, 0.745098, 0.000000, 1.000000));
      if (id == 44) return stops5(v, vec4(0, 0.000000, 0.019608, 0.086275), vec4(0.28, 0.019608, 0.215686, 0.568627), vec4(0.55, 0.274510, 0.647059, 1.000000), vec4(0.78, 0.725490, 0.921569, 1.000000), vec4(1, 1.000000, 1.000000, 1.000000));
      return sinePalette(v, 1.0, vec3(0.0, 2.0, 4.0));
    }

    vec3 saturatingAdd(vec3 a, vec3 b) {
      return min(a + b, vec3(1.0));
    }

    vec3 manualPaletteColor(int count, vec3 colors[3], float v) {
      if (count <= 1) return colors[0];
      if (count == 2) return mix(colors[0], colors[1], clamp(v, 0.0, 1.0));
      float position = clamp(v, 0.0, 1.0) * 2.0;
      if (position < 1.0) return mix(colors[0], colors[1], position);
      return mix(colors[1], colors[2], position - 1.0);
    }

    vec3 resolvePaletteColor(int palette, int manualEnabled, int manualCount, vec3 manualColors[3], float v) {
      if (manualEnabled == 1) return manualPaletteColor(manualCount, manualColors, v);
      // Match palette_engine.js: only built-in palettes receive the authored
      // lower-mid lift. Manual palettes remain exactly user-defined.
      vec3 color = paletteColor(palette, v);
      // GENERATED_PALETTE_DEFAULT_LIFT_START
      float lift = 1.04;
      // GENERATED_PALETTE_DEFAULT_LIFT_END
      // GENERATED_PALETTE_LIFT_START
      if (palette == 6) lift = 1.08;
      else if (palette == 30) lift = 1.04;
      else if (palette == 10) lift = 1.08;
      else if (palette == 24) lift = 1.04;
      else if (palette == 36) lift = 1.04;
      else if (palette == 25) lift = 0.98;
      // GENERATED_PALETTE_LIFT_END
      return 1.0 - pow(1.0 - clamp(color, 0.0, 1.0), vec3(lift));
    }

    vec3 blendColors(vec3 a, vec3 b, int mode) {
      if (mode == 1) return 1.0 - (1.0 - a) * (1.0 - b);
      if (mode == 2) return a * b;
      if (mode == 3) return (a + b) * 0.5;
      if (mode == 4) return max(a, b);
      if (mode == 5) return abs(a - b);
      if (mode == 6) return mix(2.0 * a * b, 1.0 - 2.0 * (1.0 - a) * (1.0 - b), step(0.5, a));
      if (mode == 7) return min(a, b);
      if (mode == 8) return max(vec3(0.0), a - b);
      if (mode == 9) {
        float luma = dot(b, vec3(0.2126, 0.7152, 0.0722));
        return mix(a, b, luma);
      }
      if (mode == 10) return floor(u_beat * 4.0) - floor(floor(u_beat * 4.0) / 2.0) * 2.0 < 1.0 ? a : b;
      if (mode == 11) return floor(u_beat) - floor(floor(u_beat) / 2.0) * 2.0 < 1.0 ? a : b;
      if (mode == 12) return min(vec3(1.0), a + b * 0.7);
      if (mode == 13) {
        return mix(a - (1.0 - 2.0 * b) * a * (1.0 - a), a + (2.0 * b - 1.0) * (sqrt(max(a, 0.0)) - a), step(0.5, b));
      }
      if (mode == 14) return min(vec3(1.0), a / max(vec3(0.001), 1.0 - b));
      if (mode == 15) return mix(
        2.0 * a * b,
        1.0 - 2.0 * (1.0 - a) * (1.0 - b),
        step(vec3(0.5), b)
      );
      if (mode == 16) return a + b - 2.0 * a * b;
      if (mode == 17) return clamp(1.0 - (1.0 - a) / max(vec3(0.001), b), 0.0, 1.0);
      if (mode == 18) return clamp(a + 2.0 * b - 1.0, 0.0, 1.0);
      if (mode == 19) return vec3(
        a.r * 0.55 + b.g * 0.45,
        a.g * 0.55 + b.b * 0.45,
        a.b * 0.55 + b.r * 0.45
      );
      return min(a + b, vec3(1.0));
    }

    vec3 applyFx(vec3 color, int mode, float rawAmount, float rate, vec2 cell, float phaseOffset) {
      if (mode == 0 || rawAmount <= 0.0) return color;
      float speed = 0.5 + rate * 3.0;
      float amount = clamp(rawAmount * 1.35, 0.0, 1.0);
      float factor = 1.0;
      if (mode == 1) factor = 1.0 - amount * 0.55 + max(0.0, sin(u_beat * speed + phaseOffset)) * amount * 0.75;
      else if (mode == 2) factor = sin(u_beat * speed * 4.0) > 0.2 ? 1.0 : 1.0 - amount;
      else if (mode == 3) factor = 1.0 - amount * 0.35 + max(0.0, sin((cell.x * 12.9898 + cell.y * 78.233 + u_beat * speed * 8.0) * 0.35)) * amount * 0.55;
      else if (mode == 4) factor = sin(cell.x * 39.17 + cell.y * 17.41 + floor(u_beat * speed * 12.0) * 3.91) > 0.72 ? 1.0 + amount * 1.8 : 1.0 - amount * 0.18;
      else if (mode == 5) factor = floor(u_beat * speed * 2.0 + phaseOffset) - floor(floor(u_beat * speed * 2.0 + phaseOffset) / 2.0) * 2.0 < 1.0 ? 1.0 : 1.0 - amount;
      else if (mode == 6) factor = 1.0 - amount * 0.35 + (sin(cell.x * 0.55 + cell.y * 0.3 - u_beat * speed * 2.0) * 0.5 + 0.5) * amount * 0.85;
      else if (mode == 7) return floor(color * (16.0 - amount * 13.0)) / max(2.0, 16.0 - amount * 13.0);
      else if (mode == 8) return mix(color, 1.0 - color, amount);
      else if (mode == 9) factor = floor(u_beat * speed * 6.0 + phaseOffset) - floor(floor(u_beat * speed * 6.0 + phaseOffset) / 3.0) * 3.0 < 1.0 ? 1.0 : 1.0 - amount;
      else if (mode == 10) factor = floor(u_beat * speed + phaseOffset) - floor(floor(u_beat * speed + phaseOffset) / 2.0) * 2.0 < 1.0 ? 1.0 : 1.0 - amount;
      else if (mode == 11) return mix(color, color.brg, amount * 0.8);
      return color * factor;
    }
  `;
}

function collectSceneUniforms(gl, program) {
  const names = [
    "u_matrix", "u_time", "u_beat", "u_audioBands", "u_audioEvents", "u_audioRhythm", "u_audioInstruments", "u_audioStructure", "u_l1AudioTargets", "u_l2AudioTargets", "u_cross", "u_master", "u_gamma", "u_contrast", "u_brightnessLimit", "u_blendMode",
    "u_previousBlendMode", "u_blendTransition",
    "u_l1Params", "u_l2Params", "u_l1Time", "u_l2Time", "u_l1Master", "u_l2Master", "u_l1Visibility", "u_l2Visibility",
    "u_l1Mix", "u_l2Mix", "u_l1Palette", "u_l2Palette", "u_l1Mirror", "u_l2Mirror", "u_l1Flip", "u_l2Flip", "u_fx1Mode", "u_fx2Mode", "u_fxMasterMode",
    "u_l1AnimId", "u_l2AnimId", "u_l1PrevAnimId", "u_l2PrevAnimId",
    "u_l1ManualEnabled", "u_l2ManualEnabled", "u_l1ManualCount", "u_l2ManualCount", "u_l1ManualColors", "u_l2ManualColors",
    "u_l1PrevParams", "u_l2PrevParams", "u_l1PrevTime", "u_l2PrevTime", "u_l1PrevPalette", "u_l2PrevPalette",
    "u_l1PrevManualEnabled", "u_l2PrevManualEnabled", "u_l1PrevManualCount", "u_l2PrevManualCount", "u_l1PrevManualColors", "u_l2PrevManualColors",
    "u_l1PrevMirror", "u_l2PrevMirror", "u_l1PrevFlip", "u_l2PrevFlip", "u_l1Transition", "u_l2Transition",
    "u_fx1Amount", "u_fx2Amount", "u_fxMasterAmount", "u_fx1Rate", "u_fx2Rate", "u_fxMasterRate"
  ];
  return Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]));
}

function setUniforms(gl, uniforms, scene) {
  let staticCache = staticUniformCache.get(uniforms);
  if (!staticCache) {
    staticCache = Object.create(null);
    staticUniformCache.set(uniforms, staticCache);
  }
  const setCached1i = (key, location, value) => {
    if (staticCache[key] === value) return;
    gl.uniform1i(location, value);
    staticCache[key] = value;
  };
  const setCached1f = (key, location, value) => {
    if (staticCache[key] === value) return;
    gl.uniform1f(location, value);
    staticCache[key] = value;
  };
  const setCached2f = (key, location, x, y) => {
    const cached = staticCache[key];
    if (cached?.[0] === x && cached?.[1] === y) return;
    gl.uniform2f(location, x, y);
    staticCache[key] = [x, y];
  };
  const setCached3fv = (key, location, value) => {
    const cached = staticCache[key];
    let unchanged = Array.isArray(cached) && cached.length === 9;
    if (unchanged) for (let index = 0; index < 9; index += 1) {
      if (cached[index] !== Number(value?.[index] || 0)) { unchanged = false; break; }
    }
    if (unchanged) return;
    gl.uniform3fv(location, value);
    staticCache[key] = Array.from(value || EMPTY_MANUAL_COLORS).slice(0, 9);
  };
  const l1 = scene.layers[0];
  const l2 = scene.layers[1];
  const l1Previous = l1.transition || l1;
  const l2Previous = l2.transition || l2;
  const blendTransition = scene.blendTransition || null;
  gl.uniform2f(uniforms.u_matrix, scene.width, scene.height);
  gl.uniform1f(uniforms.u_time, scene.time);
  gl.uniform1f(uniforms.u_beat, scene.beat);
  // Audio reaches shaders only through routed animation parameters. Direct
  // audio uniforms stay zero so analysis cannot bypass Performance Router.
  const audio = scene.shaderAudio || {};
  gl.uniform4f(
    uniforms.u_audioBands,
    Number(audio.bass) || 0,
    Number(audio.mid) || 0,
    Number(audio.treble) || 0,
    Number(audio.energy) || 0
  );
  gl.uniform4f(
    uniforms.u_audioEvents,
    Number(audio.beatPulse) || 0,
    Number(audio.onset) || 0,
    Math.max(0, Math.min(1, (Number(audio.bpm) || 0) / 240)),
    Number(audio.confidence) || 0
  );
  gl.uniform4f(
    uniforms.u_audioRhythm,
    Number(audio.beatPhase) || 0,
    Number(audio.barPhase) || 0,
    Number(audio.impact) || 0,
    Number(audio.air) || 0
  );
  gl.uniform4f(
    uniforms.u_audioInstruments,
    Number(audio.kick) || 0,
    Number(audio.snare) || 0,
    Number(audio.hihat) || 0,
    Number(audio.drop) || 0
  );
  gl.uniform4f(
    uniforms.u_audioStructure,
    Number(audio.groove) || 0,
    Number(audio.downbeat) || 0,
    Number(audio.brightness) || 0,
    Number(audio.spectralFlux) || 0
  );
  const l1TargetBus = l1.shaderTargets || scene.shaderTargets || {};
  const l2TargetBus = l2.shaderTargets || scene.shaderTargets || {};
  gl.uniform4f(
    uniforms.u_l1AudioTargets,
    Number(l1TargetBus.shaderParam0) || 0,
    Number(l1TargetBus.shaderParam1) || 0,
    Number(l1TargetBus.shaderParam2) || 0,
    Number(l1TargetBus.shaderParam3) || 0
  );
  gl.uniform4f(
    uniforms.u_l2AudioTargets,
    Number(l2TargetBus.shaderParam0) || 0,
    Number(l2TargetBus.shaderParam1) || 0,
    Number(l2TargetBus.shaderParam2) || 0,
    Number(l2TargetBus.shaderParam3) || 0
  );
  gl.uniform1f(uniforms.u_cross, scene.cross);
  gl.uniform1f(uniforms.u_master, scene.master);
  gl.uniform1f(uniforms.u_gamma, scene.gamma);
  gl.uniform1f(uniforms.u_contrast, Number(scene.contrast ?? 1) || 1);
  gl.uniform1f(uniforms.u_brightnessLimit, scene.brightnessLimit);
  gl.uniform1i(uniforms.u_blendMode, blendModeId(scene.blendMode));
  gl.uniform1i(uniforms.u_previousBlendMode, blendModeId(blendTransition?.mode || scene.blendMode));
  gl.uniform1f(uniforms.u_blendTransition, blendTransition?.progress ?? 1);
  gl.uniform4fv(uniforms.u_l1Params, l1.params);
  gl.uniform4fv(uniforms.u_l2Params, l2.params);
  gl.uniform1f(uniforms.u_l1Time, l1.time);
  gl.uniform1f(uniforms.u_l2Time, l2.time);
  gl.uniform1f(uniforms.u_l1Master, l1.master);
  gl.uniform1f(uniforms.u_l2Master, l2.master);
  gl.uniform1f(uniforms.u_l1Visibility, l1.visibility);
  gl.uniform1f(uniforms.u_l2Visibility, l2.visibility);
  gl.uniform1f(uniforms.u_l1Mix, l1.mix);
  gl.uniform1f(uniforms.u_l2Mix, l2.mix);
  setCached1i('l1Palette', uniforms.u_l1Palette, paletteId(l1.paletteFile));
  setCached1i('l2Palette', uniforms.u_l2Palette, paletteId(l2.paletteFile));
  setCached1i('l1ManualEnabled', uniforms.u_l1ManualEnabled, l1.manualPalette?.enabled ? 1 : 0);
  setCached1i('l2ManualEnabled', uniforms.u_l2ManualEnabled, l2.manualPalette?.enabled ? 1 : 0);
  setCached1i('l1ManualCount', uniforms.u_l1ManualCount, l1.manualPalette?.count ?? 0);
  setCached1i('l2ManualCount', uniforms.u_l2ManualCount, l2.manualPalette?.count ?? 0);
  setCached3fv('l1ManualColors', uniforms.u_l1ManualColors, l1.manualPalette?.colors ?? EMPTY_MANUAL_COLORS);
  setCached3fv('l2ManualColors', uniforms.u_l2ManualColors, l2.manualPalette?.colors ?? EMPTY_MANUAL_COLORS);
  setCached2f('l1Mirror', uniforms.u_l1Mirror, l1.mirrorX ? 1 : 0, l1.mirrorY ? 1 : 0);
  setCached2f('l2Mirror', uniforms.u_l2Mirror, l2.mirrorX ? 1 : 0, l2.mirrorY ? 1 : 0);
  setCached1f('l1Flip', uniforms.u_l1Flip, l1.flip ? 1 : 0);
  setCached1f('l2Flip', uniforms.u_l2Flip, l2.flip ? 1 : 0);
  setCached1i('l1AnimId', uniforms.u_l1AnimId, sceneAnimId(l1.gpu));
  setCached1i('l2AnimId', uniforms.u_l2AnimId, sceneAnimId(l2.gpu));
  gl.uniform4fv(uniforms.u_l1PrevParams, l1Previous.params);
  gl.uniform4fv(uniforms.u_l2PrevParams, l2Previous.params);
  gl.uniform1f(uniforms.u_l1PrevTime, l1Previous.time);
  gl.uniform1f(uniforms.u_l2PrevTime, l2Previous.time);
  setCached1i('l1PrevAnimId', uniforms.u_l1PrevAnimId, sceneAnimId(l1Previous.gpu));
  setCached1i('l2PrevAnimId', uniforms.u_l2PrevAnimId, sceneAnimId(l2Previous.gpu));
  setCached1i('l1PrevPalette', uniforms.u_l1PrevPalette, paletteId(l1Previous.paletteFile));
  setCached1i('l2PrevPalette', uniforms.u_l2PrevPalette, paletteId(l2Previous.paletteFile));
  setCached1i('l1PrevManualEnabled', uniforms.u_l1PrevManualEnabled, l1Previous.manualPalette?.enabled ? 1 : 0);
  setCached1i('l2PrevManualEnabled', uniforms.u_l2PrevManualEnabled, l2Previous.manualPalette?.enabled ? 1 : 0);
  setCached1i('l1PrevManualCount', uniforms.u_l1PrevManualCount, l1Previous.manualPalette?.count ?? 0);
  setCached1i('l2PrevManualCount', uniforms.u_l2PrevManualCount, l2Previous.manualPalette?.count ?? 0);
  setCached3fv('l1PrevManualColors', uniforms.u_l1PrevManualColors, l1Previous.manualPalette?.colors ?? EMPTY_MANUAL_COLORS);
  setCached3fv('l2PrevManualColors', uniforms.u_l2PrevManualColors, l2Previous.manualPalette?.colors ?? EMPTY_MANUAL_COLORS);
  setCached2f('l1PrevMirror', uniforms.u_l1PrevMirror, l1Previous.mirrorX ? 1 : 0, l1Previous.mirrorY ? 1 : 0);
  setCached2f('l2PrevMirror', uniforms.u_l2PrevMirror, l2Previous.mirrorX ? 1 : 0, l2Previous.mirrorY ? 1 : 0);
  setCached1f('l1PrevFlip', uniforms.u_l1PrevFlip, l1Previous.flip ? 1 : 0);
  setCached1f('l2PrevFlip', uniforms.u_l2PrevFlip, l2Previous.flip ? 1 : 0);
  gl.uniform1f(uniforms.u_l1Transition, l1.transition?.progress ?? 1);
  gl.uniform1f(uniforms.u_l2Transition, l2.transition?.progress ?? 1);
  setFxUniforms(gl, uniforms.u_fx1Mode, uniforms.u_fx1Amount, uniforms.u_fx1Rate, scene.fx1, staticCache, 'fx1Mode');
  setFxUniforms(gl, uniforms.u_fx2Mode, uniforms.u_fx2Amount, uniforms.u_fx2Rate, scene.fx2, staticCache, 'fx2Mode');
  setFxUniforms(gl, uniforms.u_fxMasterMode, uniforms.u_fxMasterAmount, uniforms.u_fxMasterRate, scene.fxMaster, staticCache, 'fxMasterMode');
}

function setFxUniforms(gl, modeLocation, amountLocation, rateLocation, fx, staticCache = null, modeKey = '') {
  const mode = fxModeId(fx);
  if (!staticCache || staticCache[modeKey] !== mode) {
    gl.uniform1i(modeLocation, mode);
    if (staticCache && modeKey) staticCache[modeKey] = mode;
  }
  gl.uniform1f(amountLocation, fx?.amount ?? 0);
  gl.uniform1f(rateLocation, fx?.rate ?? 0.5);
}

function paletteId(file) {
  const key = String(file || "");
  if (paletteIdCache.has(key)) return paletteIdCache.get(key);
  const name = key.replace(/\.js$/i, "").toLowerCase();
  const id = PALETTE_IDS[name] ?? 0;
  paletteIdCache.set(key, id);
  return id;
}

function blendModeId(mode) {
  return BLEND_MODE_IDS[mode] ?? 0;
}

function fxModeId(fx) {
  if (!fx?.flash || fx.mode === "none" || fx.amount <= 0) return 0;
  return FX_MODE_IDS[fx.mode] ?? 0;
}

function buildLedPositions(width, height, matrixWidth, matrixHeight, cellSize, options = {}) {
  const positions = new Float32Array(matrixWidth * matrixHeight * 6 * 2);
  let offset = 0;

  for (let y = 0; y < matrixHeight; y += 1) {
    const displayY = options.flipY ? matrixHeight - 1 - y : y;
    for (let x = 0; x < matrixWidth; x += 1) {
      const left = toClipX(x * cellSize, width);
      const right = toClipX((x + 1) * cellSize, width);
      const top = toClipY(displayY * cellSize, height);
      const bottom = toClipY((displayY + 1) * cellSize, height);

      offset = writeQuad(positions, offset, left, top, right, bottom);
    }
  }

  return positions;
}

function writeQuad(target, offset, left, top, right, bottom) {
  target[offset++] = left;
  target[offset++] = top;
  target[offset++] = right;
  target[offset++] = top;
  target[offset++] = left;
  target[offset++] = bottom;
  target[offset++] = left;
  target[offset++] = bottom;
  target[offset++] = right;
  target[offset++] = top;
  target[offset++] = right;
  target[offset++] = bottom;
  return offset;
}

function toClipX(value, width) {
  return (value / width) * 2 - 1;
}

function toClipY(value, height) {
  return 1 - (value / height) * 2;
}

function createProgram(gl, vertexSource, fragmentSource) {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertexShader || !fragmentShader) return null;

  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Cannot link WebGL LED renderer", gl.getProgramInfoLog(program));
    return null;
  }

  return program;
}

function compileShader(gl, type, source) {
  const startedAt = performance.now();
  const shader = gl.createShader(type);
  gl.shaderSource(shader, adaptShaderSourceForContext(gl, type, source));
  gl.compileShader(shader);
  const elapsed = Math.max(0, performance.now() - startedAt);
  shaderStats.compileCount += 1;
  shaderStats.totalCompileMs += elapsed;
  shaderStats.lastCompileMs = elapsed;
  shaderStats.lastCompileAt = performance.now();

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    shaderStats.compileFailures += 1;
    console.warn("Cannot compile WebGL LED shader", gl.getShaderInfoLog(shader));
    return null;
  }

  return shader;
}

function adaptShaderSourceForContext(gl, type, source) {
  const isWebGl2 = typeof gl.PIXEL_PACK_BUFFER === "number"
    && typeof gl.fenceSync === "function";
  if (!isWebGl2) return source;
  const isVertex = type === gl.VERTEX_SHADER;
  let adapted = String(source || "")
    .replace(/\battribute\b/g, "in")
    .replace(/\bvarying\b/g, isVertex ? "out" : "in")
    .replace(/\btexture2D\s*\(/g, "texture(")
    .replace(/\btextureCube\s*\(/g, "texture(");
  if (!isVertex) adapted = adapted.replace(/\bgl_FragColor\b/g, "webglFragColor");
  if (!/^\s*#version\s+300\s+es\b/.test(adapted)) adapted = `#version 300 es\n${adapted}`;
  if (!isVertex && !/\bout\s+vec4\s+webglFragColor\s*;/.test(adapted)) {
    const precision = /precision\s+(?:lowp|mediump|highp)\s+float\s*;/;
    if (precision.test(adapted)) {
      adapted = adapted.replace(precision, (declaration) => `${declaration}\nout vec4 webglFragColor;`);
    } else {
      adapted = adapted.replace(/^#version\s+300\s+es\s*/, "#version 300 es\nprecision highp float;\nout vec4 webglFragColor;\n");
    }
  }
  return adapted;
}

function hashString(str) {
  let hash = 2166136261;
  for (let index = 0; index < str.length; index += 1) {
    hash ^= str.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}
