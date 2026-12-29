export function createFrameBufferPool({ slots = 4 } = {}) {
  const capacity = Math.max(2, Math.floor(Number(slots) || 4));
  const entries = [];
  const stats = { acquired: 0, reused: 0, released: 0, expanded: 0 };

  function acquire(byteLength, avoid = []) {
    const size = Math.max(0, Math.floor(Number(byteLength) || 0));
    if (!size) return null;
    const blocked = new Set(avoid.filter(Boolean));
    let entry = entries.find((candidate) => candidate.buffer.length === size
      && !candidate.inUse && !blocked.has(candidate.buffer));
    if (entry) {
      entry.inUse = true;
      stats.reused += 1;
      stats.acquired += 1;
      return entry.buffer;
    }
    if (entries.length < capacity) {
      entry = { buffer: new Uint8Array(size), inUse: true };
      entries.push(entry);
      stats.acquired += 1;
      return entry.buffer;
    }
    // A rapid transition can briefly need more than the steady-state pool.
    // Expand only for that exceptional overlap; normal frames are recycled.
    entry = { buffer: new Uint8Array(size), inUse: true };
    entries.push(entry);
    stats.expanded += 1;
    stats.acquired += 1;
    return entry.buffer;
  }

  function release(buffer) {
    if (!(buffer instanceof Uint8Array)) return false;
    const entry = entries.find((candidate) => candidate.buffer === buffer);
    if (!entry || !entry.inUse) return false;
    entry.inUse = false;
    stats.released += 1;
    return true;
  }

  function copy(frame, avoid = []) {
    if (!(frame instanceof Uint8Array)) return null;
    const target = acquire(frame.byteLength, avoid);
    if (!target) return null;
    target.set(frame);
    return target;
  }

  function releaseAll() {
    entries.forEach((entry) => { entry.inUse = false; });
  }

  return {
    acquire,
    copy,
    release,
    releaseAll,
    stats: () => ({ ...stats, buffers: entries.length, inUse: entries.filter((entry) => entry.inUse).length })
  };
}
