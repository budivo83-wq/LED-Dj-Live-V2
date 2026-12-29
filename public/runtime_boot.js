import { resolveModulePath } from "./core/module_loader.js";

function imageHasVisibleColor(imageData) {
  if (!imageData?.data?.length) return false;
  const { data } = imageData;
  const step = Math.max(4, Math.floor(data.length / 48 / 4) * 4);
  for (let index = 0; index < data.length; index += step) {
    if (data[index + 3] > 20 && (data[index] > 12 || data[index + 1] > 12 || data[index + 2] > 12)) {
      return true;
    }
  }
  return false;
}

export function startupStepRuntime(startupProfiling, startupOverlay, updateStartupOverlay, percent, label) {
  if (!startupProfiling.enabled || !startupOverlay?.root) return;
  updateStartupOverlay(startupOverlay, startupProfiling.startedAt, percent, label);
  startupProfiling.marks.push({
    label,
    atMs: Math.round(performance.now() - startupProfiling.startedAt)
  });
}

export async function preloadThumbnailCacheRuntime(deps) {
  const {
    lists,
    STARTUP_ANIM_THUMB_SIZE,
    thumbCacheKey,
    thumbCache,
    readThumbFromSession,
    writeThumbToSession,
    startupTimingState,
    runtimeProfile = {},
    renderAnimationThumb,
    renderPaletteThumb,
    startupStep
  } = deps;
  const thumbFps = Math.max(1, Math.min(60, Number(runtimeProfile.thumbnailFps || 8)));
  const thumbClock = createFixedClock(thumbFps);
  let cachedCount = 0;
  let renderedCount = 0;
  let deferredCount = 0;
  const setStartupTiming = (patch) => {
    if (!startupTimingState) return;
    Object.assign(startupTimingState, patch);
  };
  const rawTasks = [
    ...lists.l1Anims.map((file) => ({ kind: "anim", layer: "l1", folder: "l1_anims", file, sourcePath: resolveModulePath("l1_anims", file, lists.l1Anims) })),
    ...lists.l2Anims.map((file) => ({ kind: "anim", layer: "l2", folder: "l2_anims", file, sourcePath: resolveModulePath("l2_anims", file, lists.l2Anims) })),
    ...lists.l1Palettes.map((file) => ({ kind: "palette", layer: "l1", folder: "l1_palettes", file, sourcePath: resolveModulePath("l1_palettes", file, lists.l1Palettes) })),
    ...lists.l2Palettes.map((file) => ({ kind: "palette", layer: "l2", folder: "l2_palettes", file, sourcePath: resolveModulePath("l2_palettes", file, lists.l2Palettes) }))
  ];
  // L2 is an alias of the canonical L1 module tree. Render each available
  // thumbnail once, then publish the same ImageData under both layer keys.
  const tasks = [];
  const taskBySource = new Map();
  rawTasks.forEach((task) => {
    const sourceKey = `${task.kind}:${task.sourcePath}`;
    const existing = taskBySource.get(sourceKey);
    if (existing) {
      existing.aliases.push(task);
      return;
    }
    const grouped = { ...task, aliases: [task] };
    taskBySource.set(sourceKey, grouped);
    tasks.push(grouped);
  });

  const canvas = document.createElement("canvas");
  canvas.width = STARTUP_ANIM_THUMB_SIZE.width;
  canvas.height = STARTUP_ANIM_THUMB_SIZE.height;

  for (let index = 0; index < tasks.length; index += 1) {
    const task = tasks[index];
    const keys = task.aliases.map((alias) => thumbCacheKey(alias)).filter(Boolean);
    const memoryCached = keys.map((key) => thumbCache.get(key)).find(Boolean);
    if (memoryCached) continue;
    const sessionCached = keys.map((key) => readThumbFromSession?.(key)).find((image) => image && imageHasVisibleColor(image));
    if (sessionCached) {
      keys.forEach((key) => thumbCache.set(key, sessionCached));
      cachedCount += 1;
      continue;
    }
    const rendered = task.kind === "anim"
      ? await renderAnimationThumb(canvas, task.layer, task.file, task.folder, task.sourcePath, { waitForGpu: false })
      : await renderPaletteThumb(canvas, task.file, task.folder, task.sourcePath);
    if (rendered === false) {
      // Cold GPU thumbnails compile on demand when the gallery is opened.
      // Do not block READY or persist a placeholder as if it were the preview.
      deferredCount += 1;
    } else {
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (context) {
        const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
        keys.forEach((key) => {
          thumbCache.set(key, imageData);
          writeThumbToSession?.(key, imageData);
        });
        renderedCount += 1;
      }
    }
    if (index % 4 === 3) {
      const ratio = (index + 1) / Math.max(1, tasks.length);
      const waitMs = thumbClock.delay();
      setStartupTiming({ phase: "thumbnails", progress: ratio, item: index + 1, total: tasks.length, waitMs, cachedCount, renderedCount, deferredCount, thumbFps });
      startupStep(92 + ratio * 7, `Caching thumbnails ${index + 1}/${tasks.length}`);
      thumbClock.advance();
      if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  setStartupTiming({ phase: "thumbnails-ready", progress: 1, item: tasks.length, total: tasks.length, waitMs: 0, cachedCount, renderedCount, deferredCount, thumbFps });
}

export function finishStartupProfilingRuntime(startupProfiling, startupOverlay) {
  if (!startupProfiling.enabled || !startupOverlay?.root) return;
  const total = Math.round(performance.now() - startupProfiling.startedAt);
  const marks = (startupProfiling.marks || []).map((mark, index, arr) => {
    const prevAt = index > 0 ? Number(arr[index - 1]?.atMs || 0) : 0;
    const atMs = Number(mark?.atMs || 0);
    return {
      label: String(mark?.label || ""),
      atMs,
      deltaMs: Math.max(0, atMs - prevAt)
    };
  });
  const topSlow = [...marks]
    .sort((a, b) => b.deltaMs - a.deltaMs)
    .slice(0, 3);
  console.groupCollapsed(`[startup] ready in ${total} ms`);
  console.table(marks);
  if (topSlow.length) {
    console.info("[startup] slowest steps", topSlow.map((step) => `${step.label}: ${step.deltaMs}ms`).join(" | "));
  }
  console.groupEnd();
}
