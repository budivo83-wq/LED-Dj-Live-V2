const generatorMain = document.querySelector('.generator-workbench');
if (generatorMain) {
  const style = document.createElement('style');
  style.textContent = `
    .generator-command-center{grid-column:1/-1;display:grid;grid-template-columns:minmax(220px,1fr) auto;gap:14px;align-items:center;padding:16px 18px;border:1px solid rgba(126,240,194,.22);border-radius:18px;background:linear-gradient(120deg,rgba(126,240,194,.09),rgba(126,175,255,.06));box-shadow:0 14px 36px rgba(0,0,0,.2)}
    .generator-command-center h1{margin:0;color:#fff;font-size:22px;letter-spacing:.04em}.generator-command-center p{margin:5px 0 0;color:rgba(238,242,255,.62);font-size:12px}
    .generator-view-tabs{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}.generator-view-tabs button{min-height:36px;padding:0 13px;border:1px solid rgba(126,240,194,.28);border-radius:10px;background:rgba(0,0,0,.22);color:rgba(238,242,255,.72);cursor:pointer;font-size:11px;font-weight:700;letter-spacing:.08em}.generator-view-tabs button.active{background:rgba(126,240,194,.2);border-color:rgba(126,240,194,.8);color:#fff}
    .generator-quick-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:11px}.generator-quick-actions button{min-height:29px;padding:0 10px;border:1px solid rgba(255,255,255,.15);border-radius:9px;background:rgba(255,255,255,.06);color:#eef2ff;cursor:pointer;font-size:10px}.generator-quick-actions button[data-action="live"]{border-color:rgba(255,90,120,.55);color:#ffbdc8}.generator-live-summary{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.generator-live-summary span{display:inline-flex;gap:6px;align-items:baseline;padding:6px 9px;border:1px solid rgba(255,255,255,.11);border-radius:9px;background:rgba(0,0,0,.2);font-size:10px;color:rgba(238,242,255,.55);text-transform:uppercase;letter-spacing:.08em}.generator-live-summary strong{color:#fff;font-size:11px;letter-spacing:0}
    .generator-page .generator-workbench{grid-template-columns:minmax(250px,.86fr) minmax(500px,1.65fr) minmax(300px,.9fr);grid-template-rows:auto auto;align-items:start}
    .generator-page .generator-workbench>.generator-panel{min-width:0}.generator-view-section.generator-view-hidden{display:none!important}.generator-panel[data-always-visible="true"]{display:block!important}
    .generator-view-note{color:rgba(238,242,255,.5);font-size:10px;text-transform:uppercase;letter-spacing:.12em;margin-top:8px}.generator-section-toggle{min-height:27px;padding:0 9px;border:1px solid rgba(255,255,255,.14);border-radius:8px;background:rgba(255,255,255,.05);color:rgba(238,242,255,.7);cursor:pointer;font-size:10px}.generator-section-header{display:flex;align-items:center;justify-content:space-between;gap:10px}.generator-section-collapsed>.generator-section-body{display:none}.generator-section-body{display:block}.generator-details-off .generator-muted{display:none}.generator-details-off .generator-section-body>.generator-muted{display:none}.generator-build-guide{grid-column:1/-1;display:none;gap:10px;padding:12px 14px;border:1px solid rgba(126,175,255,.24);border-radius:14px;background:rgba(126,175,255,.06)}.generator-build-guide.visible{display:grid}.generator-build-guide h3{margin:0;color:#fff;font-size:12px}.generator-build-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.generator-build-step{display:grid;gap:5px;text-align:left;padding:10px;border:1px solid rgba(255,255,255,.11);border-radius:11px;background:rgba(0,0,0,.16);color:#eef2ff;cursor:pointer}.generator-build-step strong{font-size:11px}.generator-build-step small{color:rgba(238,242,255,.55);font-size:10px}.generator-build-step:hover{border-color:rgba(126,175,255,.65);background:rgba(126,175,255,.12)}.generator-build-only-hidden{display:none!important}
    @media(max-width:1040px){.generator-command-center{grid-template-columns:1fr}.generator-view-tabs{justify-content:flex-start}.generator-page .generator-workbench{grid-template-columns:1fr}}
  `;
  document.head.append(style);

  const centerPanel = generatorMain.querySelector('.generator-preview-card');
  const previewHint = centerPanel?.querySelector('.generator-preview-hint');
  if (previewHint) previewHint.textContent = 'Preview je součástí stránky a při scrollování odjede společně s ostatním obsahem.';
  const command = document.createElement('section');
  command.className = 'generator-command-center';
  command.innerHTML = '<div><h1>Generator Control Room</h1><p>Vyber pracovní pohled podle toho, jestli právě vystupuješ, stavíš patch, routuješ signály, nebo testuješ výstup.</p><div class="generator-live-summary"><span>Mode <strong data-summary="mode">OFF</strong></span><span>Patch <strong data-summary="patch">—</strong></span><span>Bridge <strong data-summary="bridge">RELEASED</strong></span></div><div class="generator-quick-actions"><button data-action="preview">START PREVIEW</button><button data-action="live">LIVE MASTER</button><button data-action="release">RELEASE</button><button data-action="blackout">BLACKOUT</button><button data-action="details">DETAILS ON</button></div><div class="generator-view-note" id="generatorViewNote">Perform · bezpečný pracovní pohled pro živé ovládání</div></div><nav class="generator-view-tabs" aria-label="Generator workspaces"><button data-view="perform" class="active">PERFORM</button><button data-view="build">BUILD</button><button data-view="routing">ROUTING</button><button data-view="test">TEST</button></nav>';
  generatorMain.prepend(command);
  const previewHead = centerPanel?.querySelector('.generator-preview-head');
  if (previewHead && !previewHead.querySelector('[data-open-preview-window]')) {
    const windowButton = document.createElement('button');
    windowButton.type = 'button';
    windowButton.className = 'generator-preview-expand';
    windowButton.dataset.openPreviewWindow = 'true';
    windowButton.textContent = 'OPEN PREVIEW WINDOW';
    windowButton.addEventListener('click', () => {
      const previewWindow = window.open('generator-preview.html', 'leddj-generator-preview', 'popup,width=980,height=620,resizable=yes,scrollbars=no');
      if (!previewWindow) windowButton.textContent = 'POPUP BLOCKED · ALLOW WINDOWS';
      else { windowButton.textContent = 'PREVIEW WINDOW OPEN'; previewWindow.focus?.(); }
    });
    previewHead.append(windowButton);
  }
  const buildGuide = document.createElement('section');
  buildGuide.className = 'generator-build-guide';
  buildGuide.innerHTML = '<h3>Build guide · vytvoř patch v několika krocích</h3><div class="generator-build-steps"><button class="generator-build-step" data-build-step="preset"><strong>1 · Preset</strong><small>Začni hotovým základem nebo čistým patchem.</small></button><button class="generator-build-step" data-build-step="character"><strong>2 · Character</strong><small>Nastav energii, barvu, rychlost a intenzitu.</small></button><button class="generator-build-step" data-build-step="pipeline"><strong>3 · Pipeline</strong><small>Zapni moduly a uprav pořadí Node graphu.</small></button><button class="generator-build-step" data-build-step="save"><strong>4 · Save</strong><small>Ulož patch a připrav bezpečný preview.</small></button></div>';
  generatorMain.insertBefore(buildGuide, generatorMain.children[1] || null);

  const friendlyLabels = new Map([
    ['01 Generator Control', 'Control'],
    ['02 Preview / Master Frame', 'Preview'],
    ['03 Macros / Curves', 'Shape'],
    ['04 Live Operator', 'Live control'],
    ['05 Music Modes', 'Music'],
    ['05B Beat Intelligence', 'Beat & phrase'],
    ['06 Scene Morph', 'Transitions'],
    ['07 Journey Timeline', 'Journey'],
    ['08 Output Truth', 'Routing truth'],
    ['09 Field Test Controls', 'Hardware test'],
    ['Node graph v2', 'Node graph']
  ]);
  generatorMain.querySelectorAll('h2,h3').forEach((heading) => {
    const normalized = heading.textContent.trim();
    if (friendlyLabels.has(normalized)) heading.textContent = friendlyLabels.get(normalized);
  });

  const groupSelectors = {
    perform: ['.generator-operator-panel', '.generator-music-mode-panel', '.generator-beat-intel-panel', '.generator-scene-morph-panel', '.generator-journey-panel'],
    build: ['.generator-node-editor-panel'],
    routing: ['.generator-midi-panel', '.generator-output-truth-panel'],
    test: ['.generator-field-test-panel', '.generator-live-test-panel', '.generator-stability-panel']
  };
  const allGrouped = new Set();
  Object.entries(groupSelectors).forEach(([group, selectors]) => {
    selectors.forEach((selector) => generatorMain.querySelectorAll(selector).forEach((node) => {
      node.classList.add('generator-view-section');
      node.dataset.generatorViewGroup = group;
      allGrouped.add(node);
    }));
  });
  allGrouped.forEach((section) => {
    const header = section.querySelector(':scope > header');
    if (!header) return;
    header.classList.add('generator-section-header');
    const body = document.createElement('div');
    body.className = 'generator-section-body';
    [...section.children].filter((child) => child !== header).forEach((child) => body.append(child));
    section.append(body);
    const toggle = document.createElement('button');
    toggle.className = 'generator-section-toggle';
    toggle.type = 'button';
    toggle.textContent = 'COLLAPSE';
    toggle.addEventListener('click', () => {
      const collapsed = section.classList.toggle('generator-section-collapsed');
      toggle.textContent = collapsed ? 'EXPAND' : 'COLLAPSE';
    });
    header.append(toggle);
  });
  const viewNotes = {
    perform: 'Perform · bezpečný pracovní pohled pro živé ovládání',
    build: 'Build · tvorba patchů, modulů a node graphu',
    routing: 'Routing · MIDI, audio bridge a pravda výstupu',
    test: 'Test · diagnostika a fyzické testy výstupního řetězce'
  };
  const buildStepTargets = {
    preset: generatorMain.querySelector('.generator-preset-bank'),
    character: generatorMain.querySelector('.generator-macro-grid'),
    pipeline: generatorMain.querySelector('.generator-node-editor-panel'),
    save: document.getElementById('generatorSavePresetAs') || document.getElementById('generatorSave')
  };
  const presetBank = generatorMain.querySelector('.generator-preset-bank');
  const moduleList = generatorMain.querySelector('#generatorModuleList');
  const curveControls = generatorMain.querySelector('#generatorControls');
  const buildOnlyHeadings = [...generatorMain.querySelectorAll('h3')].filter((heading) => ['Preset bank', 'Modules', 'Curves'].includes(heading.textContent.trim()));
  presetBank?.classList.add('generator-build-only');
  moduleList?.classList.add('generator-build-only');
  curveControls?.classList.add('generator-build-only');
  buildOnlyHeadings.forEach((heading) => heading.classList.add('generator-build-only'));
  command.querySelectorAll('[data-build-step]').forEach((button) => button.addEventListener('click', () => {
    const target = buildStepTargets[button.dataset.buildStep];
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (button.dataset.buildStep === 'save') target?.focus?.();
  }));
  const setView = (view) => {
    allGrouped.forEach((node) => node.classList.toggle('generator-view-hidden', node.dataset.generatorViewGroup !== view));
    command.querySelectorAll('[data-view]').forEach((button) => button.classList.toggle('active', button.dataset.view === view));
    buildGuide.classList.toggle('visible', view === 'build');
    [presetBank, moduleList, curveControls, ...buildOnlyHeadings].forEach((node) => node?.classList.toggle('generator-build-only-hidden', view !== 'build'));
    command.querySelector('#generatorViewNote').textContent = viewNotes[view] || viewNotes.perform;
    localStorage.setItem('leddj.generator.workspace.v1', view);
  };
  command.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
  const clickMap = { preview: 'generatorPreview', live: 'generatorLive', release: 'generatorRelease', blackout: 'generatorBlackoutFrame' };
  command.querySelectorAll('[data-action]').forEach((button) => button.addEventListener('click', () => document.getElementById(clickMap[button.dataset.action])?.click()));
  const summaryNodes = Object.fromEntries([...command.querySelectorAll('[data-summary]')].map((node) => [node.dataset.summary, node]));
  const updateSummary = () => {
    summaryNodes.mode.textContent = document.getElementById('generatorModeBadge')?.textContent || 'OFF';
    summaryNodes.patch.textContent = document.getElementById('generatorPatchName')?.textContent || '—';
    summaryNodes.bridge.textContent = document.getElementById('generatorBridgeStatus')?.textContent || 'RELEASED';
  };
  updateSummary();
  window.setInterval(updateSummary, 500);
  let detailsVisible = true;
  const detailsButton = command.querySelector('[data-action="details"]');
  detailsButton.addEventListener('click', () => {
    detailsVisible = !detailsVisible;
    generatorMain.classList.toggle('generator-details-off', !detailsVisible);
    detailsButton.textContent = detailsVisible ? 'DETAILS ON' : 'DETAILS OFF';
  });
  let initialView = 'perform';
  try { initialView = ['perform', 'build', 'routing', 'test'].includes(localStorage.getItem('leddj.generator.workspace.v1')) ? localStorage.getItem('leddj.generator.workspace.v1') : 'perform'; } catch {}
  setView(initialView);
}
