import assert from "node:assert/strict";
import { runStartupSequence } from "../public/runtime/startup_sequence.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const source = readFileSync(join(root, "public", "runtime", "render_pipeline.js"), "utf8");
const fpsSource = readFileSync(join(root, "public", "runtime", "fps_governor.js"), "utf8");
const appSource = readFileSync(join(root, "public", "app.js"), "utf8");
const governorSource = readFileSync(join(root, "public", "runtime", "fps_governor.js"), "utf8");
const serverProfileSource = readFileSync(join(root, "src", "server", "runtime_profile.js"), "utf8");
const stateSource = readFileSync(join(root, "public", "state.js"), "utf8");
const outputPipelineSource = readFileSync(join(root, "public", "runtime", "output_pipeline.js"), "utf8");


const failures = [];

function expect(pattern, note) {
  if (!pattern.test(source)) failures.push(note);
}

function reject(pattern, note) {
  if (pattern.test(source)) failures.push(note);
}

expect(/const capFps = livePreviewFpsCap\(60\);/, "visible preview should use the Settings main preview FPS");
expect(/const shaderLedFrame = documentRef\?\.body\?\.dataset\?\.shaderPreviewSize === "led";/, "shader LED frame mode should be explicit");
expect(/const shaderCap = shaderLedFrame \? \(1000 \/ Math\.max\(1, previewFrameMs\)\) : 120;/, "shader LED frame should follow the main preview FPS");
expect(/const gpuScene = !shaderLedFrame && now >= getForceCpuPreviewUntil\(\) \? createPreviewGpuScene\(\) : null;/, "shader LED frame should bypass the full-resolution shader scene");
reject(/const shaderCapDuringOutput = outputPriorityPreviewActive\(\) \? 15 : 120;/, "legacy shader output cap must be removed");
expect(/const shellRawPreviewFps = readStoredLayerPreviewFps\(outputPriorityPreviewActive\(\) \? 8 : 60\);/, "raw layer preview should use the Settings 60 FPS default");
expect(/const previewMode = String\(getPreviewMode\?\.\(\) \|\| ""\)\.toLowerCase\(\);/, "preview cadence should inspect the active mode");
expect(/if \(previewMode === "shader"\)/, "shader preview should not inherit the low live-output monitor cap");
expect(/const shaderFps = Number\(getShaderPreviewFps\?\.\(\) \|\| 60\);/, "shader cadence should use the configured shader FPS");
expect(/setRenderTime\(getVisualTime\(\)\);/, "shader draws should refresh animation time independently of the CPU monitor frame");
expect(/Math\.min\(60, Math\.round\(stored\)\)/, "main Performance preview should allow the configured 60 FPS");
expect(/const safeFps = Math\.max\(1, Math\.min\(60, Math\.round\(Number\.isFinite\(fps\) \? fps : 4\)\)\);/, "shell canvas monitor should allow the configured 60 FPS");
expect(/group: 'render-preview', liveFactor: 1, hiddenFactor: 4/, "visible preview timer must not be slowed during live output");
expect(/windowRef\.dispatchEvent\(new CustomEvent\("led-preview-frame"/, "topbar should receive local preview frame telemetry");
expect(/windowRef\.requestAnimationFrame\(waitForPaint\)/, "visible preview should follow the browser paint clock");
expect(/windowRef\.__ledPreviewProjectionActive === true/, "detached preview should escape occluded-window RAF throttling without per-frame key allocation");
if (!/return detachedVisible \|\| !shellViewOnly \|\| shellViewActivity\.active !== false;/.test(source)
  && !/function isShellViewActive\(\)[\s\S]{0,520}return true;/.test(source)) {
  failures.push("detached preview should remain an active render consumer after shell navigation");
}
expect(/markNow - lastPreviewConsumerMarkAt < 250/,
  "preview consumer diagnostics should not allocate at frame cadence");
expect(/getAuthoritativeFramePacket\(\{ trackConsumer: false \}\)/,
  "preview should peek at the authoritative frame without mutating output diagnostics");
expect(/led-preview-monitor-frame/,
  "Pixel Big should consume the output-owned frame instead of composing a duplicate");
expect(/windowRef\.__ledPreviewProjectionTick = onDetachedProjectionTick/, "detached preview should expose the visible popup vsync clock hook");
expect(/if \(detachedProjectionClockActive\(\)\) \{[\s\S]*armBackgroundDrawWorker\(delay\);[\s\S]*return;/,
  "detached Pixel Big should use the Worker clock instead of a potentially capped popup RAF");
expect(/const period = Math\.max\(1, Number\(data\.period\) \|\| \(1000 \/ 60\)\);[\s\S]{0,800}timer = setTimeout\(tick,/,
  "detached Pixel Big should keep a deadline-aware Worker clock without flooding the main thread");
expect(/function renderDeadlineLeadMs\(\)[\s\S]{0,500}return detachedProjectionClockActive\(\) \? 4 : 1;/,
  "detached Pixel Big should absorb the Worker timer quantum instead of dropping an otherwise due frame");
expect(/backgroundDrawWorkerPulseActive && !detachedProjectionClockActive\(\)[\s\S]{0,180}stopBackgroundDrawWorker\(\)/,
  "closing Pixel Big should stop its Worker pulse and restore normal scheduling");
const previewWindowSource = readFileSync(join(root, "public", "runtime", "preview_window.js"), "utf8");
if (!/canvas\.captureStream\(0\)/.test(previewWindowSource)
  || !/owner\.addEventListener\('led-preview-frame', onSourceFrame\)/.test(previewWindowSource)
  || !/for \(const track of captureTracks\) track\.requestFrame\(\);/.test(previewWindowSource)) {
  failures.push("detached preview should request one capture frame after each completed source frame");
}
if (!/id === 'ledCanvas'[\s\S]{0,900}body\.append\(canvas\)/.test(previewWindowSource)
  || !/directCanvasProjection[\s\S]{0,700}parent\.insertBefore\(canvas, nextSibling\)/.test(previewWindowSource)) {
  failures.push("Pixel Big should use a reversible direct-canvas projection without captureStream");
}
if (!/owner\.getComputedStyle\(canvas\)/.test(previewWindowSource)
  || !/filter:' \+ filter/.test(previewWindowSource)) {
  failures.push("direct Pixel Big should preserve the embedded Preview Brightness filter");
}
if (!/leddj\.previewWindowGeometry\.v1/.test(previewWindowSource)
  || !/popup\.screenX/.test(previewWindowSource)
  || !/popup\.outerWidth/.test(previewWindowSource)
  || !/popupFeatures\.push\(`left=\$\{geometry\.left\}`/.test(previewWindowSource)
  || !/popup\.document\?\.fullscreenElement/.test(previewWindowSource)) {
  failures.push("detached preview should persist normal window position and size across restarts");
}
const previewResizeSource = readFileSync(join(root, "public", "runtime", "app_preview_canvas_resize.js"), "utf8");
if (!/directPixelProjection[\s\S]{0,180}renderCellSize = directPixelProjection \? 1 : cellSize/.test(previewResizeSource)) {
  failures.push("direct Pixel Big should keep its backing canvas at matrix resolution");
}
expect(/budilight-preview-fps-changed/, "preview settings changes should invalidate the runtime cache");
expect(/if \(!shaderDrawn\) drawShaderPreview\(frame, null\);/, "DUAL preview should upload a CPU fallback only when the GPU shader draw is unavailable");
expect(/new windowRef\.BroadcastChannel\("budilight-settings"\)/, "preview settings should sync across shell iframes");
if (!/PREVIEW_DEFAULTS_60_MIGRATION_KEY = 'led-preview-defaults-60-v2'/.test(appSource)
  || !/settings\.previewFps = 60/.test(appSource)) {
  failures.push("Performance boot should migrate historical preview limits to 60 FPS once");
}
if (!/constrained \? Number\(runtimeProfile\.previewFps \|\| 24\) : 60/.test(governorSource)
  || !/previewFps: raspi \? 16 : 60/.test(serverProfileSource)
  || !/shaderPreviewFps: raspi \? 10 : 60/.test(serverProfileSource)) {
  failures.push("NORMAL-PC runtime and governor defaults should request 60 FPS");
}
if (/settings\.previewFps = (?:30|20)/.test(stateSource)
  || /settings\.shaderPreviewFps = (?:30|24|20)/.test(stateSource)
  || /getTargetFps\?\.\(\) \|\| 30/.test(outputPipelineSource)) {
  failures.push("state recovery and output scheduler must not silently fall back to 20/24/30 FPS");
}
expect(/legacy safety profile value \(historically 6 FPS\)/, "legacy 6 FPS profile must not override visible preview cadence");
if (!/return cap;/.test(fpsSource)) {
  failures.push("preview FPS must not be capped by transport/output FPS");
}
expect(/const quietShellMount = false;/, "startup must not suppress the first visible shell frame");
expect(/function initialShellViewActive37CF\(\)/, "shell startup should recover active state from the visible iframe");
expect(/active: initialShellViewActive37CF\(\),/, "visible Performance iframe should start active even if the shell message races");
if (!/function scheduleNextDraw\(now = performance\.now\(\), force = false\)/.test(appSource)
  || !/renderPipeline\?\.scheduleNextDraw\(now, force\);/.test(appSource)) {
  failures.push("startup and visibility refreshes should forward the forced preview restart");
}
const noop = () => {};
for (const saved of ['stage', 'pixel', 'shader', 'debug', 'invalid', undefined]) {
  const state = {};
  const firstDraw = new Error('first preview drawn');
  await assert.rejects(runStartupSequence({
    state, startupStep: noop, initShaderInspectorToggle: noop, initPreviewCollapseToggle: noop,
    restoreLocalState() { state.previewMode = saved; state.shaderPreviewMode = 'led'; },
    setPreferLocalStateOnBoot: noop, restoreTransitionSettings: noop, ensureBeatClock: noop,
    syncControls: noop, resizePreviewCanvas: noop,
    renderPipeline: { draw() {
      assert.equal(state.previewMode, saved === 'invalid' || saved === undefined ? 'pixel' : saved);
      assert.equal(state.shaderPreviewMode, 'led');
      throw firstDraw;
    } }
  }), error => error === firstDraw);
}
if (!/scheduleNextDraw\(activeAt, true\);/.test(source)) {
  failures.push("activating the Performance shell view should force an immediate preview draw");
}
const startupSource = readFileSync(join(root, "public", "runtime", "startup_sequence.js"), "utf8");
if (/if \(!SHELL_VIEW_ONLY\) initBackgroundDrawWorker\(\);/.test(startupSource)
  || !/renderPipeline\?\.draw\?\.\(performance\.now\(\)\);[\s\S]{0,240}initBackgroundDrawWorker\(\);/.test(startupSource)) {
  failures.push("shell startup should initialize the detached-preview worker clock");
}

if (failures.length) {
  console.error("Preview FPS contract failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("Preview FPS contract passed.");
