import { createAudioAnalysisScheduler } from './runtime/audio_analysis_scheduler.js';
import { createAudioBridgePeaks } from './runtime/audio_bridge_peaks.js';

const $ = (id) => document.getElementById(id);
const startButton = $('startBtn');
const status = $('status');
const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
if (status) status.textContent = 'AUDIO UI · LOADED';
window.__leddjAudioAnalysisLoaded = true;
const uiStyle = document.createElement('style');
uiStyle.textContent = '.layout{align-items:start}.main{min-width:0}.inspector{position:sticky;top:12px;max-height:calc(100vh - 24px);overflow:auto}.panel h2{align-items:center;min-height:22px}.bpm{display:flex;align-items:baseline;gap:9px;min-height:42px}.bpm strong{font-size:31px;line-height:1}.bpm .muted{font-size:11px;font-weight:400}.analysis-diagnostics strong{color:var(--text);float:right;font-weight:500}.detector-profile select{width:100%}@media(max-width:980px){.inspector{position:static;max-height:none}}';
document.head.append(uiStyle);
document.body.classList.add('audio-dense-dashboard');
uiStyle.textContent += '.audio-dense-dashboard .app{padding:10px;max-width:1600px}.audio-dense-dashboard .layout{grid-template-columns:150px minmax(0,1fr) 220px;gap:9px;margin-top:9px}.audio-dense-dashboard .rail,.audio-dense-dashboard .inspector,.audio-dense-dashboard .panel{border-radius:9px}.audio-dense-dashboard .rail,.audio-dense-dashboard .inspector,.audio-dense-dashboard .panel{padding:9px}.audio-dense-dashboard .headline{margin-bottom:8px}.audio-dense-dashboard .headline h1{font-size:20px}.audio-dense-dashboard .grid{gap:8px}.audio-dense-dashboard .chart{height:96px!important}.audio-dense-dashboard .spectrum{height:58px!important;padding:6px;gap:2px}.audio-dense-dashboard .stats{gap:4px;margin-top:6px}.audio-dense-dashboard .stat{padding:5px}.audio-dense-dashboard .stat strong{font-size:15px}.audio-dense-dashboard .meter{height:48px;margin-top:6px}.audio-dense-dashboard .lane{margin:5px 0;gap:6px}.audio-dense-dashboard .lane label small{font-size:9px}.audio-dense-dashboard .track{height:14px}.audio-dense-dashboard .audio-analysis-column{gap:8px}.audio-dense-dashboard .cycle-controls{padding:8px!important;margin-top:8px!important}.audio-dense-dashboard .cycle-controls>p{display:none}.audio-dense-dashboard .cycle-controls h2{margin-bottom:5px}.audio-dense-dashboard .cycle-controls [style*="font-size:34px"]{font-size:25px!important}.audio-dense-dashboard .cycle-controls .progress{margin:5px 0}.audio-dense-dashboard .structureSummary{font-size:10px}.audio-dense-dashboard .inspector .control{margin:9px 0}.audio-dense-dashboard .inspector h3{margin:6px 0 8px}.audio-dense-dashboard .rail h3{margin:2px 0 7px}.audio-dense-dashboard .rail section{margin-top:12px;padding-top:9px}.audio-dense-dashboard .rail button{margin:3px 0;padding:6px 8px}.audio-dense-dashboard .generator-unused{display:none}@media(max-height:850px) and (min-width:981px){.audio-dense-dashboard .headline p{display:none}.audio-dense-dashboard .headline h1{font-size:17px}.audio-dense-dashboard .headline{margin-bottom:5px}.audio-dense-dashboard .panel h2{font-size:11px}.audio-dense-dashboard .cycle-controls .muted{font-size:9px}.audio-dense-dashboard .cycle-controls button,.audio-dense-dashboard .cycle-controls select{padding:5px 7px}.audio-dense-dashboard .control{margin:6px 0!important}}';
uiStyle.textContent += '.audio-workspace-nav{display:flex;gap:5px;align-items:center;flex-wrap:wrap;margin-left:8px}.audio-workspace-nav button{padding:6px 9px;font-size:10px;border-radius:7px}.audio-workspace-nav button.active{border-color:var(--cyan);color:var(--cyan);background:#193346}';
uiStyle.textContent += 'body.audio-ui-hidden>*{visibility:hidden}body.audio-ui-hidden{background:#080e18}';

// Use one workspace navigation in every Audio Analysis launch mode. The old
// conditional menu made the popup and direct page look like different apps.
const audioWindowMode = new URLSearchParams(location.search).get('audioWindow') === '1';
const actions = document.querySelector('.actions');
actions?.querySelector('button[onclick*="generator.html"]')?.remove();
const mainNavigation = document.createElement('nav');
mainNavigation.className = 'audio-workspace-nav';
mainNavigation.setAttribute('aria-label', 'Workspace');
mainNavigation.innerHTML = '<button type="button" data-main-view="index.html">Performance</button><button type="button" data-main-view="generator.html">Generator</button><button type="button" data-main-view="animations.html">Gallery</button><button type="button" data-main-view="mapping.html">Mapping</button><button type="button" data-main-view="settings.html">Settings</button><button type="button" data-main-view="audio-analysis.html" class="active">Audio Analysis</button>' + (audioWindowMode ? '<button type="button" data-close-audio>Hide audio</button>' : '');
actions?.append(mainNavigation);
mainNavigation.querySelectorAll('[data-main-view]').forEach((button) => button.addEventListener('click', () => {
  const view = button.dataset.mainView;
  if (view === 'audio-analysis.html') return;
  if (window.opener && !window.opener.closed) window.opener.postMessage({ type: 'leddj-main-navigate', view }, '*');
  else if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'led-shell-navigate', view, href: view }, '*');
  else location.href = view;
}));
mainNavigation.querySelector('[data-close-audio]')?.addEventListener('click', () => {
  document.body.classList.add('audio-ui-hidden');
  try { window.opener?.focus?.(); } catch {}
});
window.addEventListener('message', (event) => {
  if (event.data?.type !== 'audio-analysis-show') return;
  document.body.classList.remove('audio-ui-hidden');
  try { window.focus?.(); } catch {}
});
function isAudioUiVisible() {
  return !document.hidden && !document.body.classList.contains('audio-ui-hidden');
}

const bpmNode = $('bpm');
if (bpmNode) bpmNode.innerHTML = '<strong data-bpm-number>—</strong><span class="muted" data-bpm-label>BPM · waiting</span>';
const bpmNumberNode = bpmNode?.querySelector('[data-bpm-number]');
const bpmLabelNode = bpmNode?.querySelector('[data-bpm-label]');
const waveCanvas = $('waveCanvas');
const wave = waveCanvas.getContext('2d', { alpha: false });
const spectrum = $('spectrum');
for (let i = 0; i < 32; i += 1) spectrum.append(document.createElement('i'));
const spectrumBars = [...spectrum.children];
let spectrumBinIndexes = [];
let spectrumFrequencyScale = null;
let waveformWidth = 0;
let waveformSampleCount = 0;
let waveformXScale = 0;
function rebuildSpectrumBinIndexes() {
  const binCount = frequencyData?.length || 0;
  const sampleRate = audioContext?.sampleRate || 0;
  const nyquist = sampleRate / 2;
  spectrumBinIndexes = new Array(spectrumBars.length);
  spectrumFrequencyScale = new Float32Array(binCount);
  for (let index = 0; index < spectrumBars.length; index += 1) {
    spectrumBinIndexes[index] = binCount ? Math.floor(index * binCount / spectrumBars.length) : 0;
  }
  for (let index = 0; index < binCount; index += 1) spectrumFrequencyScale[index] = index / Math.max(1, binCount) * nyquist;
}
const beatMeter = $('beatMeter');
for (let i = 0; i < 16; i += 1) beatMeter.append(document.createElement('i'));
const inputSelect = document.createElement('select');
inputSelect.id = 'audioInputSelect';
inputSelect.setAttribute('aria-label', 'Zvukový vstup');
inputSelect.style.maxWidth = '260px';
inputSelect.innerHTML = '<option value="">Výchozí zvukový vstup</option>';
startButton.parentElement.insertBefore(inputSelect, startButton);
const AUDIO_SESSION_KEY = 'leddj.audioSession.v1';
let selectedDeviceId = (() => {
  try { return JSON.parse(localStorage.getItem(AUDIO_SESSION_KEY) || '{}').inputDeviceId || ''; } catch { return ''; }
})();

async function refreshAudioInputs() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices.filter((device) => device.kind === 'audioinput');
    const previous = selectedDeviceId || inputSelect.value;
    inputSelect.replaceChildren(new Option('Výchozí zvukový vstup', ''));
    inputs.forEach((device, index) => {
      const label = device.label || `Audio input ${index + 1}`;
      inputSelect.append(new Option(label, device.deviceId));
    });
    if ([...inputSelect.options].some((option) => option.value === previous)) inputSelect.value = previous;
    inputSelect.title = inputs.length ? `${inputs.length} dostupných vstupů` : 'Žádný vstup nebyl nalezen';
  } catch (error) {
    console.warn('[audio-analysis] cannot enumerate audio inputs', error);
  }
}

inputSelect.addEventListener('change', () => {
  selectedDeviceId = inputSelect.value;
  try { localStorage.setItem(AUDIO_SESSION_KEY, JSON.stringify({ inputDeviceId: selectedDeviceId })); } catch {}
  if (analyser && audioContext && !replayFile) switchAudioInput().catch((error) => {
    status.textContent = `INPUT SWITCH ERROR · ${error?.name || error?.message || 'unknown'}`;
  });
});
navigator.mediaDevices?.addEventListener?.('devicechange', refreshAudioInputs);
refreshAudioInputs();

const profileSelect = document.querySelector('.rail select');
const inspector = document.querySelector('.inspector');
const diagnosticsPanel = document.createElement('section');
diagnosticsPanel.className = 'analysis-diagnostics';
diagnosticsPanel.style.cssText = 'border-top:1px solid var(--line);margin-top:16px;padding-top:14px';
diagnosticsPanel.innerHTML = '<h3>Diagnostics</h3><div class="muted">Input <strong data-diagnostic="input">—</strong></div><div class="muted">Sample rate <strong data-diagnostic="sampleRate">—</strong></div><div class="muted">Analysis FPS <strong data-diagnostic="fps">—</strong></div><div class="muted">Latency <strong data-diagnostic="latency">—</strong></div><div class="muted">Analysis cost <strong data-diagnostic="cost">—</strong></div><div class="muted">Beat confidence <strong data-diagnostic="confidence">—</strong></div><div class="muted">Signal quality <strong data-diagnostic="quality">—</strong></div><div class="muted" style="margin-top:6px">Advice <strong data-diagnostic="advice">Waiting for signal…</strong></div>';
inspector?.append(diagnosticsPanel);
const diagnosticValues = Object.fromEntries([...diagnosticsPanel.querySelectorAll('[data-diagnostic]')].map((node) => [node.dataset.diagnostic, node]));
const recordingControls = document.createElement('div');
recordingControls.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:10px';
recordingControls.innerHTML = '<label class="muted">Record <select id="recordDuration"><option value="10">10s</option><option value="20" selected>20s</option><option value="30">30s</option></select></label><button id="recordAnalysis">Record</button><button id="markKick">Mark kick</button><button id="markSnare">Mark snare</button><button id="markClap">Mark clap</button><button id="markDrop">Mark drop</button><button id="exportAnalysis">Export JSON</button><button id="importAnalysis">Import JSON</button><input id="importAnalysisFile" type="file" accept="application/json" hidden><button id="validateMarkers">Validate markers</button><button id="compareDetectors">Compare detectors</button><button id="recommendDetector">Recommend detector</button><button id="autoInputLevel">Auto input level</button><button id="autoNoiseGate">Auto noise gate</button>';
diagnosticsPanel.append(recordingControls);
const qualityControl = document.createElement('label');
qualityControl.className = 'muted';
qualityControl.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:9px';
qualityControl.innerHTML = 'Analysis quality <select id="analysisQuality"><option value="2048">Low latency · 2048</option><option value="4096" selected>Balanced · 4096</option><option value="8192">Detail · 8192</option></select>';
diagnosticsPanel.append(qualityControl);
const analysisQualityNode = qualityControl.querySelector('#analysisQuality');
let analysisFftSize = 4096;
analysisQualityNode.addEventListener('change', () => {
  analysisFftSize = Number(analysisQualityNode.value) || 4096;
  if (!analyser) return;
  analyser.fftSize = analysisFftSize;
  timeData = new Float32Array(analyser.fftSize);
  frequencyData = new Uint8Array(analyser.frequencyBinCount);
  previousSpectrum = new Float32Array(analyser.frequencyBinCount);
  rebuildSpectrumBinIndexes();
});
const calibrationStoragePrefix = 'leddj.audioCalibration.v1:';
function calibrationStorageKey() {
  return `${calibrationStoragePrefix}${selectedDeviceId || 'default'}`;
}
function saveInputCalibration() {
  try {
    localStorage.setItem(calibrationStorageKey(), JSON.stringify({
      schema: 2,
      savedAt: new Date().toISOString(),
      adaptiveFloor,
      subEnergyFloor,
      lowMidEnergyFloor,
      midEnergyFloor,
      highMidEnergyFloor,
      lowFluxFloor,
      midFluxFloor,
      highFluxFloor
    }));
  } catch {}
}
function loadInputCalibration() {
  try {
    const saved = JSON.parse(localStorage.getItem(calibrationStorageKey()) || 'null');
    // v1 calibration could contain a floor learned from active music. Do not
    // restore that state into the live detector; require a fresh quiet
    // calibration after this baseline-policy change.
    if (!saved || saved.schema !== 2) return false;
    adaptiveFloor = Number(saved.adaptiveFloor) || adaptiveFloor;
    subEnergyFloor = Number(saved.subEnergyFloor) || subEnergyFloor;
    lowMidEnergyFloor = Number(saved.lowMidEnergyFloor) || lowMidEnergyFloor;
    midEnergyFloor = Number(saved.midEnergyFloor) || midEnergyFloor;
    highMidEnergyFloor = Number(saved.highMidEnergyFloor) || highMidEnergyFloor;
    lowFluxFloor = Math.min(0.08, Number(saved.lowFluxFloor) || lowFluxFloor);
    midFluxFloor = Math.min(0.08, Number(saved.midFluxFloor) || midFluxFloor);
    highFluxFloor = Math.min(0.08, Number(saved.highFluxFloor) || highFluxFloor);
    return true;
  } catch { return false; }
}
const recordAnalysisButton = recordingControls.querySelector('#recordAnalysis');
const recordDurationNode = recordingControls.querySelector('#recordDuration');
const exportAnalysisButton = recordingControls.querySelector('#exportAnalysis');
const autoInputLevelButton = recordingControls.querySelector('#autoInputLevel');
const autoNoiseGateButton = recordingControls.querySelector('#autoNoiseGate');
const importAnalysisButton = recordingControls.querySelector('#importAnalysis');
const importAnalysisFile = recordingControls.querySelector('#importAnalysisFile');
const compareDetectorsButton = recordingControls.querySelector('#compareDetectors');
const recommendDetectorButton = recordingControls.querySelector('#recommendDetector');
const validateMarkersButton = recordingControls.querySelector('#validateMarkers');
const detectorCompareReport = document.createElement('div');
detectorCompareReport.className = 'muted';
detectorCompareReport.style.cssText = 'margin-top:7px;line-height:1.5';
detectorCompareReport.textContent = 'Detector A/B · čeká na záznam s raw transienty';
diagnosticsPanel.append(detectorCompareReport);
compareDetectorsButton.addEventListener('click', () => {
  const result = compareDetectorProfiles(analysisRecording);
  detectorCompareReport.textContent = result || 'Detector A/B · záznam neobsahuje raw transienty';
});
recommendDetectorButton.addEventListener('click', () => {
  const recommendation = recommendDetectorProfile(analysisRecording);
  if (!recommendation) { detectorCompareReport.textContent = 'Detector recommendation · čeká na raw záznam'; return; }
  detectorMode = recommendation.mode;
  const modeNode = detectorPanel.querySelector('#detectorMode');
  if (modeNode) modeNode.value = detectorMode;
  detectorCompareReport.textContent = `Detector recommendation · ${recommendation.mode} · ${recommendation.reason}`;
});
validateMarkersButton.addEventListener('click', () => {
  detectorCompareReport.textContent = validateReferenceMarkers(analysisRecording, referenceMarkers) || 'Validation · nejsou k dispozici reference';
});
importAnalysisButton.addEventListener('click', () => importAnalysisFile.click());
importAnalysisFile.addEventListener('change', async () => {
  const file = importAnalysisFile.files?.[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await file.text());
    const samples = Array.isArray(payload) ? payload : payload.samples;
    if (!Array.isArray(samples) || !samples.length) throw new Error('No samples');
    analysisRecording = samples;
    referenceMarkers = Array.isArray(payload.references) ? payload.references : [];
    renderImportedAnalysis(samples);
    importAnalysisButton.textContent = `Imported ${samples.length}`;
  } catch { importAnalysisButton.textContent = 'Import failed'; }
  importAnalysisFile.value = '';
});
let lastRmsDb = -60;
autoInputLevelButton.addEventListener('click', () => {
  const gainNode = $('gain');
  if (!gainNode || !Number.isFinite(lastRmsDb)) return;
  const correction = Math.max(-12, Math.min(12, (-18 - lastRmsDb) * 0.65));
  gainNode.value = String(Math.round((Number(gainNode.value) + correction) * 10) / 10);
  gainNode.dispatchEvent(new Event('input', { bubbles: true }));
  autoInputLevelButton.textContent = `Gain ${gainNode.value} dB`;
});
autoNoiseGateButton.addEventListener('click', () => {
  const gateNode = $('gate');
  if (!gateNode || !Number.isFinite(adaptiveFloor) || adaptiveFloor <= 0) return;
  const floorDb = 20 * Math.log10(adaptiveFloor);
  gateNode.value = String(Math.round(Math.max(-80, Math.min(-20, floorDb + 6))));
  gateNode.dispatchEvent(new Event('input', { bubbles: true }));
  autoNoiseGateButton.textContent = `Gate ${gateNode.value} dB`;
});
let analysisRecordingUntil = 0;
let analysisRecording = [];
let referenceMarkers = [];
let lastRecordedAnalysisAt = 0;
const analysisRecordingIntervalMs = 50;
let analysisRecordingDurationMs = 20000;
const markReference = (type) => { referenceMarkers.push({ type, t: performance.now() }); detectorCompareReport.textContent = `Reference · ${type} marked`; };
recordingControls.querySelector('#markKick').addEventListener('click', () => markReference('kick'));
recordingControls.querySelector('#markSnare').addEventListener('click', () => markReference('snare'));
recordingControls.querySelector('#markClap').addEventListener('click', () => markReference('clap'));
recordingControls.querySelector('#markDrop').addEventListener('click', () => markReference('drop'));
recordAnalysisButton.addEventListener('click', () => {
  analysisRecording = [];
  referenceMarkers = [];
  const durationMs = Math.max(10000, Math.min(30000, Number(recordDurationNode?.value) * 1000 || 20000));
  analysisRecordingDurationMs = durationMs;
  analysisRecordingUntil = performance.now() + durationMs;
  lastRecordedAnalysisAt = 0;
  recordAnalysisButton.textContent = `Recording ${durationMs / 1000}s…`;
});
exportAnalysisButton.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ version: 2, createdAt: new Date().toISOString(), capture: { durationMs: analysisRecordingDurationMs, sampleIntervalMs: analysisRecordingIntervalMs }, samples: analysisRecording, references: referenceMarkers }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'leddj-audio-analysis.json'; link.click();
  URL.revokeObjectURL(url);
});
let diagnosticFrameCount = 0;
let diagnosticLastAt = performance.now();
let diagnosticLastPaintAt = 0;
let detectorMode = 'stable';
const detectorConfigs = {
  stable: { floor: 1.7, gain: 17 },
  balanced: { floor: 1.45, gain: 21 },
  precise: { floor: 1.18, gain: 26 }
};
const eventThresholds = { kick: 0.34, snare: 0.36, clap: 0.38, tom: 0.38, hihat: 0.35 };
const detectorPanel = document.createElement('section');
detectorPanel.style.cssText = 'border-top:1px solid var(--line);margin-top:16px;padding-top:14px';
detectorPanel.innerHTML = '<h3>Detector profile</h3><select id="detectorMode" style="width:100%"><option value="stable" selected>Stable · less flicker</option><option value="balanced">Balanced</option><option value="precise">Precise · transient focus</option></select><p class="muted">Stable je výchozí profil: vyšší prahy, delší refractory a méně falešných eventů.</p>';
inspector?.append(detectorPanel);
detectorPanel.querySelector('#detectorMode')?.addEventListener('change', (event) => { detectorMode = event.target.value; });
const thresholdPanel = document.createElement('div');
thresholdPanel.style.cssText = 'border-top:1px solid var(--line);margin-top:12px;padding-top:12px';
thresholdPanel.innerHTML = '<h3>Event thresholds</h3><div class="muted" style="margin-bottom:8px">Vyšší hodnota = méně falešných eventů.</div>';
Object.entries(eventThresholds).forEach(([name, value]) => {
  const row = document.createElement('label');
  row.style.cssText = 'display:grid;grid-template-columns:58px 1fr 34px;gap:6px;align-items:center;margin:6px 0;color:var(--muted)';
  row.innerHTML = `<span>${name}</span><input type="range" min="5" max="80" value="${Math.round(value * 100)}" data-event-threshold="${name}"><output>${Math.round(value * 100)}%</output>`;
  const input = row.querySelector('input');
  const output = row.querySelector('output');
  input.addEventListener('input', () => { eventThresholds[name] = Number(input.value) / 100; output.textContent = `${input.value}%`; });
  thresholdPanel.append(row);
});
inspector?.append(thresholdPanel);
const eventPanel = document.querySelector('[data-signal="kick"]')?.closest('.panel');
function appendEventLane(name, label, description, className = '') {
  if (!eventPanel || eventPanel.querySelector(`[data-signal="${name}"]`)) return;
  const lane = document.createElement('div');
  lane.className = 'lane';
  lane.innerHTML = `<label><b>${label}</b><small>${description}</small></label><div class="track"><i data-signal="${name}" class="${className}" style="width:0"></i></div><output data-value="${name}">0.00</output>`;
  eventPanel.append(lane);
}
appendEventLane('tom', 'Tom', 'low-mid pitch transient', 'o');
appendEventLane('hihat', 'Hi-hat', 'high transient', 'v');
appendEventLane('clap', 'Clap', 'wide high-mid transient', 'v');
const signalUi = Object.fromEntries([...document.querySelectorAll('[data-signal]')].map((bar) => {
  const name = bar.dataset.signal;
  return [name, {
    bar,
    output: document.querySelector(`[data-value="${name}"]`),
    lastWidth: '',
    lastText: ''
  }];
}));
const eventConfidenceSummary = document.createElement('div');
eventConfidenceSummary.className = 'muted';
eventConfidenceSummary.style.cssText = 'margin-top:8px;padding-top:7px;border-top:1px solid var(--line)';
eventConfidenceSummary.textContent = 'Confidence · kick — · snare — · tom — · hi-hat —';
eventPanel?.append(eventConfidenceSummary);
const savedProfileKey = 'leddj.audioAnalysisProfile.v1';
const audioProfile = {
  name: 'Club / LED wall',
  gain: -1,
  gate: -54,
  sensitivity: 72,
  attack: 24,
  release: 180,
  strobeSafe: true,
  mappings: {
    energy: 'Generator energy',
    motion: 'Layer motion',
    brightness: 'Palette brightness',
    pulse: 'Beat pulse',
    kick: 'Flash intensity',
    drop: 'Scene transition'
  },
  mappingSettings: {}
};
const profileActions = document.createElement('div');
profileActions.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:10px';
const saveProfileButton = document.createElement('button');
saveProfileButton.textContent = 'Save profile';
const exportProfileButton = document.createElement('button');
exportProfileButton.textContent = 'Export JSON';
profileActions.append(saveProfileButton, exportProfileButton);
profileSelect?.parentElement?.append(profileActions);
const replayInput = document.createElement('input');
replayInput.type = 'file'; replayInput.accept = 'audio/*'; replayInput.hidden = true;
const replayButton = document.createElement('button');
replayButton.textContent = 'Replay audio file';
replayButton.style.marginTop = '8px';
profileSelect?.parentElement?.append(replayButton, replayInput);
const mappingPanel = document.createElement('section');
mappingPanel.className = 'panel';
mappingPanel.style.marginTop = '12px';
mappingPanel.innerHTML = '<h2>Mapping editor <span>analysis → Generator</span></h2><div class="mapping-grid"></div><p class="muted">Změny mapování platí ihned. Do generátoru se přenášejí při zapnutém Audio mapping preview. Save profile uloží nastavení pro příští spuštění.</p>';
document.querySelector('.main')?.append(mappingPanel);
const mappingGrid = mappingPanel.querySelector('.mapping-grid');
// Audio analysis is intended to drive the visual preview when this page is
// open. The checkbox remains the explicit opt-out; it does not arm hardware
// output.
let audioBridgeEnabled = true;
let audioBridgeMaxOutput = 0.85;
let testPulseUntil = 0;
const audioBridgeChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('leddj-audio-analysis-v1') : null;
const bridgePanel = document.createElement('div');
bridgePanel.style.cssText = 'margin-top:12px;padding-top:10px;border-top:1px solid var(--line)';
bridgePanel.innerHTML = '<label class="check"><input type="checkbox" id="audioBridgeEnabled"> Audio mapping preview</label><div class="control"><div><span>Preview output limiter</span><output id="audioBridgeMaxOutputValue">85%</output></div><input id="audioBridgeMaxOutput" type="range" min="10" max="100" value="85"></div><button id="audioBridgeTest">Test mapping pulse</button><p class="muted">Posílá mapované hodnoty do Generatoru. LED výstup zůstává pod jeho vlastní kontrolou.</p>';
mappingPanel.append(bridgePanel);
const audioBridgeToggle = bridgePanel.querySelector('#audioBridgeEnabled');
audioBridgeToggle.checked = audioBridgeEnabled;
const audioBridgeMaxOutputNode = bridgePanel.querySelector('#audioBridgeMaxOutput');
const audioBridgeMaxOutputValue = bridgePanel.querySelector('#audioBridgeMaxOutputValue');
audioBridgeMaxOutputNode.addEventListener('input', () => {
  audioBridgeMaxOutput = Number(audioBridgeMaxOutputNode.value) / 100;
  audioBridgeMaxOutputValue.textContent = `${audioBridgeMaxOutputNode.value}%`;
});
bridgePanel.querySelector('#audioBridgeTest').addEventListener('click', () => { testPulseUntil = performance.now() + 180; });
audioBridgeToggle.addEventListener('change', () => {
  audioBridgeEnabled = audioBridgeToggle.checked;
  publishAudioBridge(performance.now(), window.leddjMappedAudioState || {}, true);
});
audioBridgeChannel?.addEventListener('message', (event) => {
  const command = event.data?.type === 'audio-analysis-command' ? event.data.command : '';
  const acknowledge = (ok) => {
    if (!event.data?.requestId) return;
    audioBridgeChannel.postMessage({ type: 'audio-analysis-command-result', requestId: event.data.requestId, ok });
  };
  if (command === 'set-mapping-preset') {
    if (!mappingPresetNode || !Object.hasOwn(mappingPresets, event.data?.preset)) { acknowledge(false); return; }
    mappingPresetNode.value = event.data.preset;
    mappingPresetNode.dispatchEvent(new Event('change'));
    acknowledge(true);
    return;
  }
  if (!['enable', 'disable', 'toggle'].includes(command)) return;
  audioBridgeEnabled = command === 'toggle' ? !audioBridgeEnabled : command === 'enable';
  audioBridgeToggle.checked = audioBridgeEnabled;
  publishAudioBridge(performance.now(), window.leddjMappedAudioState || {}, true);
  acknowledge(true);
});
const beatPanel = document.querySelector('#beatState')?.closest('.panel');
const frequencyPanel = document.querySelector('#spectrum')?.closest('.panel');
if (beatPanel) beatPanel.id = 'beatPhrasePanel';
if (frequencyPanel) frequencyPanel.id = 'frequencyBandsPanel';
mappingPanel.id = 'mappingPanel';
const waveformPanel = waveCanvas?.closest('.panel');
const eventDetectionPanel = document.querySelector('[data-signal="kick"]')?.closest('.panel');
if (waveformPanel && frequencyPanel && beatPanel && eventDetectionPanel) {
  waveformPanel.classList.add('audio-wave-panel');
  frequencyPanel.classList.add('audio-frequency-panel');
  beatPanel.classList.add('audio-beat-panel');
  eventDetectionPanel.classList.add('audio-event-panel');
  const analysisGrid = waveformPanel.parentElement;
  const leftAnalysisColumn = document.createElement('div');
  const rightAnalysisColumn = document.createElement('div');
  const controlLanesPanel = analysisGrid.querySelector('.lanes');
  const eventControlRow = document.createElement('div');
  leftAnalysisColumn.className = 'audio-analysis-column audio-left-column';
  rightAnalysisColumn.className = 'audio-analysis-column audio-right-column';
  eventControlRow.className = 'audio-event-control-row';
  analysisGrid.insertBefore(leftAnalysisColumn, waveformPanel);
  analysisGrid.insertBefore(rightAnalysisColumn, leftAnalysisColumn.nextSibling);
  if (controlLanesPanel) analysisGrid.insertBefore(eventControlRow, controlLanesPanel);
  leftAnalysisColumn.append(waveformPanel, frequencyPanel);
  rightAnalysisColumn.append(beatPanel);
  eventControlRow.append(eventDetectionPanel);
  if (controlLanesPanel) eventControlRow.append(controlLanesPanel);
  uiStyle.textContent += '.audio-analysis-column{display:grid;align-content:start;gap:12px;min-width:0}.audio-left-column{grid-column:1}.audio-right-column{grid-column:2}.audio-event-control-row{grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:start}.audio-wave-panel,.audio-frequency-panel,.audio-beat-panel,.audio-event-panel{grid-column:auto!important;align-self:start}.audio-event-control-row .lanes{grid-column:auto!important}.audio-wave-panel .chart{height:128px}.audio-frequency-panel .spectrum{height:86px}@media(max-width:980px){.audio-left-column,.audio-right-column,.audio-event-control-row{grid-column:auto}.audio-event-control-row{grid-template-columns:1fr}}';
}
const bandUi = {};
const bandDisplayValues = {};
const bandNames = ['sub', 'low', 'lowMid', 'mid', 'highMid', 'high'];
const bandFrameValues = { sub: 0, low: 0, lowMid: 0, mid: 0, highMid: 0, high: 0 };
const bandFrameFloors = { sub: 0, low: 0, lowMid: 0, mid: 0, highMid: 0, high: 0 };
if (frequencyPanel) {
  const bandGrid = document.createElement('div');
  bandGrid.className = 'band-grid';
  bandGrid.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px';
  [['sub', 'Sub-bass', '25–90 Hz'], ['low', 'Bass', '90–180 Hz'], ['lowMid', 'Low-mid', '160–420 Hz'], ['mid', 'Mid', '420–2200 Hz'], ['highMid', 'High-mid', '2.2–6 kHz'], ['high', 'High', '6–16 kHz']].forEach(([key, label, range]) => {
    const card = document.createElement('div');
    card.style.cssText = 'background:#0b1523;border:1px solid #1e2d43;border-radius:7px;padding:8px';
    card.innerHTML = `<div style="display:flex;justify-content:space-between;gap:6px"><b>${label}</b><small class="muted">${range}</small></div><div class="progress"><i style="width:0"></i></div><small class="muted">energy <strong data-band-energy>0.00</strong> · floor <strong data-band-floor>0.00</strong></small>`;
    bandGrid.append(card);
    bandUi[key] = { card, bar: card.querySelector('.progress i'), energy: card.querySelector('[data-band-energy]'), floor: card.querySelector('[data-band-floor]') };
  });
  frequencyPanel.append(bandGrid);
}
const railTargets = {
  'Beat & phrase': beatPanel,
  'Frequency bands': frequencyPanel,
  Mappings: mappingPanel
};
document.querySelectorAll('.rail > button').forEach((button) => {
  const target = railTargets[button.textContent.trim()];
  if (!target) return;
  button.addEventListener('click', () => target.scrollIntoView({ behavior: 'smooth', block: 'start' }));
});
const mappingTargets = ['None', 'Generator energy', 'Layer motion', 'Palette brightness', 'Beat pulse', 'Flash intensity', 'Scene transition', 'Master intensity'];
const mappingSettings = {};
const mappingCurves = ['linear', 'smoothstep', 'exponential', 'pulse'];
Object.keys(audioProfile.mappings).forEach((signal) => {
  const row = document.createElement('div'); row.style.cssText = 'display:grid;grid-template-columns:90px minmax(150px,1fr) 110px 70px 70px minmax(70px,100px) 42px;gap:7px;align-items:center;margin:8px 0;color:var(--muted)';
  const label = document.createElement('strong'); label.textContent = signal;
  const select = document.createElement('select'); select.dataset.mappingSignal = signal;
  mappingTargets.forEach((target) => select.append(new Option(target, target)));
  select.value = audioProfile.mappings[signal] || 'None';
  const curve = document.createElement('select'); curve.dataset.mappingCurve = signal; mappingCurves.forEach((name) => curve.append(new Option(name, name)));
  const min = document.createElement('input'); min.type = 'number'; min.min = '0'; min.max = '1'; min.step = '0.05'; min.value = '0'; min.dataset.mappingMin = signal; min.title = 'Minimum output';
  const max = document.createElement('input'); max.type = 'number'; max.min = '0'; max.max = '1'; max.step = '0.05'; max.value = '1'; max.dataset.mappingMax = signal; max.title = 'Maximum output';
  const smoothing = document.createElement('input'); smoothing.type = 'range'; smoothing.min = '0'; smoothing.max = '100'; smoothing.value = '35'; smoothing.dataset.mappingSmoothing = signal; smoothing.title = 'Smoothing';
  const output = document.createElement('output'); output.dataset.mappingOutput = signal; output.textContent = '0.00';
  row.append(label, select, curve, min, max, smoothing, output); mappingGrid.append(row);
  mappingSettings[signal] = { curve, min, max, smoothing, output };
});
const mappingSignals = Object.keys(audioProfile.mappings);
const mappingPresetBar = document.createElement('div');
mappingPresetBar.style.cssText = 'display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:10px;padding-top:9px;border-top:1px solid var(--line)';
mappingPresetBar.innerHTML = '<label class="muted">Mapping preset <select id="mappingPreset"><option value="beat">Beat reactive</option><option value="ambient">Ambient</option><option value="wall">LED wall basic</option><option value="minimal">Minimal</option></select></label>';
mappingGrid.append(mappingPresetBar);
const mappingPresetNode = mappingPresetBar.querySelector('#mappingPreset');
mappingPresetNode.append(new Option('Vlastní mapování', 'custom'));
mappingPresetNode.querySelector('[value="custom"]').disabled = true;
const mappingPresets = {
  beat: { energy: 'Generator energy', motion: 'Layer motion', brightness: 'Palette brightness', pulse: 'Beat pulse', kick: 'Flash intensity', drop: 'Scene transition' },
  ambient: { energy: 'Generator energy', motion: 'Layer motion', brightness: 'Palette brightness', pulse: 'None', kick: 'None', drop: 'None' },
  wall: { energy: 'Master intensity', motion: 'Layer motion', brightness: 'Palette brightness', pulse: 'Beat pulse', kick: 'Flash intensity', drop: 'Scene transition' },
  minimal: { energy: 'Generator energy', motion: 'None', brightness: 'Palette brightness', pulse: 'None', kick: 'None', drop: 'None' }
};
function syncMappingControls() {
  mappingPanel.querySelectorAll('[data-mapping-signal]').forEach((select) => {
    audioProfile.mappings[select.dataset.mappingSignal] = select.value;
  });
  mappingPresetNode.value = Object.entries(mappingPresets).find(([, preset]) =>
    Object.entries(audioProfile.mappings).every(([signal, target]) => preset[signal] === target)
  )?.[0] || 'custom';
}
mappingPanel.addEventListener('change', (event) => {
  if (event.target.matches('[data-mapping-signal]')) syncMappingControls();
});
mappingPresetNode.addEventListener('change', () => {
  const preset = mappingPresets[mappingPresetNode.value];
  if (!preset) return;
  Object.entries(preset).forEach(([signal, target]) => {
    const select = mappingPanel.querySelector(`[data-mapping-signal="${signal}"]`);
    if (select) select.value = target;
    const controls = mappingSettings[signal];
    if (!controls) return;
    controls.curve.value = signal === 'kick' || signal === 'pulse' ? 'pulse' : 'smoothstep';
    controls.min.value = '0';
    controls.max.value = '1';
    controls.smoothing.value = signal === 'kick' || signal === 'pulse' ? '18' : '42';
  });
  syncMappingControls();
});
let replayFile = null;
let replayElement = null;
let calibratingUntil = 0;
const calibrateButton = document.createElement('button');
calibrateButton.textContent = 'Calibrate all bands';
calibrateButton.style.marginTop = '8px';
profileSelect?.parentElement?.append(calibrateButton);
const resetCalibrationButton = document.createElement('button');
resetCalibrationButton.textContent = 'Reset input calibration';
resetCalibrationButton.style.marginTop = '6px';
profileSelect?.parentElement?.append(resetCalibrationButton);
resetCalibrationButton.addEventListener('click', () => {
  try { localStorage.removeItem(calibrationStorageKey()); } catch {}
  adaptiveFloor = 0.04;
  subEnergyFloor = 0.012;
  lowMidEnergyFloor = 0.012;
  midEnergyFloor = 0.012;
  highMidEnergyFloor = 0.012;
  lowFluxFloor = 0.002;
  midFluxFloor = 0.002;
  highFluxFloor = 0.002;
  resetCalibrationButton.textContent = 'Calibration reset';
});
calibrateButton.addEventListener('click', () => {
  if (!analyser) { status.textContent = 'START AUDIO FIRST'; return; }
  calibratingUntil = performance.now() + 2500;
  status.textContent = 'CALIBRATION · KEEP QUIET';
});
replayButton.addEventListener('click', () => replayInput.click());
replayInput.addEventListener('change', () => {
  replayFile = replayInput.files?.[0] || null;
  if (replayFile) { replayButton.textContent = `Replay: ${replayFile.name}`; startButton.textContent = 'Start replay'; }
});

function readProfileFromControls() {
  audioProfile.name = profileSelect?.value || audioProfile.name;
  audioProfile.gain = Number($('gain')?.value || audioProfile.gain);
  audioProfile.gate = Number($('gate')?.value || audioProfile.gate);
  audioProfile.sensitivity = Number($('sensitivity')?.value || audioProfile.sensitivity);
  audioProfile.attack = Number($('attack')?.value || audioProfile.attack);
  audioProfile.release = Number($('release')?.value || audioProfile.release);
  audioProfile.strobeSafe = Boolean($('strobeSafe')?.checked);
  audioProfile.inputDeviceId = selectedDeviceId;
  audioProfile.eventThresholds = { ...eventThresholds };
  syncMappingControls();
  audioProfile.mappingSettings = Object.fromEntries(Object.entries(mappingSettings).map(([signal, controls]) => [signal, { curve: controls.curve.value, min: Number(controls.min.value), max: Number(controls.max.value), smoothing: Number(controls.smoothing.value) }]));
  return JSON.parse(JSON.stringify(audioProfile));
}

function applyProfile(profile) {
  if (!profile || typeof profile !== 'object') return;
  if (profileSelect && profile.name) profileSelect.value = profile.name;
  [['gain', profile.gain], ['gate', profile.gate], ['sensitivity', profile.sensitivity], ['attack', profile.attack], ['release', profile.release]].forEach(([id, value]) => { if (value != null && $(id)) $(id).value = value; });
  if ($('strobeSafe') && profile.strobeSafe != null) $('strobeSafe').checked = Boolean(profile.strobeSafe);
  if (profile.inputDeviceId) { selectedDeviceId = profile.inputDeviceId; inputSelect.value = selectedDeviceId; }
  Object.entries(profile.mappings || {}).forEach(([signal, target]) => { const select = mappingPanel.querySelector(`[data-mapping-signal="${signal}"]`); if (select && mappingTargets.includes(target)) select.value = target; });
  syncMappingControls();
  Object.entries(profile.mappingSettings || {}).forEach(([signal, settings]) => {
    const controls = mappingSettings[signal];
    if (!controls) return;
    if (settings.curve) controls.curve.value = settings.curve;
    if (settings.min != null) controls.min.value = settings.min;
    if (settings.max != null) controls.max.value = settings.max;
    if (settings.smoothing != null) controls.smoothing.value = settings.smoothing;
  });
  Object.entries(profile.eventThresholds || {}).forEach(([name, value]) => {
    if (!(name in eventThresholds)) return;
    eventThresholds[name] = clamp01(value);
    const input = thresholdPanel.querySelector(`[data-event-threshold="${name}"]`);
    if (input) {
      input.value = String(Math.round(eventThresholds[name] * 100));
      input.nextElementSibling.textContent = `${input.value}%`;
    }
  });
}

const builtInAnalysisProfiles = {
  'Club / LED wall': { name: 'Club / LED wall', gain: -1, gate: -54, sensitivity: 72, attack: 24, release: 180, strobeSafe: true },
  'Ambient / slow': { name: 'Ambient / slow', gain: 2, gate: -60, sensitivity: 48, attack: 70, release: 420, strobeSafe: true },
  'Fast strobe-safe': { name: 'Fast strobe-safe', gain: -3, gate: -48, sensitivity: 86, attack: 12, release: 110, strobeSafe: true }
};
profileSelect?.addEventListener('change', () => {
  const profile = builtInAnalysisProfiles[profileSelect.value];
  if (!profile) return;
  applyProfile(profile);
  status.textContent = `PROFILE · ${profile.name}`;
});

try { applyProfile(JSON.parse(localStorage.getItem(savedProfileKey) || 'null')); } catch {}
saveProfileButton.addEventListener('click', () => { const profile = readProfileFromControls(); localStorage.setItem(savedProfileKey, JSON.stringify({ ...profile, savedAt: new Date().toISOString() })); status.textContent = 'PROFILE · SAVED'; });
exportProfileButton.addEventListener('click', () => { const blob = new Blob([JSON.stringify(readProfileFromControls(), null, 2)], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'leddj-audio-analysis-profile.json'; link.click(); URL.revokeObjectURL(link.href); status.textContent = 'PROFILE · EXPORTED'; });

let audioContext = null;
let analyser = null;
let transientAnalyser = null;
let stream = null;
let sourceNode = null;
let inputGainNode = null;
let inputFilterNode = null;
let silentOutputNode = null;
let timeData = null;
let frequencyData = null;
let transientFrequencyData = null;
let previousSpectrum = null;
let previousTransientSpectrum = null;
let spectralWhiteningBaseline = null;
let whitenedSpectrum = null;
const analysisScheduler = createAudioAnalysisScheduler({
  tick: paint,
  intervalMs: 1000 / 30,
  onError(error) {
    console.warn('[audio-analysis] analysis tick failed', error);
    stopAudioAnalysis().then(() => {
      status.textContent = 'AUDIO ERROR · RESTART MICROPHONE';
      startButton.title = String(error?.message || error);
    }).catch(cleanupError => console.warn('[audio-analysis] cleanup failed', cleanupError));
  }
});
let audioStartBusy = false;
let lastBeatAt = 0;
let beatPeriodMs = 0;
let beatTimes = [];
let tempoConfidence = 0;
let phraseBeat = 0;
let adaptiveFloor = 0.04;
const signalState = { energy: 0, motion: 0, brightness: 0, pulse: 0, impact: 0, air: 0, groove: 0, beatPhase: 0, barPhase: 0, downbeat: 0, kick: 0, snare: 0, clap: 0, tom: 0, hihat: 0, vocal: 0, drop: 0 };
const bandRanges = {
  sub: [0, 0], low: [0, 0], lowMid: [0, 0], mid: [0, 0], highMid: [0, 0], high: [0, 0],
  subFlux: [0, 0], lowMidFlux: [0, 0], highMidFlux: [0, 0], vocal: [0, 0]
};
let bandRangeSampleRate = 0;
let bandRangeLength = 0;
let cycleBeat = 0;
let cycleLength = 128;
let beatInBar = 0;
let bar32 = 0;
let lastEnergy = 0;
let quietSince = 0;
let breakdownActive = false;
let downbeatConfidence = 0;
let lowFluxFloor = 0.002;
let midFluxFloor = 0.002;
let highFluxFloor = 0.002;
let kickCooldownUntil = 0;
let snareCooldownUntil = 0;
let dropCooldownUntil = 0;
const eventRefractoryMs = { kick: 120, snare: 140, clap: 90, tom: 110, hihat: 55, drop: 700 };
const bandBaselineHistory = { sub: [], lowMid: [], mid: [], highMid: [], high: [] };
const bandBaselineCache = { sub: 0, lowMid: 0, mid: 0, highMid: 0, high: 0 };
let subEnergyFloor = 0.012;
let lowMidEnergyFloor = 0.012;
let midEnergyFloor = 0.012;
let highMidEnergyFloor = 0.012;
const energyHistory = [];
const eventHistoryValues = [];
const eventHistoryColors = [];
const eventKinds = ['kick', 'snare', 'clap', 'tom', 'hihat', 'drop'];
const eventMachines = Object.fromEntries(eventKinds.map((name) => [name, { previous: 0, candidate: null, refractoryUntil: 0 }]));
const eventColors = ['#ffad65', '#9d7cff', '#f3d36b', '#e77cff', '#36d9e8', '#ff5a78'];
let sectionState = 'WAITING';
let lastSectionChangeAt = 0;
let sectionCandidate = 'WAITING';
let sectionCandidateCount = 0;
let tempoAuto = true;
let manualBpm = 120;
const tapTempoTimes = [];
let beatPhaseOffsetMs = 0;
const tempoCandidateHistory = [];
const tempoEnvelopeHistory = [];
const tempoEnvelopeTimeHistory = [];
const tempoEventTimes = [];
let tempoEventLocked = false;
let lastAutocorrelationAt = 0;
let autocorrelationConfidence = 0;
let phraseLockConfidence = 0;
let phraseLockConfirmed = false;
let phraseLockCandidateBars = 0;
const beatEnergyHistory = [];
let phraseBoundaryConfidence = 0;
const previousBandEnergy = { sub: 0, lowMid: 0, mid: 0, highMid: 0 };
const onsetHistory = [];
const displaySignals = { kick: 0, snare: 0, clap: 0, tom: 0, hihat: 0, vocal: 0, drop: 0 };

const beat128Panel = document.createElement('section');
beat128Panel.className = 'cycle-controls';
beat128Panel.style.marginTop = '12px';
beat128Panel.innerHTML = '<h2>Beat intelligence + cycle <span id="cycleState" class="status">WAITING FOR DOWNBEAT</span></h2><div style="display:flex;align-items:baseline;gap:18px;flex-wrap:wrap"><strong id="cycleBeat" style="font-size:34px">—</strong><span id="cycleBar" class="muted">bar — / 32 · beat — / 4</span><span id="downbeatConfidence" class="muted">downbeat confidence 0%</span></div><div class="progress"><i id="cycleProgress" style="width:0"></i></div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px"><label class="muted">Cycle length <select id="cycleLength"><option value="4">4 beats</option><option value="16">16 beats</option><option value="32">32 beats</option><option value="64">64 beats</option><option value="128" selected>128 beats</option></select></label><button id="setBeatOne">Set beat 1 now</button><label class="check"><input id="autoReanchor" type="checkbox" checked> Auto re-anchor after drop</label></div><p class="muted">Stejný beat tracker řídí krátkou i dlouhou logiku. Po dropu může automaticky ukotvit nový Beat 1.</p>';
document.querySelector('#beatState')?.closest('.panel')?.append(beat128Panel);
const phraseSummary = document.createElement('div');
phraseSummary.className = 'muted';
phraseSummary.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid var(--line)';
phraseSummary.textContent = 'Phrase 1/4 · čekám na první beat';
beat128Panel.append(phraseSummary);
const structureSummary = document.createElement('div');
structureSummary.className = 'muted';
structureSummary.style.cssText = 'margin-top:5px';
structureSummary.textContent = 'Structure · waiting';
beat128Panel.append(structureSummary);
const structureTimeline = document.createElement('div');
structureTimeline.style.cssText = 'display:flex;align-items:end;gap:3px;height:38px;margin-top:8px;padding:5px 0';
structureTimeline.title = 'Structure history: vývoj průměrné energie v čase; starší data vlevo, aktuální vpravo.';
for (let i = 0; i < 32; i += 1) {
  const bar = document.createElement('i');
  bar.style.cssText = 'flex:1;min-height:3px;border-radius:3px;background:linear-gradient(#9d7cff,#36d9e8);opacity:.7';
  structureTimeline.append(bar);
}
const structureBars = [...structureTimeline.children];
beat128Panel.append(structureTimeline);
const structureEvent = document.createElement('div');
structureEvent.className = 'muted';
structureEvent.textContent = 'Structure history · energie v čase · starší vlevo → aktuální vpravo';
beat128Panel.append(structureEvent);
const tempoControls = document.createElement('div');
tempoControls.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:9px';
tempoControls.innerHTML = '<label class="check" style="margin:0"><input id="tempoAuto" type="checkbox" checked> Auto BPM</label><label class="muted">Manual BPM <input id="manualBpm" type="number" min="40" max="240" step="0.1" value="120" style="width:74px"></label><button id="tapTempo" type="button">Tap tempo</button>';
beat128Panel.append(tempoControls);
const tempoAutoNode = tempoControls.querySelector('#tempoAuto');
const manualBpmNode = tempoControls.querySelector('#manualBpm');
tempoAutoNode.addEventListener('change', () => { tempoAuto = tempoAutoNode.checked; if (!tempoAuto) beatPeriodMs = 60000 / manualBpm; });
manualBpmNode.addEventListener('change', () => { manualBpm = Math.max(40, Math.min(240, Number(manualBpmNode.value) || 120)); if (!tempoAuto) beatPeriodMs = 60000 / manualBpm; });
tempoControls.querySelector('#tapTempo').addEventListener('click', () => {
  const now = performance.now();
  tapTempoTimes.push(now);
  while (tapTempoTimes.length > 5) tapTempoTimes.shift();
  if (tapTempoTimes.length >= 2) {
    const intervals = tapTempoTimes.slice(1).map((time, index) => time - tapTempoTimes[index]);
    const average = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
    manualBpm = Math.max(40, Math.min(240, 60000 / average));
    manualBpmNode.value = manualBpm.toFixed(1);
    tempoAuto = false;
    tempoAutoNode.checked = false;
    beatPeriodMs = 60000 / manualBpm;
    tempoConfidence = 1;
  }
});
const phaseControls = document.createElement('div');
phaseControls.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:7px';
phaseControls.innerHTML = '<span class="muted">Phase nudge</span><button id="phaseNudgeBack" type="button">−25 ms</button><button id="phaseNudgeForward" type="button">+25 ms</button><span id="phaseOffset" class="muted">0 ms</span><button id="manualDropBeat" type="button">Mark drop / Beat 1</button>';
beat128Panel.append(phaseControls);
const phaseOffsetNode = phaseControls.querySelector('#phaseOffset');
function nudgeBeatPhase(delta) {
  beatPhaseOffsetMs += delta;
  if (lastBeatAt > 0) lastBeatAt += delta;
  phaseOffsetNode.textContent = `${beatPhaseOffsetMs > 0 ? '+' : ''}${beatPhaseOffsetMs} ms`;
}
phaseControls.querySelector('#phaseNudgeBack').addEventListener('click', () => nudgeBeatPhase(-25));
phaseControls.querySelector('#phaseNudgeForward').addEventListener('click', () => nudgeBeatPhase(25));
phaseControls.querySelector('#manualDropBeat').addEventListener('click', () => setBeatOne(performance.now(), 1, 'drop'));
const tempoCandidatesSummary = document.createElement('div');
tempoCandidatesSummary.className = 'muted';
tempoCandidatesSummary.style.cssText = 'margin-top:5px';
tempoCandidatesSummary.textContent = 'Tempo candidates · waiting';
beat128Panel.append(tempoCandidatesSummary);
const eventTimeline = document.createElement('div');
eventTimeline.style.cssText = 'display:flex;gap:2px;height:18px;margin-top:5px';
for (let i = 0; i < 64; i += 1) {
  const marker = document.createElement('i');
  marker.style.cssText = 'flex:1;border-radius:2px;background:#1b283b;opacity:.8';
  eventTimeline.append(marker);
}
const eventMarkers = [...eventTimeline.children];
beat128Panel.append(eventTimeline);
const eventTimelineLabel = document.createElement('div');
eventTimelineLabel.className = 'muted';
eventTimelineLabel.textContent = 'Event history · starší vlevo → aktuální vpravo';
beat128Panel.append(eventTimelineLabel);
const eventLegend = document.createElement('div');
eventLegend.style.cssText = 'display:flex;gap:9px;flex-wrap:wrap;margin-top:4px;font-size:10px;color:var(--muted)';
eventLegend.innerHTML = '<span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#ffad65"></i> Kick</span><span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#9d7cff"></i> Snare</span><span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#f3d36b"></i> Clap</span><span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#e77cff"></i> Tom</span><span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#36d9e8"></i> Hi-hat</span><span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#ff5a78"></i> Drop</span>';
beat128Panel.append(eventLegend);
const cycleLengthSelect = $('cycleLength');
cycleLengthSelect?.addEventListener('change', () => { cycleLength = Number(cycleLengthSelect.value) || 128; setBeatOne(performance.now(), 1, 'manual'); });
const paintControls = {
  gate: $('gate'),
  sensitivity: $('sensitivity'),
  adaptive: $('adaptive'),
  autoReanchor: $('autoReanchor'),
  rms: $('rms'),
  peak: $('peak'),
  lufs: $('lufs'),
  clip: $('clip'),
  analyzerStatus: $('analyzerStatus'),
  cycleState: $('cycleState'),
  beatConfidence: $('beatConfidence'),
  phrase: $('phrase'),
  beatProgress: $('beatProgress')
};

function renderBeat128(state = {}) {
  phraseLockConfidence = clamp01(tempoConfidence * 0.58 + downbeatConfidence * 0.42);
  if (!isAudioUiVisible()) return;
  const cycleBars = Math.max(1, cycleLength / 4);
  $('cycleBeat').textContent = state.beat ? `Beat ${state.beat} / ${cycleLength}` : '—';
  $('cycleBar').textContent = state.beat ? `bar ${state.bar} / ${cycleBars} · beat ${state.beatInBar} / 4` : `bar — / ${cycleBars} · beat — / 4`;
  $('cycleProgress').style.width = `${state.beat ? Math.round(state.beat / cycleLength * 100) : 0}%`;
  $('downbeatConfidence').textContent = `downbeat confidence ${Math.round(clamp01(state.confidence) * 100)}%`;
  phraseSummary.textContent = state.beat ? `Phrase ${Math.floor((state.beat - 1) / 16) + 1}/${Math.max(1, Math.ceil(cycleLength / 16))} · ${state.beatInBar === 1 ? 'downbeat' : `beat ${state.beatInBar}`} · ${phraseLockConfirmed ? 'LOCKED' : 'SEARCHING'} ${Math.round(phraseLockConfidence * 100)}% · boundary ${Math.round(phraseBoundaryConfidence * 100)}%` : 'Phrase 1/4 · čekám na první beat';
  for (let index = 0; index < beatMeter.children.length; index += 1) {
    const bar = beatMeter.children[index];
    const active = state.beat && index === ((state.beat - 1) % beatMeter.children.length);
    bar.style.height = `${active ? 100 : (index % 4 === 0 ? 46 : 24)}%`;
    bar.style.opacity = active ? '1' : '0.42';
  }
}

function updateStructure(now, energy, kick, motion, brightness) {
  energyHistory.push(energy);
  if (energyHistory.length > 120) energyHistory.shift();
  if (energyHistory.length < 24 || now - lastSectionChangeAt < 250) return;
  let recentSum = 0;
  let previousSum = 0;
  const recentStart = energyHistory.length - 8;
  const previousStart = energyHistory.length - 24;
  for (let index = previousStart; index < recentStart; index += 1) previousSum += energyHistory[index];
  for (let index = recentStart; index < energyHistory.length; index += 1) recentSum += energyHistory[index];
  const recent = recentSum / 8;
  const previous = previousSum / 16;
  const rise = recent - previous;
  const novelty = clamp01(Math.abs(energy - lastEnergy) * 4 + Math.abs(brightness - signalState.brightness) * 2 + motion * 0.18);
  const next = classifySection({ recentEnergy: recent, previousEnergy: previous, motion, novelty, kick });
  if (next !== sectionState) {
    if (sectionCandidate === next) sectionCandidateCount += 1;
    else { sectionCandidate = next; sectionCandidateCount = 1; }
    if (sectionCandidateCount >= 6 && now - lastSectionChangeAt > 500) {
      sectionState = next;
      lastSectionChangeAt = now;
      sectionCandidateCount = 0;
    }
  } else {
    sectionCandidate = sectionState;
    sectionCandidateCount = 0;
  }
  if (!isAudioUiVisible()) return;
  const structureConfidence = clamp01(sectionCandidateCount / 6);
  if (lastSectionChangeAt > 0) structureEvent.textContent = `Structure history · ${sectionState} confirmed`;
  structureSummary.textContent = `Structure · ${sectionState} · energy ${Math.round(recent * 100)}% · novelty ${Math.round(novelty * 100)}%${structureConfidence > 0 ? ` · next ${sectionCandidate} ${Math.round(structureConfidence * 100)}%` : ''}`;
  const buckets = 32;
  for (let index = 0; index < structureBars.length; index += 1) {
    const bar = structureBars[index];
    const start = Math.floor(index / buckets * energyHistory.length);
    const end = Math.max(start + 1, Math.floor((index + 1) / buckets * energyHistory.length));
    let bucketSum = 0;
    for (let cursor = start; cursor < end; cursor += 1) bucketSum += energyHistory[cursor];
    const value = bucketSum / Math.max(1, end - start);
    bar.style.height = `${Math.max(8, Math.round(clamp01(value) * 100))}%`;
    bar.style.opacity = index === buckets - 1 ? '1' : '.72';
  }
}

function updateEventTimeline(kick, snare, clap, tom, hihat, drop) {
  let strongestValue = 0;
  let strongestColor = '#1b283b';
  for (let index = 0; index < eventKinds.length; index += 1) {
    const value = Number(index === 0 ? kick : index === 1 ? snare : index === 2 ? clap : index === 3 ? tom : index === 4 ? hihat : drop) || 0;
    if (value > strongestValue) {
      strongestValue = value;
      strongestColor = eventColors[index];
    }
  }
  eventHistoryValues.push(strongestValue);
  eventHistoryColors.push(strongestColor);
  if (eventHistoryValues.length > 64) {
    eventHistoryValues.shift();
    eventHistoryColors.shift();
  }
  if (!isAudioUiVisible()) return;
  for (let index = 0; index < eventMarkers.length; index += 1) {
    const marker = eventMarkers[index];
    const value = eventHistoryValues[index];
    marker.style.background = eventHistoryColors[index] || '#1b283b';
    marker.style.opacity = index < eventHistoryValues.length ? `${Math.max(.25, Math.min(1, .28 + value * .72))}` : '.35';
  }
}

function renderImportedAnalysis(samples) {
  const recent = samples.slice(-64);
  const colors = { kick: '#ffad65', snare: '#9d7cff', clap: '#f3d36b', tom: '#e77cff', hihat: '#36d9e8', drop: '#ff5a78' };
  for (let index = 0; index < eventMarkers.length; index += 1) {
    const marker = eventMarkers[index];
    const sample = recent[index];
    if (!sample) { marker.style.background = '#1b283b'; marker.style.opacity = '.35'; continue; }
    const strongest = Object.entries({ kick: sample.kick, snare: sample.snare, clap: sample.clap, tom: sample.tom, hihat: sample.hihat, drop: sample.drop }).reduce((best, item) => item[1] > best[1] ? item : best, ['none', 0]);
    marker.style.background = colors[strongest[0]] || '#1b283b';
    marker.style.opacity = `${Math.max(.25, Math.min(1, .28 + Number(strongest[1] || 0) * .72))}`;
  }
  for (let index = 0; index < structureBars.length; index += 1) {
    const bar = structureBars[index];
    const start = Math.floor(index / 32 * recent.length);
    const end = Math.max(start + 1, Math.floor((index + 1) / 32 * recent.length));
    const values = recent.slice(start, end).map((sample) => Number(sample.energy || 0));
    const average = values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
    bar.style.height = `${Math.max(8, Math.round(clamp01(average) * 100))}%`;
    bar.style.opacity = index === 31 ? '1' : '.72';
  }
  const last = recent[recent.length - 1];
  structureEvent.textContent = `Imported timeline · ${last?.section || 'unknown'} · ${recent.length} samples`;
}

function setBeatOne(now = performance.now(), confidence = 1, reason = 'manual') {
  cycleBeat = 1;
  beatInBar = 1;
  bar32 = 1;
  lastBeatAt = now;
  downbeatConfidence = confidence;
  breakdownActive = false;
  $('cycleState').textContent = reason === 'drop' ? 'RE-ANCHORED AFTER DROP' : 'LOCKED · BEAT 1';
  renderBeat128({ beat: cycleBeat, bar: bar32, beatInBar, confidence: downbeatConfidence });
}

function advanceBeat(now, confidence = 0.5, updateTempo = true, downbeat = false) {
  if (downbeat || cycleBeat === 0) { setBeatOne(now, confidence, downbeat ? 'drop' : 'auto'); return; }
  if (updateTempo && tempoAuto && lastBeatAt > 0) {
    const interval = now - lastBeatAt;
    if (interval > 300 && interval < 1500) {
      beatTimes.push(interval);
      if (beatTimes.length > 8) beatTimes.shift();
      const normalizedInterval = interval < 350 ? interval * 2 : (interval > 900 ? interval / 2 : interval);
      const candidateBpm = Math.round(60000 / normalizedInterval * 10) / 10;
      tempoCandidateHistory.push(candidateBpm);
      if (tempoCandidateHistory.length > 20) tempoCandidateHistory.shift();
      const candidateCounts = new Map();
      tempoCandidateHistory.forEach((candidate) => {
        const rounded = Math.round(candidate);
        candidateCounts.set(rounded, (candidateCounts.get(rounded) || 0) + 1);
      });
      const candidates = [...candidateCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([bpm]) => `${bpm} BPM`);
      if (isAudioUiVisible()) tempoCandidatesSummary.textContent = `Tempo candidates · ${candidates.join(' · ') || 'waiting'}`;
      const sorted = [...beatTimes, normalizedInterval].filter((value) => value >= 350 && value <= 900).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const deviations = sorted.map((value) => Math.abs(value - median)).sort((a, b) => a - b);
      const mad = deviations[Math.floor(deviations.length / 2)] || 0;
       const consistent = !beatPeriodMs || Math.abs(normalizedInterval - beatPeriodMs) < beatPeriodMs * 0.12;
      if (consistent) {
         beatPeriodMs = smooth(beatPeriodMs || median, median, 0.06);
        tempoConfidence = smooth(tempoConfidence, clamp01(1 - mad / Math.max(1, median * 0.22)), 0.2);
      }
    }
  }
  lastBeatAt = now;
  cycleBeat = cycleBeat >= cycleLength ? 1 : cycleBeat + 1;
  beatInBar = beatInBar >= 4 ? 1 : beatInBar + 1;
  if (beatInBar === 1) bar32 = bar32 >= cycleLength / 4 ? 1 : bar32 + 1;
  downbeatConfidence = smooth(downbeatConfidence, confidence, 0.25);
  renderBeat128({ beat: cycleBeat, bar: bar32, beatInBar, confidence: downbeatConfidence });
}

$('setBeatOne').addEventListener('click', () => setBeatOne(performance.now(), 1, 'manual'));

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = waveCanvas.getBoundingClientRect();
  waveCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
  waveCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
  wave.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function clamp01(value) { return Math.max(0, Math.min(1, Number(value) || 0)); }
function dbToGain(db) { return 10 ** (Number(db || 0) / 20); }
function smooth(previous, next, amount = 0.18) { return previous + (next - previous) * amount; }
function applyEventThreshold(value, threshold) {
  const normalized = clamp01((value - threshold) / Math.max(0.05, 1 - threshold));
  return normalized * normalized * (3 - 2 * normalized);
}

function harmonicityFromFlatness(flatness, harmonicGain = 1.35) {
  return clamp01(1 - clamp01(flatness) * harmonicGain);
}

function percussiveActivity(flux, zeroCrossingRate, fluxWeight = 0.65) {
  const weightedFlux = clamp01(flux) * clamp01(fluxWeight);
  const weightedNoise = clamp01(zeroCrossingRate * 7) * (1 - clamp01(fluxWeight));
  return clamp01(weightedFlux + weightedNoise);
}

function vocalPresence(midEnergy, harmonicity, flux, midGain = 2.2, fluxSuppression = 1.4) {
  return clamp01(midEnergy * midGain) * clamp01(harmonicity) * (1 - clamp01(flux * fluxSuppression));
}

function classifySection({ recentEnergy, previousEnergy, motion, novelty, kick }) {
  const recent = clamp01(recentEnergy);
  const rise = Number(recentEnergy) - Number(previousEnergy);
  if (recent < 0.14) return 'BREAK';
  if (rise > 0.18 && kick > 0.48 && novelty > 0.2) return 'DROP';
  if (rise > 0.12 && (motion > 0.24 || novelty > 0.24)) return 'BUILD';
  return 'GROOVE';
}

function adaptiveEventThreshold(baseThreshold, noiseFloor, sensitivity = 0.72) {
  const base = clamp01(baseThreshold);
  const floor = clamp01(noiseFloor);
  const sensitivityFactor = 1.15 - clamp01(sensitivity) * 0.45;
  return clamp01(Math.max(base * 0.42, (base + floor * 0.55) * sensitivityFactor));
}

function robustBandBaseline(name, value, fallback) {
  const history = bandBaselineHistory[name];
  if (!history) return Math.max(0.001, fallback);
  history.push(Number(value) || 0);
  if (history.length > 45) history.shift();
  if (bandBaselineCache[name] > 0 && history.length % 6 !== 0 && history.length >= 8) return bandBaselineCache[name];
  const sorted = [...history].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] || fallback;
  const deviations = sorted.map((item) => Math.abs(item - median)).sort((a, b) => a - b);
  const mad = deviations[Math.floor(deviations.length / 2)] || 0;
  bandBaselineCache[name] = Math.max(0.001, median + mad * 1.4826);
  return bandBaselineCache[name];
}

function resolveEventPulse(name, value, now, threshold) {
  const machine = eventMachines[name];
  if (!machine) return 0;
  const current = clamp01(value);
  const onThreshold = clamp01(threshold);
  const offThreshold = onThreshold * 0.72;
  let pulse = 0;
  if (current >= onThreshold && current >= machine.previous) {
    if (!machine.candidate || current >= machine.candidate.value) machine.candidate = { value: current, at: now };
  } else if (machine.candidate && current <= offThreshold) {
    if (machine.candidate.value >= onThreshold && now >= machine.refractoryUntil) {
      pulse = machine.candidate.value;
      machine.refractoryUntil = now + (eventRefractoryMs[name] || 100);
    }
    machine.candidate = null;
  }
  machine.previous = current;
  return pulse;
}

function ensureBandRanges() {
  const sampleRate = audioContext?.sampleRate || 0;
  const length = frequencyData?.length || 0;
  if (sampleRate === bandRangeSampleRate && length === bandRangeLength) return;
  bandRangeSampleRate = sampleRate;
  bandRangeLength = length;
  const nyquist = sampleRate / 2;
  const makeRange = (lowHz, highHz, minBin = 0) => [
    Math.max(minBin, Math.floor(lowHz / nyquist * length)),
    Math.min(Math.max(minBin, length - 1), Math.ceil(highHz / nyquist * length))
  ];
  bandRanges.sub = makeRange(35, 140);
  bandRanges.low = makeRange(140, 220);
  bandRanges.lowMid = makeRange(220, 500);
  bandRanges.mid = makeRange(500, 1500);
  bandRanges.highMid = makeRange(1500, 8000);
  bandRanges.high = makeRange(8000, 16000);
  bandRanges.subFlux = makeRange(35, 160);
  bandRanges.lowMidFlux = makeRange(160, 600);
  bandRanges.highMidFlux = makeRange(1500, 9000);
  bandRanges.vocal = makeRange(300, 3000, 1);
}

function bandEnergy(range) {
  const low = range[0];
  const high = range[1];
  let sum = 0;
  for (let i = low; i <= high; i += 1) sum += frequencyData[i] / 255;
  return sum / Math.max(1, high - low + 1);
}

function bandFlux(range) {
  const low = range[0];
  const high = range[1];
  let flux = 0;
  for (let i = low; i <= high; i += 1) flux += Math.max(0, frequencyData[i] / 255 - (previousSpectrum?.[i] || 0));
  return flux / Math.max(1, high - low + 1);
}

function updateSpectralWhitening() {
  if (!frequencyData) return;
  if (!spectralWhiteningBaseline || spectralWhiteningBaseline.length !== frequencyData.length) {
    spectralWhiteningBaseline = new Float32Array(frequencyData.length);
    whitenedSpectrum = new Float32Array(frequencyData.length);
  }
  for (let i = 1; i < frequencyData.length; i += 1) {
    const current = frequencyData[i] / 255;
    const previous = spectralWhiteningBaseline[i];
    const baseline = previous > 0 ? smooth(previous, current, current < previous ? 0.08 : 0.012) : current;
    spectralWhiteningBaseline[i] = baseline;
    whitenedSpectrum[i] = clamp01((current - baseline) / Math.max(0.035, baseline) * 0.7);
  }
}

function whitenedBandEnergy(range) {
  if (!whitenedSpectrum) return 0;
  const low = range[0];
  const high = Math.min(range[1], whitenedSpectrum.length - 1);
  let sum = 0;
  for (let i = low; i <= high; i += 1) sum += whitenedSpectrum[i];
  return sum / Math.max(1, high - low + 1);
}

function bandFlatness(range) {
  const low = range[0];
  const high = range[1];
  let logSum = 0;
  let arithmeticSum = 0;
  let count = 0;
  for (let i = low; i <= high; i += 1) {
    const magnitude = Math.max(1 / 255, frequencyData[i] / 255);
    logSum += Math.log(magnitude);
    arithmeticSum += magnitude;
    count += 1;
  }
  if (!count || arithmeticSum <= 0) return 1;
  return Math.exp(logSum / count) / (arithmeticSum / count);
}

function spectralFeatures() {
  let weighted = 0;
  let total = 0;
  for (let i = 1; i < frequencyData.length; i += 1) {
    const magnitude = frequencyData[i] / 255;
    const frequency = spectrumFrequencyScale?.[i] ?? (i / frequencyData.length * (audioContext.sampleRate / 2));
    weighted += frequency * magnitude;
    total += magnitude;
  }
  let crossings = 0;
  for (let i = 1; i < timeData.length; i += 1) if ((timeData[i - 1] < 0) !== (timeData[i] < 0)) crossings += 1;
  return {
    centroid: total > 0 ? weighted / total : 0,
    zeroCrossingRate: crossings / Math.max(1, timeData.length - 1)
  };
}

function updateAutocorrelationTempo(now, onset) {
  tempoEnvelopeHistory.push(clamp01(onset));
  tempoEnvelopeTimeHistory.push(now);
  if (tempoEnvelopeHistory.length > 240) tempoEnvelopeHistory.shift();
  if (tempoEnvelopeTimeHistory.length > 240) tempoEnvelopeTimeHistory.shift();
  if (!tempoAuto || tempoEnvelopeHistory.length < 60 || now - lastAutocorrelationAt < 500) return;
  lastAutocorrelationAt = now;
  let bestLag = 0;
  let bestScore = 0;
  const lagScores = [];
  const lagPeriods = [];
  const minLag = 10;
  const maxLag = Math.min(36, Math.floor(tempoEnvelopeHistory.length / 3));
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let score = 0;
    let energy = 0;
    let timeDelta = 0;
    let timeCount = 0;
    for (let i = lag; i < tempoEnvelopeHistory.length; i += 1) {
      const current = tempoEnvelopeHistory[i];
      const delayed = tempoEnvelopeHistory[i - lag];
      score += current * delayed;
      energy += current * current;
      const delta = tempoEnvelopeTimeHistory[i] - tempoEnvelopeTimeHistory[i - lag];
      if (Number.isFinite(delta) && delta > 0) { timeDelta += delta; timeCount += 1; }
    }
    const normalizedScore = energy > 0.001 ? score / energy : 0;
    lagScores[lag] = normalizedScore;
    lagPeriods[lag] = timeCount ? timeDelta / timeCount : 0;
    if (normalizedScore > bestScore) { bestScore = normalizedScore; bestLag = lag; }
  }
  if (!bestLag || bestScore < 0.12) return;
  const strongestScore = bestScore;
  const strongTempoLags = [];
  for (let lag = minLag + 1; lag < maxLag; lag += 1) {
    const score = lagScores[lag];
    const bpm = lagPeriods[lag] ? 60000 / lagPeriods[lag] : 0;
    if (score >= strongestScore * 0.88 && score >= lagScores[lag - 1] && score >= lagScores[lag + 1] && bpm >= 120 && bpm <= 190) {
      strongTempoLags.push(lag);
    }
  }
  if (strongTempoLags.length) {
    bestLag = Math.min(...strongTempoLags);
    bestScore = lagScores[bestLag];
  }
  const leftScore = lagScores[bestLag - 1] ?? bestScore;
  const rightScore = lagScores[bestLag + 1] ?? bestScore;
  const curvature = leftScore - 2 * bestScore + rightScore;
  const interpolation = curvature < -0.000001
    ? Math.max(-0.5, Math.min(0.5, 0.5 * (leftScore - rightScore) / curvature))
    : 0;
  const leftPeriod = lagPeriods[bestLag - 1] || lagPeriods[bestLag];
  const rightPeriod = lagPeriods[bestLag + 1] || lagPeriods[bestLag];
  const candidatePeriod = Math.max(1, (lagPeriods[bestLag] || 0) + interpolation * (rightPeriod - leftPeriod) * 0.5);
  const candidateBpm = 60000 / candidatePeriod;
  if (candidateBpm < 55 || candidateBpm > 190) return;
  tempoCandidateHistory.push(candidateBpm);
  if (tempoCandidateHistory.length > 20) tempoCandidateHistory.shift();
  const recentCandidates = tempoCandidateHistory.slice(-7).sort((a, b) => a - b);
  const stableBpm = recentCandidates[Math.floor(recentCandidates.length / 2)] || candidateBpm;
  const stablePeriod = 60000 / stableBpm;
  const currentBpm = beatPeriodMs ? 60000 / beatPeriodMs : 0;
  const deviation = currentBpm ? Math.abs(stableBpm - currentBpm) / currentBpm : 0;
  const agreeingCandidates = tempoCandidateHistory.filter((value) => Math.abs(value - stableBpm) / stableBpm < 0.08).length;
  const stableEnough = !beatPeriodMs || deviation < 0.06 || (agreeingCandidates >= 5 && bestScore > 0.32);
  if (stableEnough) beatPeriodMs = smooth(beatPeriodMs || stablePeriod, stablePeriod, 0.035);
  autocorrelationConfidence = smooth(autocorrelationConfidence, clamp01((bestScore - 0.12) * 1.8), 0.2);
  tempoConfidence = smooth(tempoConfidence, autocorrelationConfidence, 0.16);
}

function updateValue(name, value) {
  if (!isAudioUiVisible()) return;
  const normalized = clamp01(value);
  const ui = signalUi[name];
  if (!ui) return;
  const width = `${Math.round(normalized * 100)}%`;
  const text = normalized.toFixed(2);
  if (ui.lastWidth !== width) {
    ui.lastWidth = width;
    ui.bar.style.width = width;
  }
  if (ui.output && ui.lastText !== text) {
    ui.lastText = text;
    ui.output.textContent = text;
  }
}

function updateBandUi(values, floors) {
  let totalActive = 0;
  for (let index = 0; index < bandNames.length; index += 1) {
    const name = bandNames[index];
    totalActive += Math.max(0, values[name] - (floors[name] || 0) * 1.18);
  }
  for (let index = 0; index < bandNames.length; index += 1) {
    const name = bandNames[index];
    const value = values[name];
    const ui = bandUi[name];
    if (!ui) continue;
    const active = Math.max(0, value - (floors[name] || 0) * 1.18);
    const share = totalActive > 0.001 ? active / totalActive : 0;
    const compressed = Math.log1p(active * 14) / Math.log(15);
    const target = clamp01(share * 0.72 + compressed * 0.28);
    const previous = bandDisplayValues[name] || 0;
    const displayValue = smooth(previous, target, target >= previous ? 0.16 : 0.075);
    bandDisplayValues[name] = displayValue;
    if (!isAudioUiVisible()) continue;
    ui.bar.style.width = `${Math.round(displayValue * 100)}%`;
    ui.energy.textContent = value.toFixed(2);
    ui.floor.textContent = (floors[name] || 0).toFixed(2);
  }
}

function updateDiagnostics(now, rmsDb, confidence, analysisCost = 0) {
  diagnosticFrameCount += 1;
  if (now - diagnosticLastAt < 500) return;
  if (!isAudioUiVisible()) { diagnosticLastAt = now; diagnosticFrameCount = 0; return; }
  const seconds = Math.max(0.001, (now - diagnosticLastAt) / 1000);
  diagnosticValues.fps.textContent = `${Math.round(diagnosticFrameCount / seconds)} FPS`;
  diagnosticValues.sampleRate.textContent = audioContext ? `${audioContext.sampleRate} Hz` : '—';
  diagnosticValues.latency.textContent = audioContext ? `${Math.round((audioContext.baseLatency || 0) * 1000)} ms` : '—';
  diagnosticValues.cost.textContent = `${analysisCost.toFixed(2)} ms`;
  diagnosticValues.confidence.textContent = `${Math.round(clamp01(confidence) * 100)}%`;
  const levelQuality = clamp01((rmsDb + 60) / 42);
  const quality = clamp01(levelQuality * 0.62 + clamp01(tempoConfidence) * 0.28 + (rmsDb < -3 ? 0.1 : 0));
  diagnosticValues.quality.textContent = `${Math.round(quality * 100)}%`;
  const performanceAdvice = analysisCost > 12 ? 'Analysis heavy · use Balanced or Low latency' : (analysisCost > 7 ? 'Analysis elevated · monitor FPS' : '');
  diagnosticValues.advice.textContent = performanceAdvice || (rmsDb < -45 ? 'Input is too quiet · raise gain' : (rmsDb > -3 ? 'Input is hot · lower gain' : (tempoConfidence < 0.25 && beatTimes.length > 3 ? 'Tempo unstable · use Tap tempo' : 'Signal looks healthy')));
  diagnosticValues.input.textContent = replayFile ? 'Replay file' : (inputSelect.selectedOptions[0]?.textContent || 'Default input');
  diagnosticLastAt = now;
  diagnosticFrameCount = 0;
}

function updateStableEventValue(name, value) {
  const target = clamp01(value);
  const previous = displaySignals[name] || 0;
  const delta = target - previous;
  const deadbanded = Math.abs(delta) < 0.025 ? previous : target;
  const attackMs = Number($('attack')?.value || 24);
  const releaseMs = Number($('release')?.value || 180);
  const amount = deadbanded > previous
    ? clamp01(0.06 + (200 - Math.min(200, attackMs)) / 500)
    : clamp01(0.025 + (1000 - Math.min(1000, releaseMs)) / 2200);
  displaySignals[name] = smooth(previous, deadbanded, amount);
  updateValue(name, displaySignals[name]);
}

function renderEventConfidence(confidence) {
  if (!isAudioUiVisible()) return;
  const pct = (value) => `${Math.round(clamp01(value) * 100)}%`;
  eventConfidenceSummary.textContent = `Confidence · kick ${pct(confidence.kick)} · snare ${pct(confidence.snare)} · clap ${pct(confidence.clap)} · tom ${pct(confidence.tom)} · hi-hat ${pct(confidence.hihat)}`;
}

function publishAnalysisState(now, values) {
  window.leddjAudioAnalysisState = Object.freeze({
    timestamp: now,
    bpm: values.bpm,
    beat: cycleBeat,
    beatInBar,
    phraseBeat,
    cycleLength,
    tempoConfidence,
    autocorrelationConfidence,
    phraseLockConfidence,
    phraseLockConfirmed,
    phraseBoundaryConfidence,
    section: sectionState,
    energy: signalState.energy,
    motion: signalState.motion,
    brightness: signalState.brightness,
    pulse: signalState.pulse,
    kick: values.kick,
    snare: values.snare,
    clap: values.clap,
    tom: values.tom,
    hihat: values.hihat,
    vocal: values.vocal,
    drop: values.drop,
    confidence: values.confidence,
    eventConfidence: values.eventConfidence
  });
}

const mappedSmoothingState = {};
const audioBridgePeaks = createAudioBridgePeaks();
let lastAudioBridgeAt = -Infinity;
let nextAudioBridgeAt = -Infinity;
let lastAudioBridgeSnapshotAt = -Infinity;
let lastAudioBpmAt = -Infinity;
let lastAudioBpmSnapshotAt = -Infinity;
let lastAudioBridgeEnabled = null;
let lastAudioBridgePreset = null;
function publishAudioBridge(now, mapped, force = false, analysis = {}, signals = {}) {
  const mappingPreset = mappingPresetNode?.value || 'beat';
  const stateChanged = audioBridgeEnabled !== lastAudioBridgeEnabled || mappingPreset !== lastAudioBridgePreset;
  // Keep active modulation responsive; idle links only need a slow status heartbeat.
  audioBridgePeaks.observe(signals, audioBridgeEnabled);
  const interval = audioBridgeEnabled ? 1000 / 30 : 1000;
  // Follow the scheduled phase rather than the previous callback's jitter.
  // Analysis runs at the same rate; a sub-ms early tick must not halve it.
  if (!force && !stateChanged && now + 1 < nextAudioBridgeAt) return;
  nextAudioBridgeAt = force || stateChanged || !Number.isFinite(nextAudioBridgeAt)
    || now - nextAudioBridgeAt >= interval || now < lastAudioBridgeAt
    ? now + interval : nextAudioBridgeAt + interval;
  lastAudioBridgeAt = now;
  lastAudioBridgeEnabled = audioBridgeEnabled;
  lastAudioBridgePreset = mappingPreset;
  const bpm = Number(analysis.bpm ?? globalThis.leddjAudioAnalysisState?.bpm ?? 0);
  const bpmConfidence = Number(analysis.tempoConfidence ?? globalThis.leddjAudioAnalysisState?.tempoConfidence ?? 0);
  const rawBass = clamp01((Number(signals.low) || 0) * 0.62 + (Number(signals.sub) || 0) * 0.38);
  const rawMid = clamp01((Number(signals.mid) || 0) * 0.7 + (Number(signals.lowMid) || 0) * 0.3);
  const rawTreble = clamp01((Number(signals.high) || 0) * 0.62 + (Number(signals.highMid) || 0) * 0.38);
  const lowAttack = clamp01(signals.subAttack ?? signals.lowAttack);
  const highAttack = clamp01(signals.highMidAttack ?? signals.highAttack);
  const kick = clamp01(signals.kick);
  const onset = clamp01(signals.onset);
  const canonical = {
    // Blend steady band energy with relative attacks and events. This keeps
    // mappings useful across microphone gain levels while preserving hits.
    bass: clamp01(rawBass * 0.58 + lowAttack * 0.24 + kick * 0.18),
    mid: clamp01(rawMid * 0.76 + clamp01(signals.energy) * 0.14 + onset * 0.1),
    treble: clamp01(rawTreble * 0.62 + highAttack * 0.28 + clamp01(signals.hihat) * 0.1),
    energy: clamp01(signals.energy),
    ...audioBridgePeaks.consume(),
    lowAttack,
    highAttack,
    spectralFlux: clamp01(signals.flux),
    motion: clamp01(signals.motion),
    brightness: clamp01(signals.brightness),
    pulse: clamp01(signals.pulse),
    impact: clamp01(signals.impact),
    air: clamp01(signals.air),
    groove: clamp01(signals.groove),
    beatPhase: clamp01(signals.beatPhase),
    barPhase: clamp01(signals.barPhase),
    downbeat: clamp01(signals.downbeat),
    kick,
    snare: clamp01(signals.snare),
    clap: clamp01(signals.clap),
    tom: clamp01(signals.tom),
    hihat: clamp01(signals.hihat),
    vocal: clamp01(signals.vocal),
    drop: clamp01(signals.drop)
  };
  const payload = { type: 'audio-analysis-bridge', version: 1, enabled: audioBridgeEnabled, at: Date.now(), mappingPreset, bpm, bpmConfidence, values: audioBridgeEnabled ? { ...mapped, ...canonical } : {} };
  try { window.opener?.postMessage(payload, '*'); } catch {}
  try { if (window.parent && window.parent !== window) window.parent.postMessage(payload, '*'); } catch {}
  try { audioBridgeChannel?.postMessage(payload); } catch {}
  if (force || stateChanged || now - lastAudioBridgeSnapshotAt >= 560) {
    lastAudioBridgeSnapshotAt = now;
    try { localStorage.setItem('leddj.audioAnalysis.bridge.v1', JSON.stringify(payload)); } catch {}
  }
}
function publishAudioBpm(now, bpm, confidence) {
  if (!Number.isFinite(Number(bpm)) || Number(bpm) < 40 || Number(bpm) > 220) return;
  if (now - lastAudioBpmAt < 200) return;
  lastAudioBpmAt = now;
  const payload = {
    type: 'audio-analysis-bpm',
    version: 1,
    bpm: Number(bpm),
    bpmConfidence: Number(confidence) || 0,
    at: Date.now()
  };
  try { audioBridgeChannel?.postMessage(payload); } catch {}
  if (now - lastAudioBpmSnapshotAt >= 560) {
    lastAudioBpmSnapshotAt = now;
    try { localStorage.setItem('leddj.audioAnalysis.bpm.v1', JSON.stringify(payload)); } catch {}
  }
}
function applyMappings(now, signals, analysis = {}) {
  const mapped = {};
  mappingSignals.forEach((signal) => {
    const target = audioProfile.mappings[signal];
    if (!target || target === 'None') return;
    const controls = mappingSettings[signal];
    const source = clamp01(signals[signal] || 0);
    const curve = controls?.curve.value || 'linear';
    const shaped = curve === 'smoothstep' ? source * source * (3 - 2 * source)
      : curve === 'exponential' ? source ** 2
        : curve === 'pulse' ? (source > 0.55 ? 1 : 0) : source;
    const min = clamp01(Number(controls?.min.value || 0));
    const max = clamp01(Number(controls?.max.value ?? 1));
    const testBoost = (target === 'Beat pulse' && performance.now() < testPulseUntil) ? 1 : shaped;
    const targetValue = Math.min(audioBridgeMaxOutput, min + (Math.max(min, max) - min) * testBoost);
    const smoothing = clamp01(Number(controls?.smoothing.value || 0) / 100);
    const previous = mappedSmoothingState[target] ?? targetValue;
    const value = smooth(previous, targetValue, 1 - smoothing * 0.9);
    mappedSmoothingState[target] = value;
    mapped[target] = value;
    if (isAudioUiVisible() && controls?.output) controls.output.textContent = value.toFixed(2);
  });
  window.leddjMappedAudioState = Object.freeze({ timestamp: now, ...mapped });
  publishAudioBridge(now, mapped, false, analysis, signals);
  return mapped;
}

function recordAnalysisSample(now, values) {
  if (!analysisRecordingUntil) return;
  if (now < analysisRecordingUntil && now - lastRecordedAnalysisAt >= analysisRecordingIntervalMs) {
    lastRecordedAnalysisAt = now;
    analysisRecording.push({
      t: Math.round(now),
      bpm: values.bpm,
      tempoConfidence,
      section: sectionState,
      beat: cycleBeat,
      energy: Number(signalState.energy.toFixed(4)),
      motion: Number(signalState.motion.toFixed(4)),
      brightness: Number(signalState.brightness.toFixed(4)),
      kick: Number(values.kick.toFixed(4)),
      snare: Number(values.snare.toFixed(4)),
      clap: Number(values.clap.toFixed(4)),
      tom: Number(values.tom.toFixed(4)),
      hihat: Number(values.hihat.toFixed(4)),
      rawKick: Number((values.rawKick || 0).toFixed(4)),
      rawSnare: Number((values.rawSnare || 0).toFixed(4)),
      rawClap: Number((values.rawClap || 0).toFixed(4)),
      rawTom: Number((values.rawTom || 0).toFixed(4)),
      rawHihat: Number((values.rawHihat || 0).toFixed(4)),
      drop: Number(values.drop.toFixed(4))
    });
  } else if (now >= analysisRecordingUntil) {
    analysisRecordingUntil = 0;
    recordAnalysisButton.textContent = `Recorded ${analysisRecording.length} samples`;
  }
}

function compareDetectorProfiles(samples) {
  if (!Array.isArray(samples) || !samples.some((sample) => Number.isFinite(sample.rawKick))) return '';
  const profiles = {
    Stable: { kick: 0.3, snare: 0.32, clap: 0.34, tom: 0.36, hihat: 0.32 },
    Balanced: { ...eventThresholds },
    Precise: { kick: 0.14, snare: 0.16, clap: 0.18, tom: 0.2, hihat: 0.16 }
  };
  const rows = Object.entries(profiles).map(([name, thresholds]) => {
    const counts = { kick: 0, snare: 0, clap: 0, tom: 0, hihat: 0 };
    samples.forEach((sample) => Object.keys(counts).forEach((event) => { if (Number(sample[`raw${event[0].toUpperCase()}${event.slice(1)}`] || 0) >= thresholds[event]) counts[event] += 1; }));
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    return `${name}: ${total} events · K${counts.kick} S${counts.snare} C${counts.clap} T${counts.tom} H${counts.hihat}`;
  });
  return `Detector A/B · ${rows.join(' · ')}`;
}

function recommendDetectorProfile(samples) {
  if (!Array.isArray(samples) || !samples.some((sample) => Number.isFinite(sample.rawKick))) return null;
  const durationSeconds = Math.max(1, (samples.at(-1)?.t - samples[0]?.t || samples.length * analysisRecordingIntervalMs) / 1000);
  const balanced = { ...eventThresholds };
  const counts = Object.fromEntries(Object.keys(balanced).map((event) => [event, 0]));
  samples.forEach((sample) => Object.keys(counts).forEach((event) => {
    const key = `raw${event[0].toUpperCase()}${event.slice(1)}`;
    if (Number(sample[key] || 0) >= balanced[event]) counts[event] += 1;
  }));
  const totalPerSecond = Object.values(counts).reduce((sum, value) => sum + value, 0) / durationSeconds;
  if (totalPerSecond > 16) return { mode: 'stable', reason: `${totalPerSecond.toFixed(1)} events/s · příliš mnoho transientů` };
  if (totalPerSecond < 3) return { mode: 'precise', reason: `${totalPerSecond.toFixed(1)} events/s · detektor je příliš konzervativní` };
  return { mode: 'balanced', reason: `${totalPerSecond.toFixed(1)} events/s · vyvážená hustota eventů` };
}

function collapseReferencePredictions(samples, type, threshold = 0.45) {
  const refractoryMs = ({ kick: 120, snare: 140, clap: 90, tom: 110, hihat: 55, drop: 700 }[type] || 100);
  const predictions = samples.filter((sample) => Number(sample[type] || 0) >= threshold && Number.isFinite(Number(sample.t)))
    .map((sample) => ({ t: Number(sample.t), value: Number(sample[type]) }))
    .sort((a, b) => a.t - b.t);
  const collapsed = [];
  predictions.forEach((prediction) => {
    const previous = collapsed.at(-1);
    if (previous && prediction.t - previous.t < refractoryMs) {
      if (prediction.value > previous.value) { previous.t = prediction.t; previous.value = prediction.value; }
      return;
    }
    collapsed.push(prediction);
  });
  return collapsed;
}

function validateReferenceMarkers(samples, markers) {
  if (!Array.isArray(samples) || !Array.isArray(markers) || !markers.length) return '';
  const tolerance = 180;
  const durationMinutes = Math.max(1 / 60, ((samples.at(-1)?.t || 0) - (samples[0]?.t || 0)) / 60000);
  const types = [...new Set([...markers.map((item) => item.type), 'kick', 'snare', 'clap', 'drop'])];
  const metrics = types.map((type) => {
    const refs = markers.filter((marker) => marker.type === type).map((marker) => Number(marker.t));
    const predictions = collapseReferencePredictions(samples, type).map((prediction) => prediction.t);
    const used = new Set();
    let tp = 0;
    refs.forEach((time) => {
      let best = -1;
      let bestDistance = tolerance + 1;
      predictions.forEach((prediction, index) => {
        const distance = Math.abs(prediction - time);
        if (!used.has(index) && distance <= tolerance && distance < bestDistance) { best = index; bestDistance = distance; }
      });
      if (best >= 0) { used.add(best); tp += 1; }
    });
    const fp = Math.max(0, predictions.length - tp);
    const fn = Math.max(0, refs.length - tp);
    const precision = tp + fp ? tp / (tp + fp) : 0;
    const recall = tp + fn ? tp / (tp + fn) : 0;
    const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0;
    return { type, tp, fp, fn, precision, recall, f1, fpPerMinute: fp / durationMinutes };
  });
  const total = metrics.reduce((acc, item) => ({ tp: acc.tp + item.tp, fp: acc.fp + item.fp, fn: acc.fn + item.fn }), { tp: 0, fp: 0, fn: 0 });
  const precision = total.tp + total.fp ? total.tp / (total.tp + total.fp) : 0;
  const recall = total.tp + total.fn ? total.tp / (total.tp + total.fn) : 0;
  const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0;
  const byType = metrics.filter((item) => ['kick', 'snare', 'clap', 'drop'].includes(item.type)).map((item) => `${item.type} P${Math.round(item.precision * 100)} R${Math.round(item.recall * 100)} F1${Math.round(item.f1 * 100)} FP/min ${item.fpPerMinute.toFixed(1)}`);
  return `Validation · recall ${Math.round(recall * 100)}% · precision ${Math.round(precision * 100)}% · F1 ${Math.round(f1 * 100)} · FP/min ${ (total.fp / durationMinutes).toFixed(1)} · ${byType.join(' · ')}`;
}

function normalizeTempoInterval(intervalMs) {
  let normalized = intervalMs;
  while (normalized < 320) normalized *= 2;
  while (normalized > 750) normalized /= 2;
  return normalized >= 320 && normalized <= 750 ? normalized : 0;
}

function updateEventTempo(now, beatCandidate, kick, snare) {
  if (!tempoAuto || Math.max(beatCandidate, kick, snare) < 0.52) return;
  if (tempoEventTimes.length && now - tempoEventTimes.at(-1) < 180) return;
  tempoEventTimes.push(now);
  if (tempoEventTimes.length > 12) tempoEventTimes.shift();
  if (tempoEventTimes.length < 3) return;
  const intervals = tempoEventTimes.slice(1).map((time, index) => normalizeTempoInterval(time - tempoEventTimes[index])).filter(Boolean);
  if (intervals.length < 2) return;
  const sorted = [...intervals].sort((a, b) => a - b);
  const periodMs = sorted[Math.floor(sorted.length / 2)];
  const deviations = sorted.map((value) => Math.abs(value - periodMs)).sort((a, b) => a - b);
  const mad = deviations[Math.floor(deviations.length / 2)] || 0;
  const confidence = clamp01(1 - mad / Math.max(1, periodMs * 0.2));
  const bpm = 60000 / periodMs;
  const currentBpm = beatPeriodMs ? 60000 / beatPeriodMs : 0;
  const deviation = currentBpm ? Math.abs(bpm - currentBpm) / currentBpm : 0;
  const agreeing = intervals.filter((value) => Math.abs(value - periodMs) / periodMs < 0.08).length;
  // Event timing is useful as confirmation, but isolated kick/snare intervals
  // can represent half/double tempo. Autocorrelation remains authoritative;
  // never seed or jump BPM from this secondary tracker.
  if (beatPeriodMs && deviation < 0.06 && confidence > 0.55 && agreeing >= 3) {
    beatPeriodMs = smooth(beatPeriodMs, periodMs, 0.035);
    tempoConfidence = smooth(tempoConfidence, confidence, 0.12);
  }
  if (tempoEventTimes.length >= 5 && beatPeriodMs && confidence > 0.55 && agreeing >= 3 && deviation < 0.06) tempoEventLocked = true;
}

function registerBeat(now, confidence, downbeat = false) {
  if (confidence < 0.35 || now - lastBeatAt < 220) return;
  beatEnergyHistory.push(signalState.energy);
  if (beatEnergyHistory.length > 32) beatEnergyHistory.shift();
  if (phraseBeat === 15 && beatEnergyHistory.length >= 16) {
    const currentPhrase = beatEnergyHistory.slice(-4).reduce((sum, value) => sum + value, 0) / 4;
    const previousPhrase = beatEnergyHistory.slice(-12, -8).reduce((sum, value) => sum + value, 0) / 4;
    phraseBoundaryConfidence = clamp01(Math.abs(currentPhrase - previousPhrase) * 4 + (downbeat ? 0.28 : 0) + autocorrelationConfidence * 0.2);
  }
  const barBoundary = downbeat || cycleBeat === 0 || beatInBar === 4;
  if (barBoundary && confidence > 0.45 && tempoConfidence > 0.35) {
    phraseLockCandidateBars += 1;
    if (phraseLockCandidateBars >= 2) phraseLockConfirmed = true;
  } else if (barBoundary && confidence < 0.3) {
    phraseLockCandidateBars = 0;
    phraseLockConfirmed = false;
  }
  advanceBeat(now, confidence, false, downbeat);
  phraseBeat = (phraseBeat + 1) % 16;
  if (isAudioUiVisible()) $('beatState').textContent = 'LOCKED';
}

async function stopAudioAnalysis() {
  analysisScheduler.stop();
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  sourceNode?.disconnect();
  inputGainNode?.disconnect();
  inputFilterNode?.disconnect();
  silentOutputNode?.disconnect();
  sourceNode = null;
  inputGainNode = null;
  inputFilterNode = null;
  silentOutputNode = null;
  replayElement?.pause();
  replayElement = null;
  if (audioContext && audioContext.state !== 'closed') await audioContext.close();
  audioContext = null;
  analyser = null;
  transientAnalyser = null;
  timeData = null;
  frequencyData = null;
  transientFrequencyData = null;
  previousSpectrum = null;
  previousTransientSpectrum = null;
  spectralWhiteningBaseline = null;
  whitenedSpectrum = null;
  beatPeriodMs = 0;
  beatTimes = [];
  tempoEventTimes.length = 0;
  tempoEventLocked = false;
  tempoConfidence = 0;
  energyHistory.length = 0;
  eventHistoryValues.length = 0;
  eventHistoryColors.length = 0;
  Object.keys(bandDisplayValues).forEach((name) => { bandDisplayValues[name] = 0; });
  eventMarkers.forEach((marker) => { marker.style.background = '#1b283b'; marker.style.opacity = '.35'; });
  sectionState = 'WAITING';
  lastSectionChangeAt = 0;
  sectionCandidate = 'WAITING';
  sectionCandidateCount = 0;
  tapTempoTimes.length = 0;
  tempoCandidateHistory.length = 0;
  tempoEnvelopeHistory.length = 0;
  tempoEnvelopeTimeHistory.length = 0;
  lastAutocorrelationAt = 0;
  lastAudioBpmAt = -Infinity;
  lastAudioBpmSnapshotAt = -Infinity;
  autocorrelationConfidence = 0;
  phraseLockConfidence = 0;
  phraseLockConfirmed = false;
  phraseLockCandidateBars = 0;
  beatEnergyHistory.length = 0;
  phraseBoundaryConfidence = 0;
  tempoCandidatesSummary.textContent = 'Tempo candidates · waiting';
  onsetHistory.length = 0;
  Object.keys(previousBandEnergy).forEach((name) => { previousBandEnergy[name] = 0; });
  Object.values(bandBaselineHistory).forEach((history) => { history.length = 0; });
  Object.keys(bandBaselineCache).forEach((name) => { bandBaselineCache[name] = 0; });
  Object.values(eventMachines).forEach((machine) => { machine.previous = 0; machine.candidate = null; machine.refractoryUntil = 0; });
  beatPhaseOffsetMs = 0;
  phaseOffsetNode.textContent = '0 ms';
  diagnosticFrameCount = 0;
  diagnosticLastAt = performance.now();
  Object.values(diagnosticValues).forEach((node) => { node.textContent = '—'; });
  cycleBeat = 0;
  phraseBeat = 0;
  downbeatConfidence = 0;
  dropCooldownUntil = 0;
  subEnergyFloor = 0.012;
  lowMidEnergyFloor = 0.012;
  midEnergyFloor = 0.012;
  highMidEnergyFloor = 0.012;
  lowFluxFloor = 0.002;
  midFluxFloor = 0.002;
  highFluxFloor = 0.002;
  Object.assign(signalState, { energy: 0, motion: 0, brightness: 0, pulse: 0, impact: 0, air: 0, groove: 0, beatPhase: 0, barPhase: 0, downbeat: 0, kick: 0, snare: 0, clap: 0, tom: 0, hihat: 0, vocal: 0, drop: 0 });
  Object.keys(displaySignals).forEach((name) => { displaySignals[name] = 0; });
  Object.keys(mappedSmoothingState).forEach((name) => { delete mappedSmoothingState[name]; });
  window.leddjMappedAudioState = Object.freeze({ timestamp: performance.now() });
  status.textContent = 'AUDIO · OFF';
  $('analyzerStatus').textContent = 'READY · 30 FPS';
  $('beatState').textContent = 'WAITING';
  if (bpmNumberNode) bpmNumberNode.textContent = '—';
  if (bpmLabelNode) bpmLabelNode.textContent = 'BPM · waiting';
  ['energy', 'motion', 'brightness', 'pulse', 'kick', 'snare', 'clap', 'tom', 'hihat', 'vocal', 'drop'].forEach((name) => updateValue(name, 0));
  renderBeat128();
  startButton.disabled = false;
  startButton.textContent = 'Start microphone';
  inputSelect.disabled = false;
}

async function switchAudioInput() {
  if (!audioContext || !inputGainNode || !navigator.mediaDevices?.getUserMedia) return;
  const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  if (selectedDeviceId) audio.deviceId = { exact: selectedDeviceId };
  const nextStream = await navigator.mediaDevices.getUserMedia({ audio });
  const nextSource = audioContext.createMediaStreamSource(nextStream);
  nextSource.connect(inputGainNode);
  const previousSource = sourceNode;
  const previousStream = stream;
  sourceNode = nextSource;
  stream = nextStream;
  loadInputCalibration();
  previousSource?.disconnect();
  previousStream?.getTracks().forEach((track) => track.stop());
  status.textContent = 'MICROPHONE · INPUT SWITCHED';
  setTimeout(() => { if (analyser) status.textContent = 'MICROPHONE · LIVE'; }, 900);
}

function paint(now) {
  if (!analyser) { analysisScheduler.stop(); return; }
  const analysisStartedAt = performance.now();
  analyser.getFloatTimeDomainData(timeData);
  analyser.getByteFrequencyData(frequencyData);
  transientAnalyser?.getByteFrequencyData(transientFrequencyData);
  updateSpectralWhitening();
  ensureBandRanges();

  let sum = 0;
  let peak = 0;
  for (let i = 0; i < timeData.length; i += 1) {
    const value = timeData[i];
    sum += value * value;
    peak = Math.max(peak, Math.abs(value));
  }
  renderAudioWaveform();

  const rms = Math.sqrt(sum / timeData.length) || 1e-6;
  const rmsDb = Math.max(-60, 20 * Math.log10(rms));
  lastRmsDb = rmsDb;
  if (calibratingUntil > now) {
    adaptiveFloor = smooth(adaptiveFloor, rms, 0.08);
    $('analyzerStatus').textContent = 'CALIBRATING · KEEP QUIET';
  } else if (calibratingUntil > 0) {
    calibratingUntil = 0;
    saveInputCalibration();
    status.textContent = replayFile ? 'REPLAY · LIVE' : 'MICROPHONE · LIVE';
    $('analyzerStatus').textContent = 'CALIBRATED · 30 FPS';
  }
  const sub = bandEnergy(bandRanges.sub);
  const low = bandEnergy(bandRanges.low);
  const lowMid = bandEnergy(bandRanges.lowMid);
  const mid = bandEnergy(bandRanges.mid);
  const highMid = bandEnergy(bandRanges.highMid);
  const high = bandEnergy(bandRanges.high);
  const features = spectralFeatures();
  const vocalFlatness = bandFlatness(bandRanges.vocal);
  const vocalHarmonicity = harmonicityFromFlatness(vocalFlatness);
  const subAttack = clamp01((sub - previousBandEnergy.sub) * 9);
  const lowMidAttack = clamp01((lowMid - previousBandEnergy.lowMid) * 9);
  const midAttack = clamp01((mid - previousBandEnergy.mid) * 7);
  const highMidAttack = clamp01((highMid - previousBandEnergy.highMid) * 9);
  previousBandEnergy.sub = smooth(previousBandEnergy.sub, sub, 0.32);
  previousBandEnergy.lowMid = smooth(previousBandEnergy.lowMid, lowMid, 0.32);
  previousBandEnergy.mid = smooth(previousBandEnergy.mid, mid, 0.32);
  previousBandEnergy.highMid = smooth(previousBandEnergy.highMid, highMid, 0.32);
  bandFrameValues.sub = sub;
  bandFrameValues.low = low;
  bandFrameValues.lowMid = lowMid;
  bandFrameValues.mid = mid;
  bandFrameValues.highMid = highMid;
  bandFrameValues.high = high;
  bandFrameFloors.sub = subEnergyFloor;
  bandFrameFloors.low = subEnergyFloor;
  bandFrameFloors.lowMid = lowMidEnergyFloor;
  bandFrameFloors.mid = midEnergyFloor;
  bandFrameFloors.highMid = highMidEnergyFloor;
  bandFrameFloors.high = highMidEnergyFloor;
  updateBandUi(bandFrameValues, bandFrameFloors);
  const subFlux = bandFlux(bandRanges.subFlux);
  const lowMidFlux = bandFlux(bandRanges.lowMidFlux);
  const highMidFlux = bandFlux(bandRanges.highMidFlux);
  const gate = Number(paintControls.gate?.value) || -54;
  const audible = rmsDb > gate;
  if (calibratingUntil > now) {
    subEnergyFloor = smooth(subEnergyFloor, sub, 0.08);
    lowMidEnergyFloor = smooth(lowMidEnergyFloor, lowMid, 0.08);
    midEnergyFloor = smooth(midEnergyFloor, mid, 0.08);
    highMidEnergyFloor = smooth(highMidEnergyFloor, highMid, 0.08);
  }
  const transientBusy = subFlux > lowFluxFloor * 1.8 || lowMidFlux > midFluxFloor * 1.8 || highMidFlux > highFluxFloor * 1.8;
  if (calibratingUntil > now || (!audible && !transientBusy)) {
    subEnergyFloor = smooth(subEnergyFloor, sub, 0.012);
    lowMidEnergyFloor = smooth(lowMidEnergyFloor, lowMid, 0.012);
    midEnergyFloor = smooth(midEnergyFloor, mid, 0.012);
    highMidEnergyFloor = smooth(highMidEnergyFloor, highMid, 0.012);
  }
  let flux = 0;
  for (let i = 0; i < frequencyData.length; i += 1) {
    const current = frequencyData[i] / 255;
    flux += Math.max(0, current - (previousSpectrum?.[i] || 0));
    previousSpectrum[i] = current;
  }
  flux = clamp01(flux / Math.max(1, frequencyData.length) * 8);
  let fastFlux = 0;
  for (let i = 0; i < transientFrequencyData.length; i += 1) {
    const current = transientFrequencyData[i] / 255;
    fastFlux += Math.max(0, current - (previousTransientSpectrum?.[i] || 0));
    previousTransientSpectrum[i] = current;
  }
  fastFlux = clamp01(fastFlux / Math.max(1, transientFrequencyData.length) * 10);
  flux = clamp01(flux * 0.68 + fastFlux * 0.32);
  if (calibratingUntil > now) {
    lowFluxFloor = Math.min(0.08, smooth(lowFluxFloor, subFlux, 0.08));
    midFluxFloor = Math.min(0.08, smooth(midFluxFloor, lowMidFlux, 0.08));
    highFluxFloor = Math.min(0.08, smooth(highFluxFloor, highMidFlux, 0.08));
  } else if (!audible && !transientBusy) {
    lowFluxFloor = Math.min(0.08, smooth(lowFluxFloor, subFlux, subFlux > lowFluxFloor * 1.4 ? 0.008 : 0.035));
    midFluxFloor = Math.min(0.08, smooth(midFluxFloor, lowMidFlux, lowMidFlux > midFluxFloor * 1.4 ? 0.008 : 0.035));
    highFluxFloor = Math.min(0.08, smooth(highFluxFloor, highMidFlux, highMidFlux > highFluxFloor * 1.4 ? 0.008 : 0.035));
  }
  const detectorConfig = detectorConfigs[detectorMode] || detectorConfigs.balanced;
  const sensitivity = Number(paintControls.sensitivity?.value) / 100;
  const detectorGain = detectorConfig.gain * (0.9 + sensitivity * 0.9);
  const kickTransient = clamp01((subFlux - lowFluxFloor * detectorConfig.floor) * detectorGain);
  const snareTransient = clamp01(((lowMidFlux * 0.55 + highMidFlux * 0.45) - (midFluxFloor * 0.55 + highFluxFloor * 0.45) * detectorConfig.floor) * (detectorGain * 0.82));
  const tomTransient = clamp01((lowMidFlux - midFluxFloor * detectorConfig.floor) * (detectorGain * 0.7));
  const hihatTransient = clamp01((highMidFlux - highFluxFloor * detectorConfig.floor) * (detectorGain * 0.9));
  const subBaseline = robustBandBaseline('sub', sub, subEnergyFloor);
  const lowMidBaseline = robustBandBaseline('lowMid', lowMid, lowMidEnergyFloor);
  const midBaseline = robustBandBaseline('mid', mid, midEnergyFloor);
  const highMidBaseline = robustBandBaseline('highMid', highMid, highMidEnergyFloor);
  const highBaseline = robustBandBaseline('high', high, highMidEnergyFloor);
  const relativeSub = clamp01((sub / subBaseline - 1) / 2.2);
  const relativeLowMid = clamp01((lowMid / lowMidBaseline - 1) / 2.4);
  const relativeMid = clamp01((mid / midBaseline - 1) / 2.2);
  const relativeHighMid = clamp01((highMid / highMidBaseline - 1) / 2.2);
  const relativeHigh = clamp01((high / highBaseline - 1) / 2.2);
  const whitenedSub = whitenedBandEnergy(bandRanges.sub);
  const whitenedHighMid = whitenedBandEnergy(bandRanges.highMid);
  if (paintControls.adaptive?.checked) adaptiveFloor = smooth(adaptiveFloor, audible ? Math.min(adaptiveFloor, rms) : rms, 0.015);
  const noiseAdjusted = clamp01((rms - adaptiveFloor * 1.35) * 9);
  const onset = clamp01((flux - 0.02) * 16) * (0.35 + sensitivity * 0.65) * (audible ? 1 : 0);
  updateAutocorrelationTempo(now, onset);
  let recentOnsetMax = 0;
  const recentOnsetStart = Math.max(0, onsetHistory.length - 3);
  for (let index = recentOnsetStart; index < onsetHistory.length; index += 1) {
    recentOnsetMax = Math.max(recentOnsetMax, onsetHistory[index]);
  }
  const localPeak = onsetHistory.length < 2 || onset >= recentOnsetMax;
  onsetHistory.push(onset);
  if (onsetHistory.length > 12) onsetHistory.shift();
  const peakGate = localPeak ? 1 : 0.58;
  const kickLowDominance = relativeSub / Math.max(0.08, relativeSub + relativeHighMid + relativeHigh);
  const snareHighDominance = relativeHighMid / Math.max(0.08, relativeHighMid + relativeSub + relativeLowMid * 0.35);
  const spectralBrightness = clamp01((features.centroid - 500) / 5000);
  const snareNoisiness = percussiveActivity(flux, features.zeroCrossingRate);
  const kickTone = clamp01(relativeSub * 0.62 + relativeLowMid * 0.2 + kickLowDominance * 0.18);
  const snareTone = clamp01(relativeLowMid * 0.3 + relativeHighMid * 0.42 + relativeMid * 0.16 + snareHighDominance * 0.08 + spectralBrightness * 0.04 + snareNoisiness * 0.1 - relativeSub * 0.12);
  const kickEvidence = clamp01(relativeSub * 0.48 + whitenedSub * 0.16 + kickLowDominance * 0.25 + subAttack * 0.11);
  const snareEvidence = clamp01(relativeHighMid * 0.3 + whitenedHighMid * 0.18 + snareHighDominance * 0.22 + snareNoisiness * 0.2 + highMidAttack * 0.1);
  const tomEvidence = clamp01(relativeLowMid * 0.62 + (1 - kickLowDominance) * 0.2 + lowMidAttack * 0.18);
  const hihatEvidence = clamp01(clamp01(relativeHigh * 1.4) * 0.45 + snareNoisiness * 0.3 + highMidAttack * 0.25);
  const rawKick = now >= kickCooldownUntil ? clamp01(kickTransient * 0.58 + subAttack * 0.2 + kickTone * onset * 0.48) * (0.55 + kickEvidence * 0.45) * peakGate : 0;
  const rawSnare = now >= snareCooldownUntil ? clamp01(snareTransient * 0.56 + highMidAttack * 0.18 + snareTone * onset * 0.42) * (0.55 + snareEvidence * 0.45) * peakGate : 0;
  const rawClap = clamp01(highMidAttack * 0.48 + snareNoisiness * 0.28 + relativeHighMid * onset * 0.24 - rawKick * 0.1) * (0.55 + snareEvidence * 0.45) * peakGate;
  const rawTom = clamp01(tomTransient * 0.58 + lowMidAttack * 0.16 + relativeLowMid * onset * 0.3 - rawKick * 0.16) * (0.55 + tomEvidence * 0.45) * peakGate;
  const rawHihat = clamp01(hihatTransient * 0.64 + highMidAttack * 0.14 + clamp01(high * 3.2) * onset * 0.26 - rawKick * 0.08) * (0.55 + hihatEvidence * 0.45) * peakGate;
   const eventNoiseFloor = Math.min(0.35, clamp01((lowFluxFloor + midFluxFloor + highFluxFloor) * 2.5));
   const eventSensitivity = Number(paintControls.sensitivity?.value) / 100;
   const kickThreshold = adaptiveEventThreshold(eventThresholds.kick, eventNoiseFloor, eventSensitivity);
   const snareThreshold = adaptiveEventThreshold(eventThresholds.snare, eventNoiseFloor, eventSensitivity);
   const clapThreshold = adaptiveEventThreshold(eventThresholds.clap, eventNoiseFloor, eventSensitivity);
   const tomThreshold = adaptiveEventThreshold(eventThresholds.tom, eventNoiseFloor, eventSensitivity);
   const hihatThreshold = adaptiveEventThreshold(eventThresholds.hihat, eventNoiseFloor, eventSensitivity);
   const kick = applyEventThreshold(resolveEventPulse('kick', rawKick, now, kickThreshold), kickThreshold);
   const snare = applyEventThreshold(resolveEventPulse('snare', rawSnare, now, snareThreshold), snareThreshold);
   const clap = applyEventThreshold(resolveEventPulse('clap', rawClap, now, clapThreshold), clapThreshold);
   const tom = applyEventThreshold(resolveEventPulse('tom', rawTom, now, tomThreshold), tomThreshold);
   const hihat = applyEventThreshold(resolveEventPulse('hihat', rawHihat, now, hihatThreshold), hihatThreshold);
  const eventConfidence = {
    kick: clamp01(kick * 0.62 + kickTone * 0.23 + kickTransient * 0.15),
    snare: clamp01(snare * 0.62 + snareTone * 0.23 + snareTransient * 0.15),
    clap: clamp01(clap * 0.68 + snareNoisiness * 0.2 + highMidAttack * 0.12),
    tom: clamp01(tom * 0.68 + relativeLowMid * 0.2 + tomTransient * 0.12),
    hihat: clamp01(hihat * 0.68 + clamp01(high * 2.6) * 0.2 + hihatTransient * 0.12)
  };
  renderEventConfidence(eventConfidence);
   if (kick > 0.58) kickCooldownUntil = now + 120;
   if (snare > 0.52) snareCooldownUntil = now + 140;
  const energy = clamp01(noiseAdjusted * 0.65 + low * 0.35);
  const motion = clamp01(flux * 1.7);
  const brightness = clamp01(high * 2.8 + highMid * 0.7);
  const vocal = vocalPresence(mid, vocalHarmonicity, flux);
  const dropRise = clamp01((energy - lastEnergy) * 8);
  const postBreakGate = breakdownActive && energy > 0.2 ? clamp01((energy - 0.2) * 4) : 0;
  const dropImpulse = clamp01(dropRise * 0.42 + kick * 0.48 + onset * 0.1);
  const dropCandidate = (dropRise > 0.08 && kick > 0.35) || (kick > 0.65 && onset > 0.35) || (dropRise > 0.16 && onset > 0.45);
  const drop = now >= dropCooldownUntil && dropCandidate ? clamp01(dropImpulse * postBreakGate) : 0;
  if (drop > 0.55) dropCooldownUntil = now + 700;
  signalState.energy = smooth(signalState.energy, energy);
  signalState.motion = smooth(signalState.motion, motion);
  signalState.brightness = smooth(signalState.brightness, brightness);
  signalState.pulse = smooth(signalState.pulse, Math.max(kick, snare, onset));
  signalState.kick = kick;
  signalState.snare = snare;
  signalState.clap = clap;
  signalState.tom = tom;
  signalState.hihat = hihat;
  signalState.vocal = vocal;
  signalState.drop = drop;
  // Composite lanes are deliberately redundant: a kick detector can miss a
  // hit, while flux and band attacks still preserve a convincing response.
  signalState.impact = clamp01(Math.max(kick, subAttack * 0.82, onset * 0.68, drop * 0.4));
  signalState.air = clamp01(Math.max(hihat * 0.9, highMidAttack * 0.58, high * 0.22));
  signalState.groove = clamp01(energy * 0.48 + motion * 0.32 + relativeMid * 0.2);
  updateStructure(now, signalState.energy, kick, signalState.motion, signalState.brightness);
  updateEventTimeline(kick, snare, clap, tom, hihat, drop);
  if (energy < 0.16) {
    if (!quietSince) quietSince = now;
    if (now - quietSince > 550) breakdownActive = true;
  } else if (energy > 0.24) {
    quietSince = 0;
  }
  const risingEnergy = energy - lastEnergy;
  const barBoundaryCandidate = cycleBeat === 0 || beatInBar === 4;
  const downbeatScore = clamp01(kick * 0.52 + subAttack * 0.18 + onset * 0.16 + clamp01(risingEnergy * 3) * 0.14);
  const likelyDownbeat = downbeatScore > 0.5 && (barBoundaryCandidate || breakdownActive);
  const autoReanchor = paintControls.autoReanchor?.checked !== false;
  const beatCandidate = clamp01(Math.max(kick * 1.05, snare * 0.8, onset * 0.45));
  updateEventTempo(now, beatCandidate, kick, snare);
  if (beatCandidate > 0.5) {
    const downbeat = autoReanchor && likelyDownbeat && (breakdownActive || cycleBeat === 0);
    if (downbeat) downbeatConfidence = clamp01(0.45 + downbeatScore * 0.55 + autocorrelationConfidence * 0.2);
    registerBeat(now, beatCandidate, downbeat);
  } else if (beatPeriodMs && cycleBeat > 0 && now - lastBeatAt > beatPeriodMs * 0.92) {
    advanceBeat(now, Math.max(0.35, downbeatConfidence * 0.75), false, false);
  }
  const beatPhase = beatPeriodMs > 0 && lastBeatAt > 0
    ? clamp01((now - lastBeatAt) / beatPeriodMs)
    : 0;
  signalState.beatPhase = beatPhase;
  signalState.barPhase = clamp01(((Math.max(1, beatInBar) - 1) + beatPhase) / 4);
  signalState.downbeat = beatInBar === 1
    ? clamp01((1 - beatPhase * 5) * downbeatConfidence)
    : 0;
  lastEnergy = smooth(lastEnergy, energy, 0.25);
  if (breakdownActive && likelyDownbeat && autoReanchor) { breakdownActive = false; if (paintControls.cycleState) paintControls.cycleState.textContent = 'RE-ANCHORED AFTER DROP'; }

  const bpm = beatPeriodMs ? Math.round(60000 / beatPeriodMs * 10) / 10 : 0;
  publishAudioBpm(now, bpm, tempoConfidence);
  applyMappings(now, {
    ...signalState,
    sub,
    low,
    mid,
    highMid,
    high,
    onset,
    beatPulse: beatCandidate
  }, { bpm, tempoConfidence });
  const analysisConfidence = clamp01((onset * 0.45) + (kick * 0.2) + (snare * 0.2) + (audible ? 0.15 : 0));
  updateDiagnostics(now, rmsDb, analysisConfidence, performance.now() - analysisStartedAt);
  recordAnalysisSample(now, { bpm, kick, snare, clap, tom, hihat, drop, rawKick, rawSnare, rawClap, rawTom, rawHihat });
  publishAnalysisState(now, { bpm, kick, snare, clap, tom, hihat, vocal, drop, confidence: analysisConfidence, eventConfidence });
  renderAudioMeters(now, rmsDb, peak, bpm, onset, kick, snare, clap, tom, hihat, vocal, drop);
}

function renderAudioMeters(now, rmsDb, peak, bpm, onset, kick, snare, clap, tom, hihat, vocal, drop) {
  if (!isAudioUiVisible()) return;
  if (paintControls.rms) paintControls.rms.textContent = rmsDb.toFixed(1);
  if (paintControls.peak) paintControls.peak.textContent = Math.max(-60, 20 * Math.log10(peak || 1e-6)).toFixed(1);
  if (paintControls.lufs) paintControls.lufs.textContent = Math.max(-60, rmsDb - 5).toFixed(1);
  if (paintControls.clip) paintControls.clip.textContent = peak > 0.98 ? '1' : '0';
  updateValue('energy', signalState.energy); updateValue('motion', signalState.motion); updateValue('brightness', signalState.brightness); updateValue('pulse', signalState.pulse);
  updateStableEventValue('kick', kick); updateStableEventValue('snare', snare); updateStableEventValue('clap', clap); updateStableEventValue('tom', tom); updateStableEventValue('hihat', hihat); updateStableEventValue('vocal', vocal); updateStableEventValue('drop', drop);
  if (bpmNumberNode) bpmNumberNode.textContent = bpm ? String(bpm) : '—';
  if (bpmLabelNode) bpmLabelNode.textContent = bpm ? `BPM · LOCKED ${Math.round(tempoConfidence * 100)}%` : 'BPM · waiting';
  if (paintControls.beatConfidence) paintControls.beatConfidence.textContent = `${Math.round(clamp01(onset + 0.35) * 100)}%`;
  if (paintControls.phrase) paintControls.phrase.textContent = `${Math.floor(phraseBeat / 4) + 1}/4`;
  if (paintControls.beatProgress) paintControls.beatProgress.style.width = `${beatPeriodMs ? Math.round(((now - lastBeatAt) % beatPeriodMs) / beatPeriodMs * 100) : 0}%`;
  for (let index = 0; index < spectrumBars.length; index += 1) {
    const bar = spectrumBars[index];
    bar.style.height = `${Math.max(3, frequencyData[spectrumBinIndexes[index]] / 255 * 100)}%`;
  }
}

function renderAudioWaveform() {
  if (!isAudioUiVisible()) return;
  const width = waveCanvas.clientWidth;
  const height = waveCanvas.clientHeight;
  if (width !== waveformWidth || timeData.length !== waveformSampleCount) {
    waveformWidth = width;
    waveformSampleCount = timeData.length;
    waveformXScale = width / Math.max(1, timeData.length - 1);
  }
  wave.fillStyle = '#091321';
  wave.fillRect(0, 0, width, height);
  wave.strokeStyle = '#36d9e8';
  wave.lineWidth = 1.5;
  wave.beginPath();
  for (let i = 0; i < timeData.length; i += 1) {
    const x = i * waveformXScale;
    const y = height / 2 - timeData[i] * height * 0.42;
    if (i === 0) wave.moveTo(x, y); else wave.lineTo(x, y);
  }
  wave.stroke();
}

startButton.addEventListener('pointerdown', () => {
  if (!analyser && status) status.textContent = 'MICROPHONE · REQUESTING…';
});

startButton.addEventListener('click', async () => {
  if (audioStartBusy) return;
  audioStartBusy = true;
  try {
    if (analyser) {
      await stopAudioAnalysis();
      return;
    }
    if (!AudioContextCtor) throw new Error('Web Audio API is unavailable in this browser');
    if (replayFile) {
      audioContext = new AudioContextCtor({ latencyHint: 'playback' });
      replayElement = new Audio(URL.createObjectURL(replayFile));
      replayElement.loop = true;
      await replayElement.play();
    } else {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('getUserMedia is unavailable; open the page through localhost or HTTPS');
      const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
      if (selectedDeviceId) audio.deviceId = { exact: selectedDeviceId };
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio });
      } catch (error) {
        if (!selectedDeviceId || !['OverconstrainedError', 'NotFoundError'].includes(error?.name)) throw error;
        selectedDeviceId = '';
        inputSelect.value = '';
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      }
      loadInputCalibration();
      audioContext = new AudioContextCtor({ latencyHint: 'interactive' });
    }
    await audioContext.resume();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = analysisFftSize;
    analyser.smoothingTimeConstant = 0.28;
    transientAnalyser = audioContext.createAnalyser();
    transientAnalyser.fftSize = 1024;
    transientAnalyser.smoothingTimeConstant = 0.08;
    timeData = new Float32Array(analyser.fftSize);
    frequencyData = new Uint8Array(analyser.frequencyBinCount);
    transientFrequencyData = new Uint8Array(transientAnalyser.frequencyBinCount);
    previousSpectrum = new Float32Array(analyser.frequencyBinCount);
    previousTransientSpectrum = new Float32Array(transientAnalyser.frequencyBinCount);
    rebuildSpectrumBinIndexes();
    sourceNode = replayElement ? audioContext.createMediaElementSource(replayElement) : audioContext.createMediaStreamSource(stream);
    inputGainNode = audioContext.createGain();
    inputGainNode.gain.value = dbToGain($('gain')?.value || 0);
    inputFilterNode = audioContext.createBiquadFilter();
    inputFilterNode.type = 'highpass';
    inputFilterNode.frequency.value = 22;
    inputFilterNode.Q.value = 0.7;
    silentOutputNode = audioContext.createGain();
    silentOutputNode.gain.value = 0;
    sourceNode.connect(inputGainNode);
    inputGainNode.connect(inputFilterNode);
    inputFilterNode.connect(analyser);
    inputFilterNode.connect(transientAnalyser);
    analyser.connect(silentOutputNode).connect(audioContext.destination);
    status.textContent = replayFile ? 'REPLAY · LIVE' : 'MICROPHONE · LIVE';
    $('analyzerStatus').textContent = 'LIVE · 30 FPS';
    startButton.textContent = 'Stop microphone';
    startButton.disabled = false;
    inputSelect.disabled = false;
    await refreshAudioInputs();
    if (analyser && audioContext?.state !== 'closed') analysisScheduler.start();
  } catch (error) {
    const reason = error?.name || error?.message || 'unknown error';
    status.textContent = `MICROPHONE ERROR · ${reason}`;
    $('analyzerStatus').textContent = 'ERROR · CHECK PERMISSION';
    startButton.disabled = false;
    startButton.textContent = 'Retry microphone';
    startButton.title = String(error?.message || reason);
    console.warn('[audio-analysis] microphone start failed', error);
  } finally {
    audioStartBusy = false;
  }
});

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
document.querySelectorAll('input[type="range"]').forEach((input) => input.addEventListener('input', () => {
  if (input.id === 'gain' && inputGainNode && audioContext) inputGainNode.gain.setTargetAtTime(dbToGain(input.value), audioContext.currentTime, 0.015);
  const output = input.parentElement?.querySelector('output');
  if (!output) return;
  const unit = input.max === '100' ? '%' : (input.max === '200' || input.max === '1000' ? ' ms' : (input.max === '12' ? ' dB' : ''));
  output.textContent = `${input.value}${unit}`;
}));
window.addEventListener('beforeunload', () => { stopAudioAnalysis(); });
