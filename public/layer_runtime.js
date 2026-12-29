import { createFixedClock } from "./core/fixed_clock.js";
import { createSessionBitmapCache } from "./core/session_bitmap_cache.js";
import { audioReactiveParams, getAudioReactiveState } from "./runtime/audio_reactive_state.js";
import { createPhasePreservingTime } from "./runtime/phase_preserving_time.js";

export function createLayerRuntime(deps) {
  const {
    state,
    settings,
    modules,
    transitions,
    layerButtons,
    animPicker,
    palettePicker,
    rawPreviewLastAt,
    rawPreviewSignature,
    RAW_PREVIEW_FPS,
    RAW_PREVIEW_SCALE,
    FORCE_CPU_LAYER_PREVIEW,
    renderShaderLayerCanvas,
    normalizedParams,
    layerCoords,
    normalizeValue,
    activeManualPaletteColors,
    hexToRgb,
    mixColor,
    clamp,
    clamp01,
    fallbackColor,
    getBeatPosition,
    getVisualTime = () => performance.now() / 1000,
    transitionProgress,
    easeInOut,
    WRef,
    HRef,
    tRef
  } = deps;
  const rawPreviewSessionCache = createSessionBitmapCache("led-rawpreview-v1", {
    maxEntries: 36,
    maxBytes: 1_500_000
  });
  const selectorBackgroundLastAt = { l1: 0, l2: 0 };
  const rawPreviewClocks = {
    l1: createFixedClock(RAW_PREVIEW_FPS),
    l2: createFixedClock(RAW_PREVIEW_FPS)
  };
  const outputCorrectionCache = {
    key: "",
    table: new Uint8ClampedArray(256)
  };
  const manualPaletteRgbCache = new WeakMap();
  const manualPaletteGpuPayloadCache = new WeakMap();
  const phasePreservingTime = createPhasePreservingTime();
  let frameOutputCorrectionTable = null;
  let frameRenderTime = null;
  let frameWidth = 0;
  let frameHeight = 0;
  let frameLayerTransitions = null;
  // STEP22OC: hot render path cache. The old renderer recalculated normalized
  // params, layer time and allocated a coords object for every pixel/layer.
  // At 8×300×2 layers×60 FPS that is thousands of avoidable allocations per
  // second and it shows as UI/output stutter. Cache per layer-state per render
  // time and compute coords as scalars.
  const renderHotCache = new WeakMap();

  function getLayerHotState(layerState, layerModules = null) {
    const renderT = frameRenderTime == null ? tRef() : frameRenderTime;
    const params = layerState?.params;
    const audioState = getAudioReactiveState();
    const previous = renderHotCache.get(layerState);
    if (previous && previous.t === renderT && previous.params === params
      && previous.speed === params?.[1] && previous.modules === layerModules
      && previous.audioState === audioState) return previous;
    const normParams = normalizedParams(params);
    const next = {
      t: renderT,
      params,
      speed: params?.[1],
      modules: layerModules,
      audioState,
      layerT: phasePreservingTime(layerState, layerTime(layerState), params,
        layerModules?.anim?.name || layerModules?.anim?.meta?.name || layerState?.animationId || ''),
      normParams,
      audioParams: audioReactiveParams(
        layerModules?.anim?.name || layerModules?.anim?.meta?.name || layerModules?.anim?.id || layerState?.animationId,
        normParams,
        audioState
      ),
      invWidth: frameWidth > 1 ? 1 / (frameWidth - 1) : 0,
      invHeight: frameHeight > 1 ? 1 / (frameHeight - 1) : 0,
      mirrorX: Boolean(layerState.mirrorX),
      mirrorY: Boolean(layerState.mirrorY),
      reverse: Boolean(layerState.reverse)
    };
    renderHotCache.set(layerState, next);
    return next;
  }

  function layerCoordX(layerState, x, hot = null) {
    const W = frameWidth || WRef();
    const invWidth = hot?.invWidth ?? (W > 1 ? 1 / (W - 1) : 0);
    let nx = x * invWidth;
    if (hot?.mirrorX ?? layerState.mirrorX) nx = 0.5 + Math.abs(nx - 0.5);
    if (hot?.reverse ?? layerState.reverse) nx = 1 - nx;
    return nx;
  }

  function layerCoordY(layerState, y, hot = null) {
    const H = frameHeight || HRef();
    const invHeight = hot?.invHeight ?? (H > 1 ? 1 / (H - 1) : 0);
    let ny = y * invHeight;
    if (hot?.mirrorY ?? layerState.mirrorY) ny = 0.5 + Math.abs(ny - 0.5);
    if (hot?.reverse ?? layerState.reverse) ny = 1 - ny;
    return ny;
  }

  function layerTime(layerState) {
    const time = frameRenderTime == null ? tRef() : frameRenderTime;
    return layerState.beatSync ? Math.floor(time) : time;
  }

  function getLayerVisibility(layerState) {
    if (layerState.blackout) return 0;
    if (layerState.flash) return 1;
    return layerState.enabled ? 1 : 0;
  }

  function isLiveOutputActive() {
    const mode = String(settings.outputMode || "preview").toLowerCase();
    const networkMode = mode === "artnet" || mode === "sacn" || mode === "wifi" || mode === "espnow";
    const artnetOn = settings.artnetEnabled === true || settings.routerArtnetEnabled === true || state.artnetEnabled === true || networkMode;
    const serialOn = settings.routerSerialEnabled === true;
    const blxOn = settings.blxEnabled === true;
    const usbDmxOn = settings.usbDmxEnabled === true;
    return state.enabled !== false && (serialOn || artnetOn || blxOn || usbDmxOn);
  }

  function applyOutputCorrection(color) {
    const table = frameOutputCorrectionTable || getOutputCorrectionTable();
    return [
      table[outputCorrectionIndex(color[0])] | 0,
      table[outputCorrectionIndex(color[1])] | 0,
      table[outputCorrectionIndex(color[2])] | 0
    ];
  }

  function applyOutputCorrectionInPlace(color, target) {
    const table = frameOutputCorrectionTable || getOutputCorrectionTable();
    target[0] = table[outputCorrectionIndex(color[0])] | 0;
    target[1] = table[outputCorrectionIndex(color[1])] | 0;
    target[2] = table[outputCorrectionIndex(color[2])] | 0;
    return target;
  }

  function outputCorrectionIndex(value) {
    const numeric = Number(value);
    return Math.max(0, Math.min(255, Number.isFinite(numeric) ? numeric : 0)) | 0;
  }

  function getOutputCorrectionTable() {
    const master = clamp01(state.master);
    const brightnessLimit = clamp01(settings.brightnessLimit);
    const gamma = Math.max(0.1, Number(settings.gamma) || 1);
    const key = `${master.toFixed(4)}|${brightnessLimit.toFixed(4)}|${gamma.toFixed(4)}`;
    if (outputCorrectionCache.key === key) return outputCorrectionCache.table;

    const gain = master * brightnessLimit;
    const table = outputCorrectionCache.table;
    for (let value = 0; value < 256; value += 1) {
      const normalized = clamp01((value / 255) * gain);
      // Gamma is a display/LED response compensation. Applying gamma directly
      // (pow(value, 2.2)) crushes the midtones and made the default output
      // visibly too dark. Use the inverse curve consistently with the GPU.
      table[value] = clamp(Math.pow(normalized, 1 / gamma) * 255) | 0;
    }
    outputCorrectionCache.key = key;
    return table;
  }

  function beginFrame() {
    frameRenderTime = tRef();
    frameWidth = WRef();
    frameHeight = HRef();
    frameOutputCorrectionTable = getOutputCorrectionTable();
    frameLayerTransitions = {
      l1: cacheLayerTransition(transitions.l1),
      l2: cacheLayerTransition(transitions.l2)
    };
  }

  function cacheLayerTransition(transition) {
    if (!transition) return null;
    const progress = transitionProgress(transition);
    return {
      transition,
      progress,
      amount: progress < 1 ? easeInOut(progress) : 1
    };
  }

  function manualPaletteColor(palette, value) {
    const colors = getManualPaletteRgbColors(palette);
    if (colors.length <= 1) {
      const color = colors[0];
      return color ? [color[0], color[1], color[2]] : [0, 0, 0];
    }
    const position = clamp01(value) * (colors.length - 1);
    const index = Math.min(colors.length - 2, Math.floor(position));
    const local = position - index;
    const start = colors[index];
    const end = colors[index + 1];
    const keep = 1 - local;
    return [
      clamp(start[0] * keep + end[0] * local),
      clamp(start[1] * keep + end[1] * local),
      clamp(start[2] * keep + end[2] * local)
    ];
  }

  function getManualPaletteRgbColors(palette) {
    if (!palette || typeof palette !== "object") return [];
    const sourceColors = palette.colors;
    const sourceActive = palette.active;
    const activeIsArray = Array.isArray(sourceActive);
    const color0 = sourceColors?.[0];
    const color1 = sourceColors?.[1];
    const color2 = sourceColors?.[2];
    const active0 = activeIsArray ? sourceActive[0] : undefined;
    const active1 = activeIsArray ? sourceActive[1] : undefined;
    const active2 = activeIsArray ? sourceActive[2] : undefined;
    const cached = manualPaletteRgbCache.get(palette);
    if (cached
      && cached.color0 === color0 && cached.color1 === color1 && cached.color2 === color2
      && cached.activeIsArray === activeIsArray
      && cached.active0 === active0 && cached.active1 === active1 && cached.active2 === active2) {
      return cached.rgb;
    }
    const rgb = activeManualPaletteColors(palette).map(hexToRgb);
    manualPaletteRgbCache.set(palette, {
      color0, color1, color2, activeIsArray, active0, active1, active2, rgb
    });
    return rgb;
  }

  function gpuManualPalettePreviewPayload(palette) {
    if (!palette || typeof palette !== "object") {
      return { enabled: false, count: 0, colors: new Float32Array(9) };
    }
    const rgb = getManualPaletteRgbColors(palette);
    const cached = manualPaletteGpuPayloadCache.get(palette);
    if (cached && cached.rgb === rgb && cached.enabled === Boolean(palette.enabled)) return cached.payload;
    const colors = new Float32Array(9);
    const active = palette.enabled ? rgb.slice(0, 3) : [];
    active.forEach((color, index) => {
      const offset = index * 3;
      colors[offset] = clamp01((Number(color?.[0]) || 0) / 255);
      colors[offset + 1] = clamp01((Number(color?.[1]) || 0) / 255);
      colors[offset + 2] = clamp01((Number(color?.[2]) || 0) / 255);
    });
    const payload = {
      enabled: Boolean(palette?.enabled),
      count: active.length,
      colors
    };
    manualPaletteGpuPayloadCache.set(palette, { rgb, enabled: payload.enabled, payload });
    return payload;
  }

  function renderLayerColor(layerKey, layerState, layerModules, x, y) {
    if (!layerModules.anim?.render || (!layerModules.palette?.color && !layerState.manualPalette?.enabled)) {
      return fallbackColor(x, y);
    }
    try {
      const hot = getLayerHotState(layerState, layerModules);
      const rendered = layerModules.anim.render(layerCoordX(layerState, x, hot), layerCoordY(layerState, y, hot), hot.layerT, hot.audioParams);
      // STEP37DY: newer musical shaders can return direct RGB arrays. The old
      // path always forced Number(rendered), so RGB shaders became NaN/black or
      // looked like broken scale in selectors/output. Keep scalar shaders on the
      // palette path, but pass RGB shaders through as real colors.
      if (Array.isArray(rendered) || ArrayBuffer.isView(rendered)) {
        // RGB-returning musical shaders must still pass through the selected
        // layer palette. Treat shader luminance as the palette coordinate so
        // palette selection remains authoritative for every animation type.
        // Musical RGB shaders return normalized channels (0..1), while a few
        // legacy modules still return byte channels (0..255). The old code
        // clamped first and then divided by 255 unconditionally, collapsing
        // normalized RGB into the very first dark palette stop. That made
        // most palettes look like the same weak blue/red base.
        const rawRed = Number(rendered[0]) || 0;
        const rawGreen = Number(rendered[1]) || 0;
        const rawBlue = Number(rendered[2]) || 0;
        const byteScale = Math.max(Math.abs(rawRed), Math.abs(rawGreen), Math.abs(rawBlue)) > 1 ? 1 / 255 : 1;
        const red = clamp(rawRed * byteScale);
        const green = clamp(rawGreen * byteScale);
        const blue = clamp(rawBlue * byteScale);
        const paletteValue = clamp01(red * 0.2126 + green * 0.7152 + blue * 0.0722);
        if (layerState.manualPalette?.enabled) return manualPaletteColor(layerState.manualPalette, paletteValue);
        const color = layerModules.palette?.color?.(paletteValue);
        return color ? [clamp(color[0]), clamp(color[1]), clamp(color[2])] : [red * 255, green * 255, blue * 255];
      }
      const value = normalizeValue(rendered);
      if (layerState.manualPalette?.enabled) return manualPaletteColor(layerState.manualPalette, value);
      const color = layerModules.palette.color(value);
      return [clamp(color[0]), clamp(color[1]), clamp(color[2])];
    } catch (error) {
      console.warn(`Render error in ${layerKey}`, error);
      return [0, 0, 0];
    }
  }

  function getLayerColor(layerKey, x, y) {
    const layerState = state[layerKey];
    const layerModules = modules[layerKey];
    const transition = transitions[layerKey];

    if (transition) {
      const cachedTransition = frameLayerTransitions?.[layerKey];
      const progress = cachedTransition?.transition === transition
        ? cachedTransition.progress
        : transitionProgress(transition);
      if (progress < 1) {
        const previous = renderLayerColor(layerKey, transition.state, transition.modules, x, y);
        const current = renderLayerColor(layerKey, layerState, layerModules, x, y);
        const amount = cachedTransition?.transition === transition
          ? cachedTransition.amount
          : easeInOut(progress);
        return mixColor(previous, current, amount);
      }
    }
    return renderLayerColor(layerKey, layerState, layerModules, x, y);
  }

  function updateAnimationSelectorBackground(layer, canvas, nowMs) {
    if (isLiveOutputActive()) return;
    if (!canvas || nowMs - (selectorBackgroundLastAt[layer] || 0) < 450) return;
    const select = document.getElementById(`${layer}_anim`);
    if (!select) return;
    try {
      selectorBackgroundLastAt[layer] = nowMs;
      const dataUrl = canvas.toDataURL("image/png");
      select.style.backgroundImage = `linear-gradient(90deg, rgba(1,6,14,.78), rgba(1,6,14,.46)), url(${dataUrl})`;
      select.style.backgroundSize = "cover";
      select.style.backgroundPosition = "center";
      select.style.color = "#f4fbff";
      select.style.textShadow = "0 1px 4px rgba(0,0,0,.9)";
    } catch {
      // Some GPU/canvas paths can refuse export; keep the selector normal.
    }
  }

  function drawLayerRawPreview(layer) {
    const preview = layerButtons[`${layer}_raw_preview`];
    const previewCanvas = layerButtons[`${layer}_raw_canvas`];
    if (!preview || !previewCanvas) return;
    if (!settings.layerPreviewEnabled) return;

    const now = performance.now();
    const liveOutputActive = isLiveOutputActive();
    const previewClock = rawPreviewClocks[layer];
    if (previewClock && !previewClock.due(now)) return;
    if (previewClock) previewClock.setNextAt(now + previewClock.frameMs);
    rawPreviewLastAt[layer] = now;

    const previewWidth = Math.max(48, Math.round(180 * RAW_PREVIEW_SCALE));
    const previewHeight = Math.max(8, Math.round(22 * RAW_PREVIEW_SCALE));
    if (previewCanvas.width !== previewWidth) previewCanvas.width = previewWidth;
    if (previewCanvas.height !== previewHeight) previewCanvas.height = previewHeight;

    preview.classList.toggle("is-off", !state[layer].previewOn);
    if (!state[layer].previewOn) {
      const previewContext = previewCanvas.getContext("2d");
      previewContext.fillStyle = "rgb(0,0,0)";
      previewContext.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
      updateAnimationSelectorBackground(layer, previewCanvas, now);
      rawPreviewSignature[layer] = "";
      return;
    }
    if (animPicker()?.classList.contains("active") || palettePicker()?.classList.contains("active")) return;

    const beatBucket = Math.floor(layerTime(state[layer]) * 4);
    const signature = [
      state[layer].animFile,
      state[layer].paletteFile,
      state[layer].master.toFixed(2),
      state[layer].enabled ? 1 : 0,
      state[layer].blackout ? 1 : 0,
      state[layer].flash ? 1 : 0,
      state[layer].reverse ? 1 : 0,
      state[layer].mirrorX ? 1 : 0,
      state[layer].mirrorY ? 1 : 0,
      state[layer].params.map((value) => Number(value).toFixed(2)).join(","),
      beatBucket
    ].join("|");
    if (rawPreviewSignature[layer] === signature) {
      updateAnimationSelectorBackground(layer, previewCanvas, now);
      return;
    }
    rawPreviewSignature[layer] = signature;

    const previewContext = previewCanvas.getContext("2d", { willReadFrequently: true });
    previewContext.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    const cacheKey = `${layer}:${signature}`;
    const sessionCached = rawPreviewSessionCache.read(cacheKey);
    if (sessionCached) {
      previewContext.putImageData(sessionCached, 0, 0);
      updateAnimationSelectorBackground(layer, previewCanvas, now);
      return;
    }

    const gpuPreviewModule = modules[layer].anim?.gpu;
    // Raw selector previews use a synchronous WebGL program path. Never let
    // that cold compile run while the live renderer owns the frame deadline;
    // a layer change must remain non-blocking and the selector can retry once
    // live output is stopped.
    const gpuPreviewRequested = !FORCE_CPU_LAYER_PREVIEW
      && !liveOutputActive
      && Boolean(gpuPreviewModule);
    if (
      gpuPreviewRequested &&
      renderShaderLayerCanvas(previewCanvas, gpuPreviewModule, {
        nonBlocking: true,
        time: layerTime(state[layer]),
        beat: getVisualTime(),
        params: audioReactiveParams(modules[layer].anim.name || modules[layer].anim.meta?.name || modules[layer].anim.id || state[layer].animationId, normalizedParams(state[layer].params), getAudioReactiveState()),
        paletteFile: state[layer].paletteFile,
        manualPalette: gpuManualPalettePreviewPayload(state[layer].manualPalette),
        flip: state[layer].reverse,
        mirrorX: state[layer].mirrorX,
        mirrorY: state[layer].mirrorY
      })
    ) {
      if (!liveOutputActive) {
        const cached = previewContext.getImageData(0, 0, previewCanvas.width, previewCanvas.height);
        rawPreviewSessionCache.write(cacheKey, cached);
      }
      updateAnimationSelectorBackground(layer, previewCanvas, now);
      return;
    }

    // GPU animations must not silently fall through to the legacy CPU
    // compositor. That made a failed/cold shader look like a successful CPU
    // preview and hid the real GPU problem. Keep the selector visibly marked
    // as GPU-pending; the next preview tick retries the WebGL renderer.
    if (gpuPreviewRequested) {
      previewContext.fillStyle = "#10131c";
      previewContext.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
      previewContext.strokeStyle = "#ffb347";
      previewContext.lineWidth = 2;
      previewContext.strokeRect(1, 1, Math.max(0, previewCanvas.width - 2), Math.max(0, previewCanvas.height - 2));
      previewContext.fillStyle = "#ffb347";
      previewContext.font = "10px sans-serif";
      previewContext.textAlign = "center";
      previewContext.textBaseline = "middle";
      previewContext.fillText("GPU shader čeká", previewCanvas.width / 2, previewCanvas.height / 2);
      updateAnimationSelectorBackground(layer, previewCanvas, now);
      return;
    }

    const image = previewContext.createImageData(previewCanvas.width, previewCanvas.height);
    const W = WRef();
    const H = HRef();
    for (let y = 0; y < previewCanvas.height; y += 1) {
      for (let x = 0; x < previewCanvas.width; x += 1) {
        const offset = (y * previewCanvas.width + x) * 4;
        const sourceX = Math.round((x / Math.max(1, previewCanvas.width - 1)) * Math.max(0, W - 1));
        const sourceY = Math.round((y / Math.max(1, previewCanvas.height - 1)) * Math.max(0, H - 1));
        const color = renderLayerColor(layer, state[layer], modules[layer], sourceX, sourceY);
        image.data[offset] = color[0] | 0;
        image.data[offset + 1] = color[1] | 0;
        image.data[offset + 2] = color[2] | 0;
        image.data[offset + 3] = 255;
      }
    }
    previewContext.putImageData(image, 0, 0);
    if (!liveOutputActive) rawPreviewSessionCache.write(cacheKey, image);
    updateAnimationSelectorBackground(layer, previewCanvas, now);
  }

  return { layerTime, getLayerVisibility, applyOutputCorrection, applyOutputCorrectionInPlace, beginFrame, manualPaletteColor, renderLayerColor, getLayerColor, drawLayerRawPreview };
}
