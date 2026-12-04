// Frozen pre-optimization reference: preserve sequential node reorder semantics.
import { createDefaultGeneratorGraph, normalizeGeneratorGraph, updateGeneratorGraphNode } from '../../public/runtime/generator_graph.js';
function clamp01(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function safeNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function lerp(a, b, t) {
  return safeNumber(a, 0) + (safeNumber(b, 0) - safeNumber(a, 0)) * clamp01(t, 0);
}

function graphNodeMap(graph) {
  return new Map(normalizeGeneratorGraph(graph).nodes.map((node) => [node.id, node]));
}

function mergeNodeIds(a, b) {
  const ids = new Set();
  for (const node of normalizeGeneratorGraph(a).nodes) ids.add(node.id);
  for (const node of normalizeGeneratorGraph(b).nodes) ids.add(node.id);
  return Array.from(ids);
}

export function blendGraph(fromGraph, toGraph, tRaw) {
  const t = clamp01(tRaw, 0);
  const fromMap = graphNodeMap(fromGraph || createDefaultGeneratorGraph());
  const toMap = graphNodeMap(toGraph || createDefaultGeneratorGraph());
  let graph = normalizeGeneratorGraph(fromGraph || createDefaultGeneratorGraph());
  for (const id of mergeNodeIds(fromGraph, toGraph)) {
    const a = fromMap.get(id) || toMap.get(id);
    const b = toMap.get(id) || fromMap.get(id);
    if (!a || !b) continue;
    const enabled = Boolean((a.enabled !== false && t < 0.98) || (b.enabled !== false && t > 0.02));
    graph = updateGeneratorGraphNode(graph, id, {
      enabled: b.locked ? true : enabled,
      mix: clamp01(lerp(a.mix, b.mix, t), b.mix ?? a.mix ?? 0.65),
      intensity: clamp01(lerp(a.intensity, b.intensity, t), b.intensity ?? a.intensity ?? 0.7),
      order: Math.round(lerp(a.order, b.order, t)),
      name: b.name || a.name,
      type: b.type || a.type,
      description: b.description || a.description
    });
  }
  return normalizeGeneratorGraph(graph);
}

