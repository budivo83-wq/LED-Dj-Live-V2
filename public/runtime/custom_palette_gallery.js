const STORAGE_KEY = 'leddj.customPalettes.v1';
const clampByte = value => Math.max(0, Math.min(255, Number(value) || 0));

function normalizeColor(color) {
  if (Array.isArray(color)) return [clampByte(color[0]), clampByte(color[1]), clampByte(color[2])];
  const hex = String(color || '').trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(hex)) return [0, 0, 0];
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

function read(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) || '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch { return {}; }
}

export function listCustomPalettes(storage = globalThis.localStorage) {
  return Object.keys(read(storage)).sort((a, b) => a.localeCompare(b));
}

export function getCustomPalette(name, storage = globalThis.localStorage) {
  const colors = read(storage)[String(name || '').trim()];
  return Array.isArray(colors) ? colors.map(normalizeColor) : null;
}

export function saveCustomPalette(name, colors, storage = globalThis.localStorage) {
  const key = String(name || '').trim().slice(0, 40);
  if (!key || !Array.isArray(colors) || colors.length < 2) return false;
  const palettes = read(storage);
  palettes[key] = colors.slice(0, 3).map(normalizeColor);
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(palettes)); } catch { return false; }
  return key;
}

export function deleteCustomPalette(name, storage = globalThis.localStorage) {
  const palettes = read(storage); const key = String(name || '').trim();
  if (!Object.prototype.hasOwnProperty.call(palettes, key)) return false;
  delete palettes[key];
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(palettes)); } catch { return false; }
  return true;
}

export function customPaletteColor(colors, value) {
  const stops = Array.isArray(colors) ? colors.map(normalizeColor) : [];
  if (stops.length < 2) return [0, 0, 0];
  const position = Math.max(0, Math.min(1, Number(value) || 0)) * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(position)); const t = position - index;
  return stops[index].map((channel, component) => channel + (stops[index + 1][component] - channel) * t);
}

export function exportCustomPalettes(storage = globalThis.localStorage) {
  return JSON.stringify(read(storage), null, 2);
}

export function importCustomPalettes(payload, storage = globalThis.localStorage) {
  const incoming = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const source = incoming?.palettes && typeof incoming.palettes === 'object' ? incoming.palettes : incoming;
  if (!source || typeof source !== 'object') return 0;
  let count = 0;
  for (const [name, colors] of Object.entries(source)) if (saveCustomPalette(name, colors, storage)) count += 1;
  return count;
}
