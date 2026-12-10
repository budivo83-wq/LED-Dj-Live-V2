/* Generator Control Room v2
 * The render/runtime contract stays in generator.js. This file owns only layout,
 * visibility and the small bridge status UI for the audio-analysis page.
 */
import { getAudioBridgeStatus } from './runtime/audio_bridge_status.js';
import { createAudioBridgeCommands } from './runtime/audio_bridge_commands.js';
import { getAudioAnimationProfile, listAudioAnimationProfiles, saveAudioAnimationProfile } from './runtime/audio_animation_profiles.js';

const generatorMain = document.querySelector('.generator-workbench');
if (generatorMain) {
  const firstAside = generatorMain.querySelector(':scope > aside');
  const previewCard = generatorMain.querySelector('.generator-preview-card');
  const rightAside = generatorMain.querySelector(':scope > aside:last-child');
  const previewFocus = previewCard?.querySelector('.generator-preview-focus');
  const advanced = [...generatorMain.querySelectorAll('.generator-preview-card > section')];
  const take = (selector, root = generatorMain) => root.querySelector(selector);
  const make = (tag, className, html = '') => { const node = document.createElement(tag); if (className) node.className = className; node.innerHTML = html; return node; };
  const card = (title, eyebrow = '') => { const node = make('section', 'gen-card'); node.innerHTML = `<header class="gen-card-head"><div><span class="gen-eyebrow">${eyebrow}</span><h2>${title}</h2></div></header><div class="gen-card-body"></div>`; return node; };
  const body = (node) => node.querySelector('.gen-card-body');

  const sourceModeActions = firstAside?.querySelectorAll(':scope > .generator-actions')[0];
  const sourceQuickActions = firstAside?.querySelectorAll(':scope > .generator-actions')[1];
  const presetBank = take('.generator-preset-bank', firstAside);
  const moduleList = take('#generatorModuleList', firstAside);
  const macroGrid = take('#generatorMacroGrid', rightAside);
  const controlStack = take('#generatorControls', rightAside);
  const log = take('#generatorLog', rightAside);

  const style = document.createElement('style');
  style.textContent = `
    :root{--gen-bg:#070a11;--gen-panel:#101722;--gen-line:rgba(255,255,255,.11);--gen-soft:rgba(255,255,255,.055);--gen-green:#79f2c3;--gen-blue:#7ab6ff;--gen-yellow:#ffd36e;--gen-red:#ff718c}
    body.generator-page{background:radial-gradient(circle at 50% -20%,rgba(73,118,177,.18),transparent 45%),var(--gen-bg);overflow:auto}
    .generator-page .generator-workbench{display:block;max-width:1680px;margin:0 auto;padding:18px 22px 42px;min-height:calc(100vh - 78px)}
    .generator-v2-command{display:grid;grid-template-columns:1fr auto;gap:20px;align-items:end;margin-bottom:14px;padding:18px 20px;border:1px solid rgba(121,242,195,.24);border-radius:20px;background:linear-gradient(120deg,rgba(121,242,195,.10),rgba(122,182,255,.08) 55%,rgba(255,255,255,.03));box-shadow:0 18px 60px rgba(0,0,0,.24)}
    .generator-v2-command h1{margin:2px 0 5px;color:#fff;font-size:25px;letter-spacing:.02em}.generator-v2-command p{margin:0;color:rgba(238,242,255,.61);font-size:12px;line-height:1.45}.gen-eyebrow{display:block;color:var(--gen-green);font-size:10px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}.gen-tabs{display:flex;gap:7px;flex-wrap:wrap;justify-content:flex-end}.gen-tabs button{min-height:38px;padding:0 13px;border:1px solid var(--gen-line);border-radius:10px;background:rgba(0,0,0,.22);color:rgba(238,242,255,.68);font-size:10px;font-weight:800;letter-spacing:.1em;cursor:pointer}.gen-tabs button.active{color:#07130f;border-color:var(--gen-green);background:var(--gen-green)}
    .gen-command-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:13px}.gen-command-actions button{min-height:30px;padding:0 10px;border:1px solid var(--gen-line);border-radius:8px;background:rgba(0,0,0,.22);color:rgba(238,242,255,.78);font-size:10px;font-weight:800;letter-spacing:.06em;cursor:pointer}.gen-command-actions button:hover{border-color:var(--gen-green);color:#fff}.gen-command-actions button[data-action="live"]{border-color:rgba(255,113,140,.55);color:#ffb5c1}.gen-command-actions button[data-action="blackout"]{border-color:rgba(255,211,110,.42);color:var(--gen-yellow)}
    .gen-status-line{display:flex;gap:7px;flex-wrap:wrap;margin-top:14px}.gen-status-pill{display:inline-flex;align-items:center;gap:7px;padding:7px 10px;border:1px solid var(--gen-line);border-radius:999px;background:rgba(0,0,0,.22);color:rgba(238,242,255,.56);font-size:10px;text-transform:uppercase;letter-spacing:.08em}.gen-status-pill strong{color:#fff;letter-spacing:0}
    .gen-layout{display:grid;grid-template-columns:260px minmax(480px,1fr) 286px;gap:14px;align-items:start}.gen-column{display:grid;gap:14px;min-width:0}.gen-card{border:1px solid var(--gen-line);border-radius:18px;background:linear-gradient(150deg,rgba(16,23,34,.97),rgba(10,15,24,.96));box-shadow:0 12px 36px rgba(0,0,0,.20);overflow:hidden}.gen-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 15px 9px}.gen-card-head h2{margin:2px 0 0;color:#fff;font-size:13px;letter-spacing:.08em;text-transform:uppercase}.gen-card-body{padding:0 15px 15px}.gen-card .generator-muted{font-size:11px}.gen-card h3{margin:14px 0 8px;color:rgba(238,242,255,.75);font-size:10px;letter-spacing:.13em;text-transform:uppercase}.gen-card .generator-actions{margin:8px 0;gap:6px}.gen-card .generator-actions button{min-height:32px;border-radius:9px;font-size:10px}
    .gen-preview-card{padding:0}.gen-preview-card .generator-preview-focus{position:relative;inset:auto;margin:0;padding:15px;border:0;border-radius:0;background:transparent;box-shadow:none}.gen-preview-card .generator-preview-head h2{font-size:14px}.gen-preview-card .generator-preview-frame{padding:8px;border-radius:14px;background:radial-gradient(circle at 50% 50%,rgba(121,242,195,.13),transparent 58%),#030507}.gen-preview-card #generatorCanvas{height:clamp(210px,38vh,430px);border-radius:8px}.gen-preview-card .generator-preview-hint{display:none}.gen-preview-card .generator-status-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:9px}.gen-preview-card .generator-status-grid div{padding:8px;border-radius:10px;background:var(--gen-soft)}.gen-preview-card .generator-status-grid span{font-size:9px}.gen-preview-card .generator-status-grid strong{font-size:11px}
    .gen-mode{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}.gen-mode button{min-height:39px;border:1px solid var(--gen-line);border-radius:9px;background:var(--gen-soft);color:rgba(238,242,255,.75);font-size:10px;font-weight:800;cursor:pointer}.gen-mode button.active{color:#06130f;background:var(--gen-green);border-color:var(--gen-green)}.gen-mode button.danger{color:#ffb5c1}.gen-mode button.danger.active{background:var(--gen-red);color:#21060d;border-color:var(--gen-red)}
    .gen-preset{display:grid;gap:7px}.gen-preset input,.gen-preset select,.gen-card select,.gen-card input[type=number]{width:100%;min-height:32px;box-sizing:border-box;border:1px solid var(--gen-line);border-radius:9px;background:#080d15;color:#eef2ff;padding:0 8px}.gen-preset .generator-actions{display:grid;grid-template-columns:1fr 1fr 1fr}.gen-module-list{max-height:280px;overflow:auto}.gen-card .generator-module{grid-template-columns:auto 1fr;padding:8px;border-radius:10px;background:var(--gen-soft)}.gen-card .generator-module strong{font-size:11px}.gen-card .generator-module small{font-size:10px}
    .gen-audio{border-color:rgba(122,182,255,.35);background:linear-gradient(135deg,rgba(122,182,255,.09),rgba(121,242,195,.045));transition:border-color .18s,box-shadow .18s}.gen-audio.is-focused{border-color:var(--gen-blue);box-shadow:0 0 0 2px rgba(122,182,255,.18),0 16px 42px rgba(0,0,0,.26)}.gen-audio-head{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.gen-audio-state{display:flex;align-items:center;gap:7px;color:var(--gen-yellow);font-size:10px;font-weight:800;letter-spacing:.09em}.gen-audio-state i{width:8px;height:8px;border-radius:50%;background:var(--gen-yellow);box-shadow:0 0 14px var(--gen-yellow)}.gen-audio-state.live{color:var(--gen-green)}.gen-audio-state.live i{background:var(--gen-green);box-shadow:0 0 14px var(--gen-green)}.gen-audio-bars{display:grid;grid-template-columns:repeat(6,1fr);gap:4px;height:44px;align-items:end;margin:10px 0}.gen-audio-bars i{display:block;height:18%;border-radius:3px 3px 1px 1px;background:linear-gradient(to top,var(--gen-blue),var(--gen-green));opacity:.75;transition:height .12s ease}.gen-audio-actions{display:flex;gap:6px;flex-wrap:wrap}.gen-audio-actions button{min-height:30px;padding:0 9px;border:1px solid rgba(122,182,255,.34);border-radius:8px;background:rgba(122,182,255,.08);color:#dceaff;font-size:10px;cursor:pointer}.gen-audio-map{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px}.gen-audio-map span{padding:7px 8px;border:1px solid var(--gen-line);border-radius:8px;color:rgba(238,242,255,.56);font-size:10px}.gen-audio-map strong{display:block;color:#fff;margin-top:2px}.gen-audio-route{display:grid;grid-template-columns:1fr 1.5fr;gap:7px;align-items:center;margin-top:10px;color:rgba(238,242,255,.56);font-size:10px;text-transform:uppercase;letter-spacing:.08em}.gen-audio-route select{min-height:30px;width:100%;border:1px solid rgba(122,182,255,.28);border-radius:8px;background:#080d15;color:#eef2ff;padding:0 8px;font-size:11px;text-transform:none;letter-spacing:0}
    .gen-card .generator-macro-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}.gen-card .generator-macro{padding:8px;border-radius:11px}.gen-card .generator-macro header{align-items:center}.gen-card .generator-macro header>span{min-width:0}.gen-source-badge{display:inline-flex;align-items:center;min-height:16px;padding:0 5px;margin-left:5px;border:1px solid var(--gen-line);border-radius:999px;color:rgba(238,242,255,.52);font-size:8px;font-weight:800;letter-spacing:.08em;vertical-align:middle}.gen-source-badge.audio{color:var(--gen-blue);border-color:rgba(122,182,255,.44);background:rgba(122,182,255,.08)}.gen-source-badge.beat{color:var(--gen-yellow);border-color:rgba(255,211,110,.42);background:rgba(255,211,110,.07)}.gen-source-badge.music{color:var(--gen-green);border-color:rgba(121,242,195,.42);background:rgba(121,242,195,.07)}.gen-source-badge.midi{color:#d6b7ff;border-color:rgba(214,183,255,.44);background:rgba(214,183,255,.07)}.gen-card .generator-control-stack{gap:8px}.gen-card .generator-slider{gap:4px}.gen-card .generator-slider header{font-size:10px}.gen-card .generator-log{max-height:120px;min-height:70px;font-size:10px;border-radius:9px}
    body.generator-preview-expanded .gen-preview-card .generator-preview-focus{background:#080c14;overflow:auto;overscroll-behavior:contain;align-content:start;inset:clamp(8px,2vw,24px)}
    body.generator-preview-expanded .gen-preview-card .generator-preview-head{position:sticky;top:0;z-index:1;background:#080c14;padding:8px 0;flex-wrap:wrap}
    body.generator-preview-expanded .gen-preview-card #generatorCanvas{height:clamp(120px,55vh,620px)}
    .gen-command-actions button.active{background:rgba(121,242,195,.18);border-color:var(--gen-green);color:#fff}
    .gen-command-actions button[data-action="live"].active{background:rgba(255,113,140,.2);border-color:#ff718c}
    .gen-command-actions button:disabled{opacity:.45;cursor:default}
    .gen-command-actions button:focus-visible{outline:2px solid var(--gen-green);outline-offset:3px}
    .generator-workbench [data-gen-group][hidden]{display:none!important}
    .gen-advanced{margin-top:14px}.gen-advanced .generator-view-section{margin:0 0 12px}.gen-advanced .generator-view-section:last-child{margin-bottom:0}.gen-advanced .generator-node-editor-panel{border:0;background:transparent;padding:0}
    @media(max-width:1120px){.gen-layout{grid-template-columns:230px minmax(420px,1fr)}.gen-inspector{grid-column:1/-1;grid-template-columns:1fr 1fr}.gen-inspector .gen-card:last-child{grid-column:1/-1}}
    @media(max-width:760px){.generator-page .generator-workbench{padding:10px}.generator-v2-command{grid-template-columns:1fr}.gen-tabs{justify-content:flex-start}.gen-layout{grid-template-columns:1fr}.gen-inspector{grid-column:auto;grid-template-columns:1fr}.gen-preview-card .generator-status-grid{grid-template-columns:repeat(2,1fr)}}
  `;
  document.head.append(style);
  const modulationStyle = document.createElement('style');
  modulationStyle.textContent = '.gen-audio-modulation-editor{display:grid;gap:5px;margin-top:10px;padding-top:9px;border-top:1px solid var(--gen-line)}.gen-audio-mod-row{display:grid;grid-template-columns:58px 1fr 1fr 72px 32px;gap:4px;align-items:center}.gen-audio-mod-row b{font-size:10px;color:#fff}.gen-audio-mod-row select,.gen-audio-mod-row input{min-width:0;width:100%;min-height:26px;border:1px solid var(--gen-line);border-radius:6px;background:#080d15;color:#eef2ff;font-size:9px}.gen-audio-mod-row output{font-size:9px;color:var(--gen-blue);text-align:right}';
  document.head.append(modulationStyle);

  const command = make('section', 'generator-v2-command');
  command.innerHTML = `<div><span class="gen-eyebrow">LED DJ LIVE / GENERATOR</span><h1>Control Room</h1><p>Jeden přehledný pracovní prostor pro tvorbu obrazu, hudební reakci a bezpečný live výstup.</p><div class="gen-status-line"><span class="gen-status-pill">MODE <strong data-gen-summary="mode">OFF</strong></span><span class="gen-status-pill">PATCH <strong data-gen-summary="patch">—</strong></span><span class="gen-status-pill">AUDIO <strong data-gen-summary="audio">OFF</strong></span><span class="gen-status-pill">OUTPUT <strong data-gen-summary="bridge">RELEASED</strong></span></div><div class="gen-command-actions"><button type="button" data-action="preview">START PREVIEW</button><button type="button" data-action="live">LIVE MASTER</button><button type="button" data-action="release">RELEASE</button><button type="button" data-action="blackout">BLACKOUT</button></div></div><nav class="gen-tabs" aria-label="Generator workspace"><button class="active" data-gen-tab="live">LIVE</button><button data-gen-tab="build">BUILD</button><button data-gen-tab="audio">AUDIO</button><button data-gen-tab="system">SYSTEM</button></nav>`;
  generatorMain.replaceChildren(command);

  const layout = make('div', 'gen-layout');
  const left = make('aside', 'gen-column gen-left');
  const center = make('section', 'gen-column gen-center');
  const right = make('aside', 'gen-column gen-inspector');
  const modeCard = card('Scene / output', '01 · Live control');
  body(modeCard).innerHTML = '<p class="generator-muted">Preview je bezpečný. LIVE MASTER přebírá hlavní výstup až po výslovném zapnutí.</p>';
  const modeWrap = make('div', 'gen-mode'); if (sourceModeActions) modeWrap.append(...sourceModeActions.querySelectorAll('button')); body(modeCard).append(modeWrap);
  const safe = make('div', 'generator-actions'); if (sourceQuickActions) safe.append(...sourceQuickActions.querySelectorAll('button')); body(modeCard).append(safe); left.append(modeCard);

  const patchCard = card('Patch library', '02 · Build a look'); const patchBody = body(patchCard); const patchWrap = make('div', 'gen-preset'); if (presetBank) patchWrap.append(...presetBank.childNodes); patchBody.append(patchWrap); left.append(patchCard);
  const modules = card('Moduly', 'BUILD · Obrazový řetězec');
  modules.dataset.genGroup = 'build';
  if (moduleList) body(modules).append(moduleList);
  left.append(modules);
  const preview = card('Preview / master frame', '03 · Visual feedback'); preview.classList.add('gen-preview-card'); if (previewFocus) body(preview).append(previewFocus); center.append(preview);

  const audio = card('Sound link', '04 · Audio reactive'); audio.classList.add('gen-audio'); body(audio).innerHTML = `<div class="gen-audio-head"><div><strong>Audio analysis → Generator</strong><p class="generator-muted">Signál z Audio Analysis moduluje energii, pohyb, jas a beat pulse.</p></div><span class="gen-audio-state" id="generatorAudioState"><i></i><b>OFFLINE</b></span></div><div class="gen-audio-bars" id="generatorAudioBars">${'<i></i>'.repeat(6)}</div><div class="gen-audio-map"><span>Energy<strong id="generatorAudioEnergy">0%</strong></span><span>Motion<strong id="generatorAudioMotion">0%</strong></span><span>Beat<strong id="generatorAudioBeat">0%</strong></span><span>Drop<strong id="generatorAudioDrop">0%</strong></span></div><div class="gen-audio-route"><span>Mapping preset</span><select id="generatorAudioMappingPreset" aria-label="Audio mapping preset"><option value="beat">Beat reactive</option><option value="ambient">Ambient</option><option value="wall">LED wall basic</option><option value="minimal">Minimal</option></select></div><div class="gen-audio-route"><span>Animation profile</span><select id="generatorAudioAnimationProfile" aria-label="Audio animation profile">${listAudioAnimationProfiles().map(key => `<option value="${key}">${key.replace(/^shader_/, '')}</option>`).join('')}</select></div><div class="gen-audio-modulation-editor" id="generatorAudioModulationEditor"></div><div class="gen-audio-actions"><button type="button" id="generatorAudioOpen">OPEN AUDIO ANALYSIS</button><button type="button" id="generatorAudioToggle">REQUEST AUDIO LINK</button></div>`; center.append(audio);

  const shape = card('Shape & energy', '05 · Fast controls'); if (macroGrid) body(shape).append(macroGrid); right.append(shape);
  const curves = card('Křivky parametrů', 'BUILD · Automatizace');
  curves.dataset.genGroup = 'build';
  body(curves).innerHTML = '<p class="generator-muted">Nastavte průběh a zdroj modulace. Rychlé ruční hodnoty měníte makry nad tímto panelem.</p>';
  if (controlStack) body(curves).append(controlStack);
  right.append(curves);
  const diag = card('Activity log', '06 · Feedback'); if (log) body(diag).append(log); right.append(diag);
  diag.dataset.genGroup = 'system';

  const advancedWrap = make('section', 'gen-advanced');
  const tabGroups = { live: ['generator-operator-panel','generator-music-mode-panel','generator-scene-morph-panel','generator-journey-panel'], build: ['generator-node-editor-panel'], audio: ['generator-beat-intel-panel'], system: ['generator-midi-panel','generator-output-truth-panel','generator-field-test-panel','generator-live-test-panel','generator-stability-panel'] };
  advanced.forEach((section) => { section.classList.add('generator-view-section'); const group = Object.entries(tabGroups).find(([, names]) => names.some((name) => section.classList.contains(name)))?.[0] || 'system'; section.dataset.genGroup = group; advancedWrap.append(section); });
  center.append(advancedWrap); layout.append(left, center, right); generatorMain.append(layout);

  const workspaceDescriptions = {
    live: 'LIVE · Rychlé ovládání, hudební režimy, přechody scén a Journey.',
    build: 'BUILD · Tvorba obrazu: moduly, uzlový graf a křivky parametrů.',
    audio: 'AUDIO · Propojení zvuku, mapování a detekce beatu.',
    system: 'SYSTEM · MIDI, diagnostika výstupu, stabilita a testy.',
  };
  const workspaceHint = make('p', 'generator-muted');
  workspaceHint.setAttribute('aria-live', 'polite');
  command.append(workspaceHint);
  const groupedPanels = [...generatorMain.querySelectorAll('[data-gen-group]')];
  const setTab = (tab) => {
    const nextTab = Object.hasOwn(workspaceDescriptions, tab) ? tab : 'live';
    generatorMain.dataset.genTab = nextTab;
    command.querySelectorAll('[data-gen-tab]').forEach((button) => {
      const selected = button.dataset.genTab === nextTab;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    groupedPanels.forEach((section) => { section.hidden = section.dataset.genGroup !== nextTab; });
    workspaceHint.textContent = workspaceDescriptions[nextTab];
    audio.classList.toggle('is-focused', nextTab === 'audio');
    try { localStorage.setItem('leddj.generator.workspace.v2', nextTab); } catch {}
  };
  command.querySelectorAll('[data-gen-tab]').forEach((button) => button.addEventListener('click', () => setTab(button.dataset.genTab)));
  const quickActions = { preview: 'generatorPreview', live: 'generatorLive', release: 'generatorRelease', blackout: 'generatorBlackoutFrame' };
  const syncQuickActions = () => {
    command.querySelectorAll('[data-action]').forEach((button) => {
      const source = document.getElementById(quickActions[button.dataset.action]);
      if (!source) return;
      button.textContent = source.textContent;
      button.title = source.title;
      button.disabled = source.disabled;
      button.classList.toggle('active', source.classList.contains('active'));
      const pressed = source.getAttribute('aria-pressed');
      if (pressed === null) button.removeAttribute('aria-pressed');
      else button.setAttribute('aria-pressed', pressed);
      const busy = source.getAttribute('aria-busy');
      if (busy === null) button.removeAttribute('aria-busy');
      else button.setAttribute('aria-busy', busy);
    });
  };
  const quickActionObserver = new MutationObserver(syncQuickActions);
  Object.values(quickActions).forEach((id) => {
    const source = document.getElementById(id);
    if (source) quickActionObserver.observe(source, { attributes: true, attributeFilter: ['class', 'title', 'disabled', 'aria-pressed', 'aria-busy'], childList: true, characterData: true, subtree: true });
  });
  syncQuickActions();
  command.querySelectorAll('[data-action]').forEach((button) => button.addEventListener('click', () => document.getElementById(quickActions[button.dataset.action])?.click()));
  let initialTab = 'live'; try { initialTab = localStorage.getItem('leddj.generator.workspace.v2') || 'live'; } catch {} setTab(initialTab);

  const mappingPresetSelect = document.getElementById('generatorAudioMappingPreset');
  const customMappingOption = new Option('Vlastní mapování', 'custom');
  customMappingOption.disabled = true;
  mappingPresetSelect?.append(customMappingOption);
  const unknownMappingOption = new Option('Čekám na nastavení analýzy', 'unknown');
  unknownMappingOption.disabled = true;
  mappingPresetSelect?.append(unknownMappingOption);
  mappingPresetSelect.value = 'unknown';
  let confirmedMappingPreset = 'unknown';
  let audioCommandPending = false;
  const audioChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('leddj-audio-analysis-v1') : null;
  const audioState = document.getElementById('generatorAudioState');
  const audioBars = [...document.querySelectorAll('#generatorAudioBars i')];
  let latestAudioPayload = null;
  let renderedAudioStatus = null;
  const audioToggle = document.getElementById('generatorAudioToggle');
  const audioFeedback = make('p', 'generator-muted');
  audioFeedback.setAttribute('role', 'status');
  body(audio).append(audioFeedback);
  const modulationEditor = document.getElementById('generatorAudioModulationEditor');
  const animationProfileSelect = document.getElementById('generatorAudioAnimationProfile');
  let selectedAnimationProfile = animationProfileSelect?.value || 'shader_bass_pressure';
  let modulationProfile = getAudioAnimationProfile(selectedAnimationProfile);
  const renderModulationEditor = () => {
    if (!modulationEditor) return;
    modulationEditor.innerHTML = `<small class="generator-muted">Per-target audio modulation</small>${modulationProfile.map((item, index) => `<div class="gen-audio-mod-row"><b>${item.target}</b><select data-audio-mod-source="${index}">${['bass','mid','treble','energy','groove','kick','snare','hihat','impact','drop','beatPhase','barPhase'].map(source => `<option value="${source}"${source === item.source ? ' selected' : ''}>${source}</option>`).join('')}</select><select data-audio-mod-mode="${index}">${['add','multiply','replace','pulse','quantizeToBeat','quantizeToBar','trigger'].map(mode => `<option value="${mode}"${mode === item.mode ? ' selected' : ''}>${mode}</option>`).join('')}</select><input data-audio-mod-amount="${index}" type="range" min="0" max="1" step="0.01" value="${Number(item.amount) || 0}"><output data-audio-mod-value="${index}">${Math.round((Number(item.amount) || 0) * 100)}%</output></div>`).join('')}`;
    modulationEditor.querySelectorAll('select,input').forEach(node => node.addEventListener('input', () => {
      const index = Number(node.dataset.audioModSource ?? node.dataset.audioModMode ?? node.dataset.audioModAmount);
      if (node.dataset.audioModSource) modulationProfile[index].source = node.value;
      if (node.dataset.audioModMode) modulationProfile[index].mode = node.value;
      if (node.dataset.audioModAmount) { modulationProfile[index].amount = Number(node.value); modulationEditor.querySelector(`[data-audio-mod-value="${index}"]`).textContent = `${Math.round(Number(node.value) * 100)}%`; }
      saveAudioAnimationProfile(selectedAnimationProfile, modulationProfile);
      window.leddjGeneratorAudioModulations = modulationProfile;
      window.dispatchEvent(new CustomEvent('leddj-generator-audio-modulation-change', { detail: modulationProfile }));
    }));
  };
  renderModulationEditor();
  animationProfileSelect?.addEventListener('change', () => {
    selectedAnimationProfile = animationProfileSelect.value;
    modulationProfile = getAudioAnimationProfile(selectedAnimationProfile);
    renderModulationEditor();
    window.leddjGeneratorAudioModulations = modulationProfile;
    window.dispatchEvent(new CustomEvent('leddj-generator-audio-modulation-change', { detail: modulationProfile }));
  });
  const audioCommands = createAudioBridgeCommands({
    send: (payload) => {
      if (!audioChannel) throw new Error('Audio channel unavailable');
      audioChannel.postMessage(payload);
    },
    notify: ({ pending, message, command, preset, ok }) => {
      audioCommandPending = pending;
      if (!pending) {
        if (ok && command === 'set-mapping-preset') confirmedMappingPreset = preset;
        mappingPresetSelect.value = confirmedMappingPreset;
      }
      audioToggle.disabled = pending;
      mappingPresetSelect.disabled = pending;
      mappingPresetSelect.setAttribute('aria-busy', String(pending));
      audioFeedback.textContent = message;
    },
  });
  const installMacroSourceBadges = () => { macroGrid?.querySelectorAll('[data-macro-target]').forEach((input) => { const header = input.closest('.generator-macro')?.querySelector('header span'); if (!header || header.querySelector('[data-macro-source]')) return; const badge = document.createElement('small'); badge.className = 'gen-source-badge'; badge.dataset.macroSource = input.dataset.macroTarget; badge.textContent = 'MANUAL'; header.append(badge); }); };
  const updateMacroSources = installMacroSourceBadges;
  window.addEventListener('generator-macro-telemetry', (event) => {
    installMacroSourceBadges();
    for (const item of event.detail) {
      const badge = macroGrid?.querySelector(`[data-macro-source="${item.target}"]`);
      const result = macroGrid?.querySelector(`[data-macro-live="${item.target}"]`);
      const label = item.running ? item.source : 'NEAKTIVNÍ';
      if (badge && badge.textContent !== label) badge.textContent = label;
      const value = Number(item.value);
      const text = item.running && Number.isFinite(value) ? `Výsledek: ${Math.round(value * 100)}%` : 'Výsledek: —';
      if (result && result.textContent !== text) result.textContent = text;
    }
  });
  const renderAudio = () => {
    const status = getAudioBridgeStatus(latestAudioPayload);
    renderedAudioStatus = status;
    const fresh = status === 'LIVE';
    audioToggle.textContent = latestAudioPayload?.enabled === true ? 'VYPNOUT AUDIO LINK' : 'ZAPNOUT AUDIO LINK';
    audioToggle.setAttribute('aria-pressed', String(latestAudioPayload?.enabled === true));
    const values = fresh ? latestAudioPayload.values || {} : {};
    audioState?.classList.toggle('live', fresh);
    if (audioState) audioState.querySelector('b').textContent = status;
    const read = (key) => {
      const value = Number(values[key]);
      return Number.isFinite(value) ? Math.round(Math.max(0, Math.min(1, value)) * 100) : 0;
    };
    const energy = read('Generator energy'), motion = read('Layer motion');
    const beat = read('Beat pulse'), drop = read('Scene transition');
    document.getElementById('generatorAudioEnergy').textContent = `${energy}%`;
    document.getElementById('generatorAudioMotion').textContent = `${motion}%`;
    document.getElementById('generatorAudioBeat').textContent = `${beat}%`;
    document.getElementById('generatorAudioDrop').textContent = `${drop}%`;
    [energy, motion, beat, drop, Math.max(energy, beat), Math.max(motion, drop)].forEach((value, index) => {
      if (audioBars[index]) audioBars[index].style.height = `${value}%`;
    });
    const summary = command.querySelector('[data-gen-summary="audio"]');
    if (summary) summary.textContent = status;
  };
  const setAudio = (payload) => {
    if (!payload || payload.type !== 'audio-analysis-bridge') return;
    latestAudioPayload = payload;
    if (['beat','ambient','wall','minimal','custom'].includes(payload.mappingPreset)) {
      confirmedMappingPreset = payload.mappingPreset;
      if (!audioCommandPending) mappingPresetSelect.value = confirmedMappingPreset;
    }
    renderAudio();
  };
  audioChannel?.addEventListener('message', (event) => {
    audioCommands.receive(event.data);
    setAudio(event.data);
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== 'leddj.audioAnalysis.bridge.v1') return;
    if (!event.newValue) {
      latestAudioPayload = null;
      confirmedMappingPreset = 'unknown';
      if (!audioCommandPending) mappingPresetSelect.value = confirmedMappingPreset;
      renderAudio();
      return;
    }
    try { setAudio(JSON.parse(event.newValue)); } catch {}
  });
  try { setAudio(JSON.parse(localStorage.getItem('leddj.audioAnalysis.bridge.v1') || 'null')); } catch {}
  renderAudio();
  updateMacroSources();
  window.setInterval(() => {
    audioCommands.tick();
    if (getAudioBridgeStatus(latestAudioPayload) !== renderedAudioStatus) renderAudio();
    updateMacroSources();
  }, 250);
  document.getElementById('generatorAudioOpen')?.addEventListener('click', () => {
    let audioWindow = null;
    try { audioWindow = window.open('', 'leddj-audio-analysis'); } catch {}
    if (audioWindow && !audioWindow.closed) {
      try { if (!audioWindow.location.href || audioWindow.location.href === 'about:blank') audioWindow.location.href = 'audio-analysis.html?audioWindow=1'; } catch {}
    } else {
      audioWindow = window.open('audio-analysis.html?audioWindow=1', 'leddj-audio-analysis', 'popup,width=1180,height=820,resizable=yes');
    }
    try { audioWindow?.postMessage({ type: 'audio-analysis-show' }, '*'); audioWindow?.focus?.(); } catch {}
  });
  audioToggle.addEventListener('click', () => {
    audioCommands.request(latestAudioPayload?.enabled === true ? 'disable' : 'enable');
  });
  mappingPresetSelect?.addEventListener('change', (event) => {
    audioCommands.request('set-mapping-preset', event.target.value);
  });

  const summaryNodes = Object.fromEntries([...command.querySelectorAll('[data-gen-summary]')].map((node) => [node.dataset.genSummary, node])); const updateSummary = () => { summaryNodes.mode.textContent = document.getElementById('generatorModeBadge')?.textContent || 'OFF'; summaryNodes.patch.textContent = document.getElementById('generatorPatchName')?.textContent || '—'; summaryNodes.bridge.textContent = document.getElementById('generatorBridgeStatus')?.textContent || 'RELEASED'; }; updateSummary(); window.setInterval(updateSummary, 500);
}
