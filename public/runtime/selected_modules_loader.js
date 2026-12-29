import { getLocalModuleFiles } from "./local_module_manifest.js";
import { resolveModulePath } from "../core/module_loader.js";

function chooseValidFile(folder, desired, list) {
  const candidates = [];
  if (desired) candidates.push(String(desired));
  if (Array.isArray(list)) candidates.push(...list);
  candidates.push(...getLocalModuleFiles(folder));
  candidates.push(folder.includes("palette") ? "aurora_voltage.js" : "shader_prism_field.js");
  const seen = new Set();
  for (const item of candidates) {
    const file = String(item || "").trim();
    if (!file || seen.has(file)) continue;
    seen.add(file);
    return file;
  }
  return folder.includes("palette") ? "aurora_voltage.js" : "shader_prism_field.js";
}

function isGpuAnimationModule(mod) {
  return Boolean(
    mod
    && mod.gpu
    && typeof mod.gpu.functionName === "string"
    && mod.gpu.functionName.trim()
    && typeof mod.gpu.code === "string"
    && mod.gpu.code.trim()
    && typeof mod.render === "function"
  );
}

function isUsableModule(folder, mod) {
  if (folder.includes("anim")) return isGpuAnimationModule(mod);
  return Boolean(mod && (
    typeof mod.color === "function"
    || typeof mod.getColor === "function"
    || Array.isArray(mod.colors)
    || mod.palette
  ));
}

async function loadWithRecovery({ folder, file, list, loadModule }) {
  const candidates = [];
  const add = (value) => {
    const v = String(value || "").trim();
    if (v && !candidates.includes(v)) candidates.push(v);
  };
  add(file);
  // Keep the selected module first, but race it with one known local module.
  // A stale/user library entry must never make startup finish with a null
  // module and move the first dynamic import into the first user click.
  const localFiles = getLocalModuleFiles(folder);
  if (localFiles.length) add(localFiles[0]);
  if (Array.isArray(list)) add(list[0]);
  localFiles.slice(1).forEach(add);
  add(folder.includes("palette") ? "aurora_voltage.js" : "shader_prism_field.js");
  // Startup recovery must not walk the entire animation library when one
  // dynamic import is unavailable. Race the requested module with one known
  // fallback so a slow/broken user entry cannot leave the selected module
  // null until the first animation change.
  const attempts = candidates.slice(0, 2).map(async (candidate) => {
    const mod = await loadModule(resolveModulePath(folder, candidate, list));
    if (!isUsableModule(folder, mod)) throw new Error(`module is not usable: ${candidate}`);
    return { file: candidate, mod };
  });
  try {
    return await Promise.any(attempts);
  } catch {
    // Keep the first frame independent from a stale API/library entry. The
    // local built-in modules are shipped with the app, so load them directly
    // as a final recovery path instead of returning a null animation and
    // waiting for the first user interaction to repair the layer.
    try {
      const localModule = folder.includes("palette")
        ? await import("../l1_palettes/aurora_voltage.js")
        : await import("../l1_anims/shader_prism_field.js");
      if (isUsableModule(folder, localModule)) {
        return {
          file: folder.includes("palette") ? "aurora_voltage.js" : "shader_prism_field.js",
          mod: localModule
        };
      }
    } catch (error) {
      try { console.warn(`Built-in module recovery failed for ${folder}`, error); } catch {}
    }
    // Keep the original diagnostic shape; the caller records the failed
    // module and the picker can repair it later.
    return { file: candidates[0] || "", mod: null };
  }
}

export async function loadSelectedModulesRuntime({
  state,
  modules,
  loadModule,
  lists,
  rememberShaderModuleWarmup,
  warmupCurrentShaderScene
} = {}) {
  if (!state || !modules || typeof loadModule !== "function") {
    throw new Error("loadSelectedModulesRuntime requires state, modules and loadModule");
  }

  state.l1.animFile = chooseValidFile("l1_anims", state.l1.animFile, lists?.l1Anims);
  state.l1.paletteFile = chooseValidFile("l1_palettes", state.l1.paletteFile, lists?.l1Palettes);
  state.l2.animFile = chooseValidFile("l2_anims", state.l2.animFile, lists?.l2Anims);
  state.l2.paletteFile = chooseValidFile("l2_palettes", state.l2.paletteFile, lists?.l2Palettes);

  const [l1Anim, l1Palette, l2Anim, l2Palette] = await Promise.all([
    loadWithRecovery({ folder: "l1_anims", file: state.l1.animFile, list: lists?.l1Anims, loadModule }),
    loadWithRecovery({ folder: "l1_palettes", file: state.l1.paletteFile, list: lists?.l1Palettes, loadModule }),
    loadWithRecovery({ folder: "l2_anims", file: state.l2.animFile, list: lists?.l2Anims, loadModule }),
    loadWithRecovery({ folder: "l2_palettes", file: state.l2.paletteFile, list: lists?.l2Palettes, loadModule })
  ]);

  const requestedFiles = {
    l1Anim: state.l1.animFile,
    l1Palette: state.l1.paletteFile,
    l2Anim: state.l2.animFile,
    l2Palette: state.l2.paletteFile
  };
  state.l1.animFile = l1Anim.file || state.l1.animFile;
  state.l1.paletteFile = l1Palette.file || state.l1.paletteFile;
  state.l2.animFile = l2Anim.file || state.l2.animFile;
  state.l2.paletteFile = l2Palette.file || state.l2.paletteFile;

  modules.l1.anim = l1Anim.mod;
  modules.l1.palette = l1Palette.mod;
  modules.l2.anim = l2Anim.mod;
  modules.l2.palette = l2Palette.mod;

  // A stale local-storage selection or a partially loaded library must never
  // leave the GPU renderer without both animation programs. Recover both
  // layers to the canonical shader before the first frame is scheduled.
  const fallbackAnim = async (layerKey) => {
    const recovered = await loadWithRecovery({
      folder: `${layerKey}_anims`,
      file: "shader_prism_field.js",
      list: ["shader_prism_field.js"],
      loadModule
    });
    if (!isGpuAnimationModule(recovered.mod)) return false;
    modules[layerKey].anim = recovered.mod;
    state[layerKey].animFile = "shader_prism_field.js";
    return true;
  };
  if (!isGpuAnimationModule(modules.l1.anim)) await fallbackAnim("l1");
  if (!isGpuAnimationModule(modules.l2.anim)) await fallbackAnim("l2");

  try {
    globalThis.__ledModuleRecovery = {
      l1Anim: state.l1.animFile,
      l1Palette: state.l1.paletteFile,
      l2Anim: state.l2.animFile,
      l2Palette: state.l2.paletteFile,
      hasGpu: Boolean(isGpuAnimationModule(modules.l1.anim) && isGpuAnimationModule(modules.l2.anim)),
      ok: Boolean(isGpuAnimationModule(modules.l1.anim) && modules.l1.palette && isGpuAnimationModule(modules.l2.anim) && modules.l2.palette),
      updatedAt: performance.now()
    };
  } catch {
    // diagnostics only
  }

  if (typeof rememberShaderModuleWarmup === "function") {
    rememberShaderModuleWarmup("l1", "l1_anims", lists?.l1Anims || [], state.l1.animFile);
    rememberShaderModuleWarmup("l2", "l2_anims", lists?.l2Anims || [], state.l2.animFile);
  }

  // The startup loading phase owns shader compilation. Do not enqueue a second
  // scene compile 80 ms after READY; that delayed job was the source of the
  // "few frames, then 20-second freeze" on larger shader catalogs.

  return {
    ok: Boolean(isGpuAnimationModule(modules.l1.anim) && modules.l1.palette && isGpuAnimationModule(modules.l2.anim) && modules.l2.palette),
    recovered: Boolean(l1Anim.file !== requestedFiles.l1Anim
      || l1Palette.file !== requestedFiles.l1Palette
      || l2Anim.file !== requestedFiles.l2Anim
      || l2Palette.file !== requestedFiles.l2Palette)
  };
}
