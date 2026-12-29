const MODULE_BATCH_SIZE = 6;

export async function preloadModuleBatches(paths, loadModule, onBatchComplete) {
  if (typeof loadModule !== "function") {
    throw new TypeError("preloadModuleBatches requires a module loader");
  }
  const modulePaths = Array.isArray(paths) ? paths : [];
  for (let offset = 0; offset < modulePaths.length; offset += MODULE_BATCH_SIZE) {
    const batch = modulePaths.slice(offset, offset + MODULE_BATCH_SIZE);
    await Promise.all(batch.map((path) => loadModule(path)));
    await onBatchComplete?.(offset + batch.length, modulePaths.length);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
