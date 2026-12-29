export function thumbCacheKeyForTask(task) {
  if (!task) return "";
  const sourcePath = String(task.sourcePath || "").trim();
  if (task.kind === "palette") return `palette:${sourcePath || `${task.folder}/${task.file}`}`;
  // Shader thumbnails must never reuse the legacy CPU cache. Keep the
  // renderer generation in the key so a GPU pipeline change invalidates both
  // the in-memory and sessionStorage thumbnail automatically.
  return `anim:gpu-v2:${sourcePath || `${task.folder}/${task.file}`}`;
}
