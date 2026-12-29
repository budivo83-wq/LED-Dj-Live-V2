import { getAudioReactiveDiagnostics } from './audio_reactive_state.js';
import { AUDIO_ROUTER_CURVES, AUDIO_ROUTER_LAYERS, AUDIO_ROUTER_MODES, AUDIO_ROUTER_PRESETS, AUDIO_ROUTER_SOURCES, AUDIO_ROUTER_TARGETS, getAudioRouterPresetRoutes, getDefaultAudioRouterRoutes, getAudioRouterConfig, getAudioRouterPerformanceTargets, listAudioRouterProfiles, loadAudioRouterProfile, normalizeAudioRouterRoute, saveAudioRouterConfig, saveAudioRouterProfile } from './audio_router.js';

const CONTINUOUS = [
  ['bass', 'Bass'], ['mid', 'Mid'], ['treble', 'Treble'],
  ['energy', 'Energy'], ['groove', 'Groove']
];
const EVENTS = [
  ['kick', 'Kick'], ['snare', 'Snare'], ['hihat', 'Hi-hat'],
  ['impact', 'Impact'], ['drop', 'Drop']
];

const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));
const pct = value => `${Math.round(clamp01(value) * 100)}%`;
const fmt = value => Number.isFinite(Number(value)) ? Number(value).toFixed(2) : '—';

function bar(value) {
  const amount = Math.round(clamp01(value) * 100);
  return `<span class="audio-control-bar"><i style="width:${amount}%"></i></span>`;
}

function metricRow(key, label, diagnostics) {
  const raw = diagnostics.raw?.[key] ?? 0;
  const normalized = diagnostics.normalized?.[key] ?? 0;
  const smoothed = diagnostics.state?.[key] ?? diagnostics.smoothed?.[key] ?? 0;
  return `<div class="audio-control-metric" data-audio-metric="${key}">
    <span class="audio-control-label">${label}</span>
    ${bar(smoothed)}
    <output>${fmt(smoothed)}</output>
    <small>raw ${fmt(raw)} · norm ${fmt(normalized)} · smooth ${fmt(smoothed)}</small>
  </div>`;
}

function statusClass(status) {
  return String(status || 'NO SOURCE').toLowerCase().replace(/\s+/g, '-');
}

const optionHtml = (items, selected) => items.map(([value, label]) => `<option value="${value}"${value === selected ? ' selected' : ''}>${label}</option>`).join('');
const routerLabel = (items, key) => items.find(([value]) => value === key)?.[1] || key;
const previewCurve = (value, curve) => curve === 'smoothstep' ? value * value * (3 - 2 * value) : curve === 'exponential' ? value ** 2 : curve === 'logarithmic' ? Math.sqrt(value) : curve === 'pulse' ? (value > .5 ? 1 : 0) : value;
const percentile = (values, ratio) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * ratio)))] || 0;
};
const routeEventSource = new Set(['kick', 'snare', 'hihat', 'clap', 'tom', 'onset', 'impact', 'drop', 'beatPulse', 'downbeat']);
function learnRouteResponse(route, samples) {
  const values = samples.filter(value => Number.isFinite(value)).map(clamp01);
  if (!route || values.length < 4) return false;
  const low = percentile(values, .1);
  const q25 = percentile(values, .25);
  const high = percentile(values, .9);
  const span = Math.max(.05, high - low);
  const event = routeEventSource.has(route.source);
  // Tune only response parameters. source and target are intentionally never
  // read from the candidate list and are therefore never replaced by LEARN.
  route.threshold = Number(Math.min(.8, Math.max(0, low + span * .12)).toFixed(2));
  route.min = Number(Math.max(0, Math.min(.35, q25 * .25)).toFixed(2));
  route.max = Number(Math.max(route.min + .1, Math.min(1, high + span * .25)).toFixed(2));
  route.amount = Number(Math.max(.25, Math.min(3, .72 / span)).toFixed(2));
  route.curve = event ? 'pulse' : (span < .18 ? 'exponential' : 'smoothstep');
  route.attackMs = event ? 0 : 45;
  route.releaseMs = event ? 180 : 260;
  return true;
}
const curveSvg = route => { const points = Array.from({ length: 9 }, (_, index) => { const input = index / 8; const gated = input <= Number(route.threshold || 0) ? 0 : (input - Number(route.threshold || 0)) / Math.max(.001, 1 - Number(route.threshold || 0)); const output = Number(route.min || 0) + (Number(route.max ?? 1) - Number(route.min || 0)) * previewCurve(gated, route.curve); return `${(input * 64).toFixed(1)},${(22 - output * 20).toFixed(1)}`; }).join(' '); return `<svg class="audio-router-curve-preview" viewBox="0 0 64 22" aria-label="Response curve"><polyline points="${points}"></polyline></svg>`; };
const routerRowsHtml = (routes, globalSmoothing = .55) => routes.map((route, index) => `<div class="audio-router-row" draggable="true" data-router-index="${index}">
  <input class="audio-router-enabled" type="checkbox" ${route.enabled !== false ? 'checked' : ''} aria-label="Enable route">
  <select class="audio-router-layer" aria-label="Shader layer">${optionHtml(AUDIO_ROUTER_LAYERS, route.layer || 'both')}</select>
  <select class="audio-router-source" aria-label="Audio source">${optionHtml(AUDIO_ROUTER_SOURCES, route.source)}</select>
  <span class="audio-router-arrow">→</span>
  <select class="audio-router-target" aria-label="Performance target">${optionHtml(AUDIO_ROUTER_TARGETS, route.target)}</select>
  <select class="audio-router-mode" aria-label="Modulation mode">${optionHtml(AUDIO_ROUTER_MODES, route.mode)}</select>
  <label class="audio-router-amount">amt <input class="audio-router-amount-input" type="range" min="0" max="3" step="0.01" value="${route.amount}" aria-label="Route amount"><input class="audio-router-number-input audio-router-amount-value" type="number" min="0" max="3" step="0.01" value="${Number(route.amount).toFixed(2)}" aria-label="Route amount exact"></label>
  <button class="audio-router-remove" type="button" aria-label="Remove route">×</button>
  <div class="audio-router-details audio-router-detail">
    <label class="audio-router-amount audio-router-gate">gate <input class="audio-router-threshold-input" type="range" min="0" max="1" step="0.01" value="${route.threshold || 0}" aria-label="Route gate"><input class="audio-router-number-input audio-router-threshold-value" type="number" min="0" max="1" step="0.01" value="${Number(route.threshold || 0).toFixed(2)}" aria-label="Route gate exact"></label>
    <label class="audio-router-amount audio-router-min">min <input class="audio-router-min-input" type="range" min="0" max="1" step="0.01" value="${route.min}" aria-label="Route minimum"><input class="audio-router-number-input audio-router-min-value" type="number" min="0" max="1" step="0.01" value="${Number(route.min).toFixed(2)}" aria-label="Route minimum exact"></label>
    <label class="audio-router-amount audio-router-max">max <input class="audio-router-max-input" type="range" min="0" max="1" step="0.01" value="${route.max}" aria-label="Route maximum"><input class="audio-router-number-input audio-router-max-value" type="number" min="0" max="1" step="0.01" value="${Number(route.max).toFixed(2)}" aria-label="Route maximum exact"></label>
    <label class="audio-router-time audio-router-attack">A <input class="audio-router-attack-input" type="number" min="0" max="2000" step="10" value="${route.attackMs || 0}"></label>
    <label class="audio-router-time audio-router-release">R <input class="audio-router-release-input" type="number" min="0" max="4000" step="10" value="${route.releaseMs || 0}"></label>
    <label class="audio-router-amount audio-router-route-smoothing">smooth <input class="audio-router-smoothing-input" type="range" min="0" max="1" step="0.01" value="${route.smoothing == null ? globalSmoothing : route.smoothing}" aria-label="Route smoothing"><input class="audio-router-number-input audio-router-smoothing-value" type="number" min="0" max="1" step="0.01" value="${Number(route.smoothing == null ? globalSmoothing : route.smoothing).toFixed(2)}" aria-label="Route smoothing exact"></label>
    <label class="audio-router-amount audio-router-limiter">limit <input class="audio-router-limiter-input" type="range" min="0.05" max="3" step="0.01" value="${route.limiter ?? 1}" aria-label="Route contribution limiter"><input class="audio-router-number-input audio-router-limiter-value" type="number" min="0.05" max="3" step="0.01" value="${Number(route.limiter ?? 1).toFixed(2)}" aria-label="Route contribution limiter exact"></label>
    <select class="audio-router-curve" aria-label="Response curve">${optionHtml(AUDIO_ROUTER_CURVES, route.curve)}</select>
    ${curveSvg(route).replace('audio-router-curve-preview', 'audio-router-curve-preview')}
    <button class="audio-router-route-toggle audio-router-invert ${route.invert === true ? 'active' : ''}" type="button" aria-pressed="${route.invert === true}" title="Invert audio input">INV</button>
    <button class="audio-router-route-toggle audio-router-bipolar ${route.bipolar === true ? 'active' : ''}" type="button" aria-pressed="${route.bipolar === true}" title="Use bipolar parameter control">BI</button>
    <button class="audio-router-route-toggle audio-router-solo ${route.solo === true ? 'active' : ''}" type="button" aria-pressed="${route.solo === true}" title="Use only SOLO routes">SOLO</button>
    <button class="audio-router-route-toggle audio-router-mute ${route.muted === true ? 'active' : ''}" type="button" aria-pressed="${route.muted === true}" title="Mute this route">MUTE</button>
    <button class="audio-router-route-action audio-router-copy" type="button" title="Copy route">COPY</button>
    <button class="audio-router-route-action audio-router-paste" type="button" title="Paste copied route">PASTE</button>
    <button class="audio-router-route-action audio-router-reset" type="button" title="Reset route">RESET</button>
    <output class="audio-router-live" aria-label="Live route input and output">in — → out —</output>
    <button class="audio-router-learn" type="button" title="Tune response only; source and target stay unchanged">LEARN</button>
  </div>
</div>`).join('');
const routerMatrixHtml = routes => { const targets = AUDIO_ROUTER_TARGETS.map(([key]) => key); const pairs = [...new Map(routes.filter(route => route.enabled !== false).map(route => [`${route.layer || 'both'}|${route.source}`, { layer: route.layer || 'both', source: route.source }])).values()]; const rows = pairs.map(({ layer, source }) => `<tr><th>${routerLabel(AUDIO_ROUTER_LAYERS, layer)}</th><th>${routerLabel(AUDIO_ROUTER_SOURCES, source)}</th>${targets.map(target => { const matches = routes.filter(item => item.enabled !== false && (item.layer || 'both') === layer && item.source === source && item.target === target); return `<td>${matches.length ? matches.reduce((sum, item) => sum + Number(item.amount || 0), 0).toFixed(2) : '—'}</td>`; }).join('')}</tr>`).join(''); return `<table class="audio-router-matrix"><thead><tr><th>LAYER</th><th>SOURCE</th>${targets.map(target => `<th>${routerLabel(AUDIO_ROUTER_TARGETS, target)}</th>`).join('')}</tr></thead><tbody>${rows || '<tr><td colspan="7">No active routes</td></tr>'}</tbody></table>`; };

export function initAudioControlPlane(options = {}) {
  const mount = options.mount || document.getElementById('audioReactivePanelMount');
  if (!mount) return () => {};
  if (!document.getElementById('audioControlPlaneStyles')) {
    const style = document.createElement('style');
    style.id = 'audioControlPlaneStyles';
    style.textContent = `.audio-control-plane{display:grid;gap:10px;padding:12px;color:#dff;background:linear-gradient(135deg,rgba(0,255,210,.08),rgba(0,0,0,.2));font:11px/1.3 system-ui,sans-serif}.audio-control-head,.audio-control-overview,.audio-control-clock,.audio-control-settings{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}.audio-control-head strong{display:block;letter-spacing:.08em}.audio-control-head small,.audio-control-metric small,.audio-control-note{color:rgba(220,255,250,.62);font-size:10px}.audio-control-settings{justify-content:flex-start;border-block:1px solid rgba(255,255,255,.1);padding-block:7px;color:rgba(220,255,250,.7)}.audio-control-settings label{display:flex;gap:4px;align-items:center}.audio-control-settings select{background:#102329;color:#eff;border:1px solid rgba(127,255,226,.25);border-radius:4px;padding:3px}.audio-control-status{border:1px solid currentColor;border-radius:999px;padding:3px 8px;font-size:10px;letter-spacing:.06em}.audio-control-status.connected{color:#5dffb0}.audio-control-status.waiting{color:#ffd36b}.audio-control-status.stale,.audio-control-status.error{color:#ff7f8e}.audio-control-status.off,.audio-control-status.no-source{color:#aab8c0}.audio-control-overview span,.audio-control-clock span{color:rgba(220,255,250,.62)}.audio-control-overview b,.audio-control-clock b{display:block;color:#eff;font-size:12px}.audio-control-group{display:grid;gap:5px}.audio-control-group h5{margin:0;color:#7fffe2;font-size:10px;letter-spacing:.12em}.audio-control-metric{display:grid;grid-template-columns:58px 1fr 34px;gap:6px;align-items:center}.audio-control-label{color:#eafffb}.audio-control-metric output{text-align:right;color:#fff}.audio-control-metric small{grid-column:2 / -1}.audio-control-bar{height:5px;background:rgba(255,255,255,.1);border-radius:8px;overflow:hidden}.audio-control-bar i{display:block;height:100%;background:linear-gradient(90deg,#00bfa8,#7fffe2);border-radius:8px}.audio-control-trace{display:grid;gap:5px}.audio-control-trace-card{display:grid;gap:3px;border:1px solid rgba(127,255,226,.14);border-radius:6px;padding:6px;background:rgba(0,0,0,.14)}.audio-control-trace-card b{color:#fff}.audio-control-trace-card span{color:rgba(220,255,250,.7);font-size:10px}.audio-control-note{border-top:1px solid rgba(255,255,255,.1);padding-top:7px}`;
    document.head.append(style);
  }
  mount.innerHTML = `<div class="audio-control-plane">
    <div class="audio-control-head">
      <div><strong>AUDIO REACTIVE</strong><small id="audioControlSummary">monitoring bridge</small></div>
      <div class="audio-control-head-actions"><span id="audioControlStatus" class="audio-control-status no-source">NO SOURCE</span><button id="audioControlCollapse" class="audio-control-collapse" type="button" aria-expanded="true" aria-label="Toggle Audio Reactive panel">▲</button></div>
    </div>
    <div class="audio-router-group"><div class="audio-router-title"><h5>AUDIO ROUTER</h5><span id="audioRouterSoloStatus" class="audio-router-solo-status">ALL ROUTES</span><select id="audioRouterPreset" aria-label="Audio router preset">${Object.entries(AUDIO_ROUTER_PRESETS).map(([key, item]) => `<option value="${key}">${item.label}</option>`).join('')}<option value="custom">Custom profiles</option></select><label><input id="audioRouterActive" type="checkbox"> ENABLE</label><label>gate <input id="audioRouterInputGate" type="range" min="0" max="0.8" step="0.01" value="0"><output id="audioRouterInputGateValue">0.00</output></label><label>gain <input id="audioRouterInputGain" type="range" min="0" max="3" step="0.01" value="1"><output id="audioRouterInputGainValue">1.00</output></label><label>smooth <input id="audioRouterSmoothing" type="range" min="0" max="1" step="0.01" value="0.55"><output id="audioRouterSmoothingValue">0.55</output></label><label>floor <input id="audioRouterNoiseFloor" type="range" min="0" max="0.5" step="0.01" value="0"><output id="audioRouterNoiseFloorValue">0.00</output></label><label>hyst <input id="audioRouterHysteresis" type="range" min="0" max="0.3" step="0.01" value="0"><output id="audioRouterHysteresisValue">0.00</output></label><label>hold <input id="audioRouterTransientHold" type="range" min="0" max="1500" step="10" value="0"><output id="audioRouterTransientHoldValue">0ms</output></label><label>limit <input id="audioRouterGlobalLimiter" type="range" min="0.05" max="3" step="0.01" value="1"><output id="audioRouterGlobalLimiterValue">1.00</output></label><button id="audioRouterSoloOff" type="button">SOLO ALL OFF</button><button id="audioRouterMuteOff" type="button">MUTE ALL OFF</button><button id="audioRouterCalibrate" type="button">AUTO CALIBRATE</button><button id="audioRouterDetails" type="button">DETAILS</button><button id="audioRouterAdd" type="button">+ ROUTE</button><button id="audioRouterFourParam" type="button" title="Replace shader routes with the four programmable P1–P4 routes">4 PARAM PATCH</button><button id="audioRouterReset" type="button">SAFE RESET</button></div><div class="audio-router-saved"><select id="audioRouterSavedProfile" aria-label="Saved audio router profile"><option value="">Saved profiles</option></select><input id="audioRouterProfileName" type="text" maxlength="40" placeholder="Profile name"><button id="audioRouterSaveProfile" type="button">SAVE</button></div><div id="audioRouterPreview" class="audio-router-preview">Waiting for audio signal…</div><div id="audioRouterMatrix"></div><div id="audioRouterRows"></div><small class="audio-control-note">Floor potlačí šum, hyst zabraňuje překmitům, hold podrží transient a limit chrání před přebuzením.</small></div>
    <div class="audio-control-overview">
      <span>Source <b id="audioControlSource">—</b></span>
      <span>Rate <b id="audioControlRate">—</b></span>
      <span>Age <b id="audioControlAge">—</b></span>
      <span>BPM <b id="audioControlBpm">—</b></span>
      <span>Confidence <b id="audioControlConfidence">—</b></span>
      <span>Profile <b id="audioControlProfile">—</b></span>
    </div>
    <div class="audio-control-group"><h5>CONTINUOUS</h5><div id="audioControlContinuous"></div></div>
    <div class="audio-control-group"><h5>EVENTS</h5><div id="audioControlEvents"></div></div>
    <div class="audio-control-clock">
      <span>Beat <b id="audioControlBeat">—</b></span>
      <span>Bar <b id="audioControlBar">—</b></span>
      <span>Downbeat <b id="audioControlDownbeat">—</b></span>
      <span>Messages <b id="audioControlMessages">0</b></span>
    </div>
    <div class="audio-control-group"><h5>PERFORMANCE CONTRIBUTION</h5><div id="audioControlContribution" class="audio-control-note">Waiting for GPU scene diagnostics.</div></div>
    <div class="audio-control-group"><h5>LIVE MODULATION TRACE</h5><div id="audioControlTrace" class="audio-control-trace"></div></div>
  </div>`;

  const $ = id => mount.querySelector(`#${id}`);
  const panel = mount.closest('#audioReactivePanel');
  let routerConfig = getAudioRouterConfig();
  const routerRows = $('audioRouterRows');
  const routerMatrix = $('audioRouterMatrix');
  const routerActive = $('audioRouterActive');
  const routerPreset = $('audioRouterPreset');
  const routerInputGate = $('audioRouterInputGate');
  const routerInputGain = $('audioRouterInputGain');
  const routerSmoothing = $('audioRouterSmoothing');
  const routerNoiseFloor = $('audioRouterNoiseFloor');
  const routerHysteresis = $('audioRouterHysteresis');
  const routerTransientHold = $('audioRouterTransientHold');
  const routerGlobalLimiter = $('audioRouterGlobalLimiter');
  const routerSoloStatus = $('audioRouterSoloStatus');
  const routerSoloOff = $('audioRouterSoloOff');
  const routerMuteOff = $('audioRouterMuteOff');
  const routerCalibrate = $('audioRouterCalibrate');
  const routerDetails = $('audioRouterDetails');
  const routerFourParam = $('audioRouterFourParam');
  const routerGroup = routerRows.closest('.audio-router-group');
  let routerDetailsOpen = true;
  try { routerDetailsOpen = localStorage.getItem('leddj.audioRouter.details.v1') !== '0'; } catch {}
  const setRouterDetails = open => { routerDetailsOpen = open; routerGroup.classList.toggle('details-open', open); routerDetails.textContent = open ? 'COMPACT' : 'DETAILS'; try { localStorage.setItem('leddj.audioRouter.details.v1', open ? '1' : '0'); } catch {} };
  setRouterDetails(routerDetailsOpen);
  const routerPreview = $('audioRouterPreview');
  let lastRouterPreviewText = '';
  const savedProfile = $('audioRouterSavedProfile');
  const refreshSavedProfiles = () => { savedProfile.innerHTML = '<option value="">Saved profiles</option>' + listAudioRouterProfiles().map(name => `<option value="${name}">${name}</option>`).join(''); };
  routerActive.checked = routerConfig.active;
  routerPreset.value = routerConfig.preset || 'custom';
  routerInputGate.value = routerConfig.inputGate;
  routerInputGain.value = routerConfig.inputGain;
  routerSmoothing.value = routerConfig.smoothing;
  $('audioRouterInputGateValue').textContent = Number(routerConfig.inputGate).toFixed(2);
  $('audioRouterInputGainValue').textContent = Number(routerConfig.inputGain).toFixed(2);
  $('audioRouterSmoothingValue').textContent = Number(routerConfig.smoothing).toFixed(2);
  const renderRouter = () => { routerInputGate.value = routerConfig.inputGate; routerInputGain.value = routerConfig.inputGain; routerSmoothing.value = routerConfig.smoothing; routerNoiseFloor.value = routerConfig.noiseFloor; routerHysteresis.value = routerConfig.hysteresis; routerTransientHold.value = routerConfig.transientHoldMs; routerGlobalLimiter.value = routerConfig.globalLimiter; $('audioRouterInputGateValue').textContent = Number(routerConfig.inputGate).toFixed(2); $('audioRouterInputGainValue').textContent = Number(routerConfig.inputGain).toFixed(2); $('audioRouterSmoothingValue').textContent = Number(routerConfig.smoothing).toFixed(2); $('audioRouterNoiseFloorValue').textContent = Number(routerConfig.noiseFloor).toFixed(2); $('audioRouterHysteresisValue').textContent = Number(routerConfig.hysteresis).toFixed(2); $('audioRouterTransientHoldValue').textContent = `${Math.round(routerConfig.transientHoldMs)}ms`; $('audioRouterGlobalLimiterValue').textContent = Number(routerConfig.globalLimiter).toFixed(2); const soloCount = routerConfig.routes.filter(route => route.solo === true && route.muted !== true && route.enabled !== false).length; routerSoloStatus.textContent = soloCount ? `SOLO ${soloCount}` : 'ALL ROUTES'; routerSoloStatus.classList.toggle('active', soloCount > 0); routerRows.innerHTML = routerRowsHtml(routerConfig.routes, routerConfig.smoothing); routerMatrix.innerHTML = routerMatrixHtml(routerConfig.routes); };
  const persistRouter = (active = routerConfig.active, mode = 'custom') => { routerConfig = saveAudioRouterConfig({ active, mode, preset: mode === 'preset' ? routerPreset.value : 'custom', inputGate: routerConfig.inputGate, inputGain: routerConfig.inputGain, smoothing: routerConfig.smoothing, noiseFloor: routerConfig.noiseFloor, sourceSensitivity: routerConfig.sourceSensitivity, transientHoldMs: routerConfig.transientHoldMs, hysteresis: routerConfig.hysteresis, globalLimiter: routerConfig.globalLimiter, routes: routerConfig.routes }); routerActive.checked = routerConfig.active; };
  const renderRouterPreview = (diagnostics) => {
    const audio = diagnostics?.state || diagnostics?.normalized || {};
    const active = routerConfig.routes.filter(route => route.enabled !== false);
    const dominant = AUDIO_ROUTER_SOURCES.map(([source, label]) => ({ source, label, value: Number(audio[source]) || 0 })).sort((a, b) => b.value - a.value)[0];
    const routed = globalThis.leddjAudioRouterTargets || {};
    const targetSummary = ['l1Level', 'l2Level', 'crossfader', 'stepDensity'].filter(key => routed[key] != null).map(key => `${key} ${Number(routed[key]).toFixed(2)}`).join(' · ');
    // Prefer the authoritative render-frame trace so the compact preview
    // shows gate, smoothing, mode and final value—not a simplified curve
    // approximation that could disagree with the GPU output.
    const trace = globalThis.leddjAudioPerformanceFrame?.routeTrace || [];
    const routeSummary = (trace.length ? trace : active.map(route => ({ ...route, input: Number(audio[route.source]) || 0, contribution: previewCurve(Number(audio[route.source]) || 0, route.curve) * Number(route.amount || 0), final: 0 })))
      .slice(0, 4)
      .map(item => `${routerLabel(AUDIO_ROUTER_SOURCES, item.source)} → ${routerLabel(AUDIO_ROUTER_TARGETS, item.target)} ${item.contribution >= 0 ? '+' : ''}${Number(item.contribution || 0).toFixed(2)}`)
      .join(' · ');
    const previewText = `${routeSummary || 'No active routes'} | DOM ${dominant?.label || '—'} ${Number(dominant?.value || 0).toFixed(2)} | ${active.length} routes${targetSummary ? ` | ${targetSummary}` : ''}`;
    if (previewText !== lastRouterPreviewText) {
      routerPreview.textContent = previewText;
      lastRouterPreviewText = previewText;
    }
  };
  renderRouter();
  refreshSavedProfiles();
  routerActive.addEventListener('change', () => persistRouter(routerActive.checked, routerConfig.mode));
  routerInputGate.addEventListener('input', () => { routerConfig.inputGate = Number(routerInputGate.value); $('audioRouterInputGateValue').textContent = routerConfig.inputGate.toFixed(2); persistRouter(routerActive.checked, routerConfig.mode); });
  routerInputGain.addEventListener('input', () => { routerConfig.inputGain = Number(routerInputGain.value); $('audioRouterInputGainValue').textContent = routerConfig.inputGain.toFixed(2); persistRouter(routerActive.checked, routerConfig.mode); });
  routerSmoothing.addEventListener('input', () => { routerConfig.smoothing = Number(routerSmoothing.value); $('audioRouterSmoothingValue').textContent = routerConfig.smoothing.toFixed(2); persistRouter(routerActive.checked, routerConfig.mode); });
  routerNoiseFloor.addEventListener('input', () => { routerConfig.noiseFloor = Number(routerNoiseFloor.value); $('audioRouterNoiseFloorValue').textContent = routerConfig.noiseFloor.toFixed(2); persistRouter(routerActive.checked, routerConfig.mode); });
  routerHysteresis.addEventListener('input', () => { routerConfig.hysteresis = Number(routerHysteresis.value); $('audioRouterHysteresisValue').textContent = routerConfig.hysteresis.toFixed(2); persistRouter(routerActive.checked, routerConfig.mode); });
  routerTransientHold.addEventListener('input', () => { routerConfig.transientHoldMs = Number(routerTransientHold.value); $('audioRouterTransientHoldValue').textContent = `${Math.round(routerConfig.transientHoldMs)}ms`; persistRouter(routerActive.checked, routerConfig.mode); });
  routerGlobalLimiter.addEventListener('input', () => { routerConfig.globalLimiter = Number(routerGlobalLimiter.value); $('audioRouterGlobalLimiterValue').textContent = routerConfig.globalLimiter.toFixed(2); persistRouter(routerActive.checked, routerConfig.mode); });
  routerSoloOff.addEventListener('click', () => { routerConfig.routes.forEach(route => { route.solo = false; }); persistRouter(routerActive.checked); renderRouter(); });
  routerMuteOff.addEventListener('click', () => { routerConfig.routes.forEach(route => { route.muted = false; }); persistRouter(routerActive.checked); renderRouter(); });
  let calibrationSamples = [];
  let calibrationActive = false;
  let learnRouteIndex = -1;
  let learnSamples = [];
  routerCalibrate.addEventListener('click', () => { calibrationSamples = []; calibrationActive = true; routerCalibrate.textContent = 'MEASURING…'; routerCalibrate.disabled = true; });
  routerDetails.addEventListener('click', () => setRouterDetails(!routerDetailsOpen));
  routerPreset.addEventListener('change', () => { if (routerPreset.value === 'custom') return; routerConfig = saveAudioRouterConfig({ active: routerActive.checked, mode: 'preset', preset: routerPreset.value, inputGate: routerConfig.inputGate, inputGain: routerConfig.inputGain, smoothing: routerConfig.smoothing, routes: getAudioRouterPresetRoutes(routerPreset.value) }); renderRouter(); });
  $('audioRouterAdd').addEventListener('click', () => { routerConfig.routes.push({ source: 'kick', target: 'shaderParam3', mode: 'pulse', amount: 0.4, min: 0, max: 1, curve: 'pulse', enabled: true }); routerPreset.value = 'custom'; persistRouter(routerActive.checked); renderRouter(); });
  routerFourParam.addEventListener('click', () => {
    const nonShaderRoutes = routerConfig.routes.filter(route => !/^shaderParam[0-3]$/.test(route.target));
    routerConfig = saveAudioRouterConfig({ active: true, mode: 'custom', preset: 'custom', inputGate: routerConfig.inputGate, inputGain: routerConfig.inputGain, smoothing: routerConfig.smoothing, routes: [...getDefaultAudioRouterRoutes(), ...nonShaderRoutes] });
    routerPreset.value = 'custom';
    routerActive.checked = true;
    renderRouter();
  });
  $('audioRouterReset').addEventListener('click', () => { routerConfig = saveAudioRouterConfig({ active: false, mode: 'preset', preset: 'minimal', smoothing: routerConfig.smoothing, routes: getAudioRouterPresetRoutes('minimal') }); routerPreset.value = 'minimal'; routerActive.checked = false; renderRouter(); });
  $('audioRouterSaveProfile').addEventListener('click', () => { const name = $('audioRouterProfileName').value.trim(); if (!saveAudioRouterProfile(name, routerConfig.routes)) return; refreshSavedProfiles(); savedProfile.value = name; });
  savedProfile.addEventListener('change', () => { const routes = loadAudioRouterProfile(savedProfile.value); if (!routes) return; routerConfig = saveAudioRouterConfig({ active: routerActive.checked, mode: 'custom', routes }); routerPreset.value = 'custom'; renderRouter(); });
  const routeFieldClasses = [
    ['audio-router-amount-input', 'audio-router-amount-value', 'amount'],
    ['audio-router-threshold-input', 'audio-router-threshold-value', 'threshold'],
    ['audio-router-min-input', 'audio-router-min-value', 'min'],
    ['audio-router-max-input', 'audio-router-max-value', 'max'],
    ['audio-router-smoothing-input', 'audio-router-smoothing-value', 'smoothing'],
    ['audio-router-limiter-input', 'audio-router-limiter-value', 'limiter']
  ];
  const syncRouteField = (row, field, value) => {
    const numeric = Math.max(field === 'limiter' ? .05 : 0, Math.min((field === 'amount' || field === 'limiter') ? 3 : 1, Number(value) || 0));
    const route = routerConfig.routes[Number(row.dataset.routerIndex)];
    if (!route) return;
    route[field] = numeric;
    if (field === 'min' && route.max < numeric) route.max = numeric;
    if (field === 'max' && route.min > numeric) route.min = numeric;
    const pair = routeFieldClasses.find(([, , key]) => key === field);
    if (pair) {
      row.querySelector(`.${pair[0]}`).value = numeric.toFixed(2);
      row.querySelector(`.${pair[1]}`).value = numeric.toFixed(2);
    }
    if (field === 'min' || field === 'max') {
      row.querySelector('.audio-router-min-input').value = Number(route.min).toFixed(2);
      row.querySelector('.audio-router-min-value').value = Number(route.min).toFixed(2);
      row.querySelector('.audio-router-max-input').value = Number(route.max).toFixed(2);
      row.querySelector('.audio-router-max-value').value = Number(route.max).toFixed(2);
    }
  };
  routerRows.addEventListener('input', event => {
    const row = event.target.closest('.audio-router-row');
    if (!row) return;
    const match = routeFieldClasses.find(([rangeClass, numberClass]) => event.target.classList.contains(rangeClass) || event.target.classList.contains(numberClass));
    if (!match) return;
    syncRouteField(row, match[2], event.target.value);
    routerPreset.value = 'custom';
    persistRouter(routerActive.checked);
  });
  routerRows.addEventListener('change', event => { const row = event.target.closest('.audio-router-row'); if (!row) return; const route = routerConfig.routes[Number(row.dataset.routerIndex)]; if (!route) return; if (event.target.classList.contains('audio-router-enabled')) route.enabled = event.target.checked; else if (event.target.matches('select')) route[['layer', 'source', 'target', 'mode', 'curve'].find(key => event.target.classList.contains('audio-router-' + key))] = event.target.value; else if (event.target.classList.contains('audio-router-attack-input')) route.attackMs = Number(event.target.value); else if (event.target.classList.contains('audio-router-release-input')) route.releaseMs = Number(event.target.value); routerPreset.value = 'custom'; persistRouter(routerActive.checked); renderRouter(); });
  let routeClipboard = null;
  let dragRouteIndex = -1;
  routerRows.addEventListener('dragstart', event => {
    // Range sliders/selects/buttons must keep native pointer control. The row
    // itself is draggable for reordering, but dragging a fader must never
    // create a route move/copy gesture.
    if (event.target.closest?.('input, select, button, textarea, option, [contenteditable="true"]')) {
      event.preventDefault();
      return;
    }
    const row = event.target.closest('.audio-router-row');
    if (!row) return;
    dragRouteIndex = Number(row.dataset.routerIndex);
    row.classList.add('dragging');
    event.dataTransfer?.setData('text/plain', String(dragRouteIndex));
  });
  routerRows.addEventListener('pointerdown', event => {
    if (event.target.closest?.('input, select, button, textarea, option, [contenteditable="true"]')) {
      event.stopPropagation();
    }
  }, true);
  routerRows.addEventListener('dragend', event => { event.target.closest('.audio-router-row')?.classList.remove('dragging'); dragRouteIndex = -1; });
  routerRows.addEventListener('dragover', event => { if (event.target.closest('.audio-router-row')) event.preventDefault(); });
  routerRows.addEventListener('drop', event => { const row = event.target.closest('.audio-router-row'); if (!row) return; event.preventDefault(); const targetIndex = Number(row.dataset.routerIndex); if (dragRouteIndex < 0 || targetIndex === dragRouteIndex) return; const [moved] = routerConfig.routes.splice(dragRouteIndex, 1); routerConfig.routes.splice(targetIndex, 0, moved); persistRouter(routerActive.checked); renderRouter(); });
  routerRows.addEventListener('click', event => { const row = event.target.closest('.audio-router-row'); if (!row) return; const index = Number(row.dataset.routerIndex); const route = routerConfig.routes[index]; if (!route) return; if (event.target.classList.contains('audio-router-solo')) { route.solo = !route.solo; routerPreset.value = 'custom'; persistRouter(routerActive.checked); renderRouter(); return; } if (event.target.classList.contains('audio-router-mute')) { route.muted = !route.muted; routerPreset.value = 'custom'; persistRouter(routerActive.checked); renderRouter(); return; } if (event.target.classList.contains('audio-router-invert')) { route.invert = !route.invert; routerPreset.value = 'custom'; persistRouter(routerActive.checked); renderRouter(); return; } if (event.target.classList.contains('audio-router-bipolar')) { route.bipolar = !route.bipolar; routerPreset.value = 'custom'; persistRouter(routerActive.checked); renderRouter(); return; } if (event.target.classList.contains('audio-router-copy')) { routeClipboard = structuredClone(route); event.target.textContent = 'COPIED'; setTimeout(() => { if (event.target.isConnected) event.target.textContent = 'COPY'; }, 700); return; } if (event.target.classList.contains('audio-router-paste')) { if (!routeClipboard) return; routerConfig.routes[index] = normalizeAudioRouterRoute({ ...routeClipboard, target: route.target }); routerPreset.value = 'custom'; persistRouter(routerActive.checked); renderRouter(); return; } if (event.target.classList.contains('audio-router-reset')) { const defaults = getDefaultAudioRouterRoutes()[index] || getDefaultAudioRouterRoutes()[0]; routerConfig.routes[index] = normalizeAudioRouterRoute({ ...defaults, target: route.target }); routerPreset.value = 'custom'; persistRouter(routerActive.checked); renderRouter(); return; } if (event.target.classList.contains('audio-router-learn')) { learnRouteIndex = index; learnSamples = []; event.target.textContent = 'LISTEN…'; event.target.title = 'Analyzing current source; source and target will stay unchanged'; return; } if (!event.target.classList.contains('audio-router-remove')) return; routerConfig.routes.splice(index, 1); persistRouter(routerActive.checked); renderRouter(); });
  const collapseButton = $('audioControlCollapse');
  const collapseStorageKey = 'leddj.audioReactivePanel.collapsed.v1';
  const setCollapsed = (collapsed) => {
    panel?.classList.toggle('collapsed', collapsed);
    collapseButton?.setAttribute('aria-expanded', String(!collapsed));
    if (collapseButton) collapseButton.textContent = collapsed ? '▼' : '▲';
    try { localStorage.setItem(collapseStorageKey, collapsed ? '1' : '0'); } catch {}
  };
  let initiallyCollapsed = false;
  try { initiallyCollapsed = localStorage.getItem(collapseStorageKey) === '1'; } catch {}
  setCollapsed(initiallyCollapsed);
  collapseButton?.addEventListener('click', () => setCollapsed(!panel?.classList.contains('collapsed')));
  globalThis.leddjAudioPerformanceTraceEnabled = true;
  let lastRenderAt = 0;
  let lastMetricMarkupKey = '';
  let lastTraceMarkupKey = '';
  let lastTargetState = null;
  let lastTargetRevision = null;
  let lastRoutedTargets = null;
  const render = () => {
    const now = Date.now();
    if (now - lastRenderAt < 100) return;
    lastRenderAt = now;
    const d = getAudioReactiveDiagnostics(now);
    if (calibrationActive && d.status === 'CONNECTED') {
      calibrationSamples.push(AUDIO_ROUTER_SOURCES.map(([source]) => Number(d.state?.[source]) || 0));
      if (calibrationSamples.length >= 20) {
        const values = calibrationSamples.flat().sort((a, b) => a - b);
        const percentile = ratio => values[Math.min(values.length - 1, Math.floor(values.length * ratio))] || 0;
        const gate = Math.min(.8, Math.max(0, Number((percentile(.25) * 1.15).toFixed(2))));
        const high = Math.max(gate + .05, percentile(.9));
        const gain = Math.min(3, Math.max(.25, Number((.72 / Math.max(.05, high - gate)).toFixed(2))));
        const sourceSensitivity = {};
        AUDIO_ROUTER_SOURCES.forEach(([source], index) => {
          const sourceValues = calibrationSamples.map(sample => Number(sample[index] || 0)).sort((a, b) => a - b);
          const sourceHigh = sourceValues[Math.min(sourceValues.length - 1, Math.floor(sourceValues.length * .9))] || 0;
          sourceSensitivity[source] = Math.max(.25, Math.min(4, Number((high / Math.max(.05, sourceHigh)).toFixed(2))));
        });
        routerConfig.inputGate = gate; routerConfig.noiseFloor = gate; routerConfig.inputGain = gain; routerConfig.sourceSensitivity = sourceSensitivity; persistRouter(routerActive.checked, routerConfig.mode);
        routerInputGate.value = gate; routerInputGain.value = gain;
        $('audioRouterInputGateValue').textContent = gate.toFixed(2); $('audioRouterInputGainValue').textContent = gain.toFixed(2);
        calibrationSamples = []; calibrationActive = false; routerCalibrate.disabled = false; routerCalibrate.textContent = 'AUTO CALIBRATE';
      }
    }
    if (learnRouteIndex >= 0 && d.status === 'CONNECTED') {
      const learningRoute = routerConfig.routes[learnRouteIndex];
      if (learningRoute) learnSamples.push(Number(d.state?.[learningRoute.source]) || 0);
      if (learnSamples.length >= 12) {
        const route = routerConfig.routes[learnRouteIndex];
        if (route) { learnRouteResponse(route, learnSamples); persistRouter(routerActive.checked); }
        learnRouteIndex = -1; learnSamples = []; renderRouter();
      }
    }
    if (lastTargetState !== d.state || lastTargetRevision !== (globalThis.leddjAudioRouterRevision || 0)) {
      try { lastRoutedTargets = getAudioRouterPerformanceTargets(d.state, { stepDensity: 1 }); } catch { lastRoutedTargets = {}; }
      lastTargetState = d.state;
      lastTargetRevision = globalThis.leddjAudioRouterRevision || 0;
    }
    try { globalThis.leddjAudioRouterTargets = lastRoutedTargets || {}; } catch {}
    const status = $('audioControlStatus');
    status.textContent = d.status;
    status.className = `audio-control-status ${statusClass(d.status)}`;
    $('audioControlSummary').textContent = d.status === 'CONNECTED' ? 'live bridge and render state' : 'audio bridge state';
    $('audioControlSource').textContent = d.source || '—';
    $('audioControlRate').textContent = d.messageCount > 1 && d.ageMs < 1500 ? '30 Hz' : '—';
    $('audioControlAge').textContent = Number.isFinite(d.ageMs) ? `${Math.round(d.ageMs)} ms` : '—';
    $('audioControlBpm').textContent = d.state?.bpm ? Number(d.state.bpm).toFixed(1) : '—';
    $('audioControlConfidence').textContent = d.state?.confidence ? pct(d.state.confidence) : '—';
    $('audioControlProfile').textContent = d.mappingPreset || '—';
    const metricMarkupKey = [...CONTINUOUS, ...EVENTS].map(([key]) => `${key}:${Number(d.state?.[key] || 0).toFixed(4)}`).join('|')
      + `|${d.status}|${d.mappingPreset || ''}`;
    if (metricMarkupKey !== lastMetricMarkupKey) {
      $('audioControlContinuous').innerHTML = CONTINUOUS.map(([key, label]) => metricRow(key, label, d)).join('');
      $('audioControlEvents').innerHTML = EVENTS.map(([key, label]) => metricRow(key, label, d)).join('');
      lastMetricMarkupKey = metricMarkupKey;
    }
    $('audioControlBeat').textContent = fmt(d.state?.beatPhase);
    $('audioControlBar').textContent = fmt(d.state?.barPhase);
    $('audioControlDownbeat').textContent = fmt(d.state?.downbeat);
    $('audioControlMessages').textContent = String(d.messageCount || 0);
    const contribution = globalThis.leddjAudioPerformanceDiagnostics;
    const modulationPerf = globalThis.leddjAudioPerformanceMetrics;
    $('audioControlContribution').textContent = contribution
      ? `ROUTER ${contribution.routerActive ? 'ON' : 'OFF'} · routes ${contribution.activeRouteCount ?? 0} · master ${contribution.masterEnabled ? 'ON' : 'OFF'} · master +${fmt(contribution.masterContribution)} · final ×${fmt(contribution.finalOutputMultiplier)} · brightness ≤${pct(contribution.brightnessLimit)} · drops ${contribution.allowDropScenes ? 'ON' : 'OFF'} · mod ${modulationPerf ? `${fmt(modulationPerf.lastMs)} ms / avg ${fmt(modulationPerf.averageMs)} ms` : '—'}`
      : 'Waiting for GPU scene diagnostics.';
    renderRouterPreview(d);
    const traceMount = $('audioControlTrace');
    const routeTrace = globalThis.leddjAudioPerformanceFrame?.routeTrace || [];
    routerRows.querySelectorAll('.audio-router-row').forEach(row => {
      const item = routeTrace.find(traceItem => traceItem.index === Number(row.dataset.routerIndex));
      const live = row.querySelector('.audio-router-live');
      if (live) live.textContent = item ? `in ${fmt(item.input)} → out ${fmt(item.final)}` : 'in — → out —';
    });
    const traceMarkupKey = routeTrace.slice(0, 12).map(item => [item.source, item.target, item.mode, item.input, item.base, item.final, item.contribution].join(':')).join('|');
    if (traceMarkupKey !== lastTraceMarkupKey) {
      traceMount.innerHTML = routeTrace.length
        ? routeTrace.slice(0, 12).map(item => `<div class="audio-control-trace-card"><b>${routerLabel(AUDIO_ROUTER_SOURCES, item.source)} → ${routerLabel(AUDIO_ROUTER_TARGETS, item.target)}</b><span>${item.mode} · input ${fmt(item.input)} · ${fmt(item.base)} → ${fmt(item.final)} · Δ ${item.contribution >= 0 ? '+' : ''}${fmt(item.contribution)}</span></div>`).join('')
        : '<div class="audio-control-note">No active Audio Router route.</div>';
      lastTraceMarkupKey = traceMarkupKey;
    }
  };

  let renderScheduled = false;
  const requestRender = () => {
    if (renderScheduled) return;
    renderScheduled = true;
    globalThis.setTimeout?.(() => {
      renderScheduled = false;
      render();
    }, 100);
  };
  const listener = requestRender;
  globalThis.addEventListener?.('leddj-audio-reactive-update', listener);
  const timer = globalThis.setInterval?.(requestRender, 500);
  render();
  return () => {
    globalThis.leddjAudioPerformanceTraceEnabled = false;
    globalThis.removeEventListener?.('leddj-audio-reactive-update', listener);
    if (timer) globalThis.clearInterval?.(timer);
  };
}
