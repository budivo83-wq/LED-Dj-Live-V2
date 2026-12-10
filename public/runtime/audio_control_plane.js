import { getAudioReactiveDiagnostics } from './audio_reactive_state.js';
import { AUDIO_CONTROL_PROFILES, getAudioControlConfig, saveAudioControlConfig } from './audio_control_profiles.js';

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
      <span id="audioControlStatus" class="audio-control-status no-source">NO SOURCE</span>
    </div>
    <div class="audio-control-settings"><label>Profile <select id="audioControlProfileSelect">${Object.entries(AUDIO_CONTROL_PROFILES).map(([key, item]) => `<option value="${key}">${item.label}</option>`).join('')}</select></label><label><input id="audioControlMasterToggle" type="checkbox"> master</label><label><input id="audioControlSpeedToggle" type="checkbox" checked> speed</label><label><input id="audioControlDropToggle" type="checkbox"> drops</label><label>brightness <input id="audioControlBrightnessLimit" type="range" min="0" max="1" step="0.01" value="1"></label><label>strobe <input id="audioControlStrobeLimit" type="range" min="0" max="1" step="0.01" value="0.5"></label></div>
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
    <div class="audio-control-group"><h5>LIVE MODULATION TRACE</h5><div id="audioControlTrace" class="audio-control-trace"></div></div>
  </div>`;

  const $ = id => mount.querySelector(`#${id}`);
  const initialConfig = getAudioControlConfig();
  $('audioControlProfileSelect').value = initialConfig.profile;
  $('audioControlMasterToggle').checked = initialConfig.allowMaster !== false;
  $('audioControlSpeedToggle').checked = initialConfig.allowSpeed !== false;
  $('audioControlDropToggle').checked = initialConfig.allowDropScenes === true;
  $('audioControlBrightnessLimit').value = Number(initialConfig.maxBrightness ?? 1);
  $('audioControlStrobeLimit').value = Number(initialConfig.maxStrobeRate ?? 0.5);
  const saveControls = () => saveAudioControlConfig({
    profile: $('audioControlProfileSelect').value,
    allowMaster: $('audioControlMasterToggle').checked,
    allowSpeed: $('audioControlSpeedToggle').checked,
    allowDropScenes: $('audioControlDropToggle').checked,
    maxBrightness: Number($('audioControlBrightnessLimit').value),
    maxStrobeRate: Number($('audioControlStrobeLimit').value)
  });
  $('audioControlProfileSelect').addEventListener('change', saveControls);
  $('audioControlMasterToggle').addEventListener('change', saveControls);
  $('audioControlSpeedToggle').addEventListener('change', saveControls);
  $('audioControlDropToggle').addEventListener('change', saveControls);
  $('audioControlBrightnessLimit').addEventListener('input', saveControls);
  $('audioControlStrobeLimit').addEventListener('input', saveControls);
  let lastRenderAt = 0;
  const render = () => {
    const now = Date.now();
    if (now - lastRenderAt < 100) return;
    lastRenderAt = now;
    const d = getAudioReactiveDiagnostics(now);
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
    $('audioControlContinuous').innerHTML = CONTINUOUS.map(([key, label]) => metricRow(key, label, d)).join('');
    $('audioControlEvents').innerHTML = EVENTS.map(([key, label]) => metricRow(key, label, d)).join('');
    $('audioControlBeat').textContent = fmt(d.state?.beatPhase);
    $('audioControlBar').textContent = fmt(d.state?.barPhase);
    $('audioControlDownbeat').textContent = fmt(d.state?.downbeat);
    $('audioControlMessages').textContent = String(d.messageCount || 0);
    const traceMount = $('audioControlTrace');
    const traceMap = globalThis.leddjAudioModulationTraces;
    const traces = traceMap instanceof Map ? [...traceMap.entries()].slice(-2) : [];
    traceMount.innerHTML = traces.length ? traces.map(([name, entry]) => `<div class="audio-control-trace-card"><b>${name}</b>${(entry.trace || []).map(item => `<span>${item.target} ← ${item.source} · ${item.mode} · ${fmt(item.base)} → ${fmt(item.final)}${item.clipped ? ' · CLIP' : ''}</span>`).join('')}</div>`).join('') : '<div class="audio-control-note">Waiting for a rendered audio-reactive layer.</div>';
  };

  const listener = () => render();
  globalThis.addEventListener?.('leddj-audio-reactive-update', listener);
  const timer = globalThis.setInterval?.(render, 250);
  render();
  return () => {
    globalThis.removeEventListener?.('leddj-audio-reactive-update', listener);
    if (timer) globalThis.clearInterval?.(timer);
  };
}
