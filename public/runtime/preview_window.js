// Mirror only canvases already rendered by Performance. No output runtime
// or hardware connection is created in the projection window.
export function previewWindowLayout(dataset) {
  if (dataset.previewMode === 'shader' && dataset.shaderPreviewSize === 'big')
    return { title: 'Shader Big', canvases: ['shaderPreviewCanvas'] };
  if (dataset.previewMode === 'pixel-big')
    return { title: 'Pixel Big', canvases: ['ledCanvas'] };
  if (dataset.previewMode === 'stage') {
    const detail = { pixel: 'stagePixelPreviewCanvas', shader: 'stageShaderPreviewCanvas' }[dataset.stagePreviewVariant];
    return { title: 'Stage', canvases: detail ? [detail, 'stagePreviewCanvas'] : ['stagePreviewCanvas'] };
  }
  return null;
}

export function bindPreviewWindow(doc) {
  const button = doc.getElementById('previewWindowBtn');
  if (!button || button.dataset.bound) return;
  button.dataset.bound = '1';
  const owner = doc.defaultView;
  const collapse = doc.getElementById('previewCollapseToggle');
  const panel = doc.getElementById('previewPanel');
  function setCollapsed(value) {
    if (panel && panel.classList.contains('is-collapsed') !== value) collapse?.click();
  }
  function resizeProjection() {
    if (!popup || popup.closed) return;
    const layout = previewWindowLayout(doc.body.dataset);
    const sizes = {};
    for (const [index, id] of (layout?.canvases || []).entries()) {
      sizes[id] = { width: popup.innerWidth, height: popup.innerHeight *
        (layout.canvases.length === 2 ? (index === 0 ? 1/3 : 2/3) : 1) };
    }
    owner.__ledPreviewWindowSizes = sizes;
    owner.dispatchEvent(new owner.CustomEvent('led-preview-layout-changed'));
  }
  let popup, key, streams = [], pinToken = '';
  async function pinAlwaysOnTop() {
    if (!popup || popup.closed || !pinToken) return;
    const token = pinToken;
    try {
      await owner.fetch('/api/windows/preview-topmost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ titleToken: token })
      });
    } catch {}
    if (popup && !popup.closed && pinToken === token) {
      pinToken = '';
      const layout = previewWindowLayout(doc.body.dataset);
      popup.document.title = 'LED Dj Live · ' + (layout?.title || 'Preview');
    }
  }
  function stop() {
    for (const stream of streams) for (const track of stream.getTracks()) track.stop();
    streams = [];
    key = null;
  }
  function sync() {
    const layout = previewWindowLayout(doc.body.dataset);
    button.disabled = !layout;
    if (!popup || popup.closed) return;
    const next = layout?.canvases.join(',') || 'idle';
    if (next === key) return;
    stop();
    key = next;
    resizeProjection();
    const body = popup.document.body;
    body.replaceChildren();
    popup.document.title = 'LED Dj Live · ' + (layout?.title || 'Preview') + (pinToken ? ' · ' + pinToken : '');
    body.style.cssText = 'margin:0;height:100vh;background:black;color:white;font:16px system-ui;display:grid;align-items:center;text-align:center;overflow:hidden';
    body.style.gridTemplateRows = layout?.canvases.length === 2 ? '1fr 2fr' : '1fr';
    if (!layout) {
      body.textContent = 'Vyber Shader Big, Pixel Big nebo Stage.';
      return;
    }
    try {
      for (const id of layout.canvases) {
        const canvas = doc.getElementById(id);
        const stream = canvas.captureStream();
        streams.push(stream);
        const video = popup.document.createElement('video');
        video.muted = video.autoplay = video.playsInline = true;
        video.style.cssText = 'width:100%;height:100%;min-width:0;min-height:0;object-fit:fill';
        // Preserve geometry while captureStream catches up after a resize.
        if (id === 'shaderPreviewCanvas' || id === 'stageShaderPreviewCanvas') video.style.objectFit = 'contain';
        const style = owner.getComputedStyle(canvas);
        video.style.filter = style.filter;
        video.style.imageRendering = style.imageRendering;
        video.srcObject = stream;
        body.append(video);
      }
      const full = popup.document.createElement('button');
      full.type = 'button';
      full.textContent = 'Celá obrazovka';
      full.title = 'Přesuň okno na zvolený monitor a zapni celou obrazovku. Esc pro návrat.';
      full.style.cssText = 'position:fixed;right:12px;top:12px;padding:6px 12px;color:white;background:#181818;border:1px solid #666;border-radius:4px;cursor:pointer';
      full.hidden = Boolean(popup.document.fullscreenElement);
      full.addEventListener('click', toggleFullscreen);
      body.append(full);
    } catch {
      stop();
      body.textContent = 'Tento prohlížeč nemůže přenést náhled.';
    }
  }
  async function toggleFullscreen() {
    const projection = popup?.document;
    if (!projection) return;
    try {
      if (projection.fullscreenElement) await projection.exitFullscreen();
      else await projection.documentElement.requestFullscreen();
    } catch {
      popup?.alert('Celou obrazovku lze zapnout také klávesou F11 v okně náhledu.');
    }
  }
  button.addEventListener('click', () => {
    if (popup && !popup.closed) { popup.focus(); return; }
    popup = owner.open('', '_blank', 'popup,resizable=yes,width=960,height=600');
    if (!popup) { owner.alert('Povol pro LED Dj Live otevírání vyskakovacích oken.'); return; }
    pinToken = 'LED-DJ-PREVIEW-' + Date.now().toString(36).toUpperCase()
      + '-' + Math.random().toString(36).slice(2, 10).toUpperCase();
    popup.addEventListener('pagehide', () => {
      stop(); popup = null;
      delete owner.__ledPreviewWindowSizes;
      setCollapsed(false);
      owner.dispatchEvent(new owner.CustomEvent('led-preview-layout-changed'));
    }, { once:true });
    popup.addEventListener('resize', resizeProjection);
    setCollapsed(true);
    popup.document.addEventListener('dblclick', event => {
      if (event.target.tagName === 'VIDEO') void toggleFullscreen();
    });
    popup.document.addEventListener('fullscreenchange', () => {
      const control = popup?.document.querySelector('button');
      if (control) control.hidden = Boolean(popup.document.fullscreenElement);
    });
    sync();
    void pinAlwaysOnTop();
  });
  collapse?.addEventListener('click', () => {
    if (popup && !popup.closed && !panel?.classList.contains('is-collapsed')) popup.close();
  });
  const observer = new MutationObserver(sync);
  observer.observe(doc.body, { attributes:true, attributeFilter:['data-preview-mode','data-stage-preview-variant','data-shader-preview-size'] });
  owner.addEventListener('pagehide', () => { observer.disconnect(); stop(); popup?.close(); }, { once:true });
  sync();
}
