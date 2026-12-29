export function buildGalleryLibraryIndex(items = []) {
  return (Array.isArray(items) ? items : []).map((item) => {
    const tags = Array.isArray(item?.tags) ? item.tags : [];
    const tagKeys = new Set(tags.map((tag) => normalizeKey(tag)));
    const source = String(item?.source || item?.file || "");
    const builtinGpu = String(item?.source || item?.file || "").startsWith("l1_anims/")
      || String(item?.source || item?.file || "").startsWith("l2_anims/");
    const engine = item?.mod?.gpu || tagKeys.has("gpu") || builtinGpu
      ? "gpu" : tagKeys.has("cpu") ? "cpu" : "unknown";
    const profile = Object.freeze({
      engine,
      tempo: tagKeys.has("ambient") ? "slow" : (tagKeys.has("beat") || tagKeys.has("bass") ? "fast" : "mid"),
      reactivity: tagKeys.has("beat") || tagKeys.has("musical") ? "beat" : "free-run",
      quality: tagKeys.has("draft") ? "draft" : (tagKeys.has("tested") || tagKeys.has("live-safe") ? "tested" : "unrated"),
      cost: engine === "gpu" ? "low-output-cost" : (engine === "cpu" ? "cpu-cost" : "unknown")
    });
    const searchText = [
      item?.file, item?.name, item?.description, item?.kind, item?.origin,
      ...tags, ...(Array.isArray(item?.params) ? item.params : [])
    ].filter(Boolean).join(" ").toLowerCase();
    return {
      ...item,
      _galleryIndex: Object.freeze({
        searchText,
        tagKeys,
        engine,
        profile,
        sourceKey: source.toLowerCase(),
        hasRender: typeof item?.mod?.render === "function"
      })
    };
  });
}

export function normalizeKey(value) {
  return String(value || "").trim().toLowerCase();
}

export function galleryItemMatches(item, { query = "", filters = [], albumContains = () => true } = {}) {
  if (!item || !albumContains(item)) return false;
  const index = item._galleryIndex || {};
  const normalizedQuery = normalizeKey(query);
  if (normalizedQuery && !String(index.searchText || "").includes(normalizedQuery)) return false;
  const active = (Array.isArray(filters) ? filters : [])
    .map(normalizeKey)
    .filter((key) => key && key !== "all");
  if (!active.length) return item.archived !== true;
  if (item.archived && !active.includes("archived")) return false;
  const tags = index.tagKeys || new Set((item.tags || []).map(normalizeKey));
  const text = String(index.searchText || "");
  const styleTags = {
    bass: ["bass", "subbass", "kick"],
    ambient: ["ambient", "nebula", "dream", "veil", "fluid"],
    glitch: ["glitch", "digital", "circuit", "broken"],
    melodic: ["melodic", "chord", "harmonic", "arpeggio", "chime"],
    reactive: ["reactive", "beat", "musical", "audio", "kick", "rhythm"]
  };
  return active.every((key) => {
    if (key === "archived") return item.archived === true;
    if (tags.has(key)) return true;
    const aliases = styleTags[key];
    return Array.isArray(aliases) && aliases.some((alias) => tags.has(alias) || text.includes(alias));
  });
}

export function buildGalleryHealth(items = []) {
  const list = Array.isArray(items) ? items : [];
  const health = {
    total: list.length,
    active: list.filter((item) => item.archived !== true).length,
    archived: list.filter((item) => item.archived === true).length,
    gpu: list.filter((item) => (item._galleryIndex?.engine || "") === "gpu").length,
    cpu: list.filter((item) => (item._galleryIndex?.engine || "") === "cpu").length,
    loaded: list.filter((item) => item._galleryIndex?.hasRender === true).length,
    missingSource: list.filter((item) => !item?.source && !item?.file).length,
    missingDescription: list.filter((item) => !String(item?.description || "").trim()).length,
    missingTags: list.filter((item) => !Array.isArray(item?.tags) || !item.tags.length).length
  };
  health.metadataGaps = health.missingDescription + health.missingTags;
  health.score = health.total
    ? Math.max(0, Math.round(((health.total - health.missingSource - health.missingTags * 0.6 - health.missingDescription * 0.2) / health.total) * 100))
    : 100;
  return health;
}
