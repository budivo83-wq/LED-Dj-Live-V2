// Mirror only canvases already rendered by Performance. No output runtime
// or hardware connection is created in the projection window.
export function previewWindowLayout(dataset) {
  if (dataset.previewMode === 'dual-small' || dataset.previewMode === 'dual-big') {
    return {
      title: dataset.previewMode === 'dual-big' ? 'Dual Big' : 'Dual Small',
      canvases: ['shaderPreviewCanvas', 'ledCanvas'],
      split: 'equal'
    };
  }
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
  const geometryStorageKey = 'leddj.previewWindowGeometry.v1';
  let popup, key, streams = [], captureTracks = [], frameMonitors = [], pinToken = '';
  let directCanvasProjection = null;
  let geometryPollId = 0;
  let lastSavedGeometry = '';
  function readStoredGeometry() {
    try {
      const value = JSON.parse(owner.localStorage.getItem(geometryStorageKey) || 'null');
      const width = Math.round(Number(value?.width));
      const height = Math.round(Number(value?.height));
      const left = Math.round(Number(value?.left));
      const top = Math.round(Number(value?.top));
      if (!Number.isFinite(left) || !Number.isFinite(top)
        || !Number.isFinite(width) || !Number.isFinite(height)
        || width < 320 || height < 240 || width > 10000 || height > 10000) return null;
      return { left, top, width, height };
    } catch { return null; }
  }
  function rememberGeometry() {
    if (!popup || popup.closed || popup.document?.fullscreenElement) return;
    try {
      const geometry = {
        left: Math.round(Number(popup.screenX)),
        top: Math.round(Number(popup.screenY)),
        width: Math.round(Number(popup.outerWidth)),
        height: Math.round(Number(popup.outerHeight))
      };
      if (!Number.isFinite(geometry.left) || !Number.isFinite(geometry.top)
        || geometry.width < 320 || geometry.height < 240) return;
      const serialized = JSON.stringify(geometry);
      if (serialized === lastSavedGeometry) return;
      owner.localStorage.setItem(geometryStorageKey, serialized);
      lastSavedGeometry = serialized;
    } catch {}
  }
  function startGeometryTracking() {
    if (geometryPollId) owner.clearInterval(geometryPollId);
    geometryPollId = owner.setInterval(rememberGeometry, 1000);
  }
  function stopGeometryTracking() {
    if (!geometryPollId) return;
    owner.clearInterval(geometryPollId);
    geometryPollId = 0;
  }
  function setCollapsed(value) {
    if (panel && panel.classList.contains('is-collapsed') !== value) collapse?.click();
  }
  function setRunnerMonitorActive(active) {
    try {
      owner.parent?.postMessage({ type: 'led-preview-monitor-active', active: active === true }, '*');
    } catch {}
  }
  function resizeProjection() {
    if (!popup || popup.closed) return;
    const layout = previewWindowLayout(doc.body.dataset);
    const sizes = {};
    for (const [index, id] of (layout?.canvases || []).entries()) {
      const equalSplit = layout?.split === 'equal';
      sizes[id] = { width: popup.innerWidth, height: popup.innerHeight *
        (layout.canvases.length === 2 ? (equalSplit ? 1/2 : (index === 0 ? 1/3 : 2/3)) : 1) };
    }
    owner.__ledPreviewWindowSizes = sizes;
    owner.__ledPreviewProjectionActive = true;
    owner.dispatchEvent(new owner.CustomEvent('led-preview-layout-changed'));
    rememberGeometry();
  }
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
    for (const cancel of frameMonitors) cancel();
    frameMonitors = [];
    for (const stream of streams) for (const track of stream.getTracks()) track.stop();
    streams = [];
    captureTracks = [];
    if (directCanvasProjection) {
      const { canvas, parent, nextSibling, styleAttribute } = directCanvasProjection;
      try {
        if (nextSibling?.parentNode === parent) parent.insertBefore(canvas, nextSibling);
        else parent.append(canvas);
        if (styleAttribute == null) canvas.removeAttribute('style');
        else canvas.setAttribute('style', styleAttribute);
      } catch {}
      directCanvasProjection = null;
    }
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
    body.style.gridTemplateRows = layout?.canvases.length === 2
      ? (layout.split === 'equal' ? '1fr 1fr' : '1fr 2fr')
      : '1fr';
    if (!layout) {
      setRunnerMonitorActive(false);
      body.textContent = 'Vyber Shader Big, Pixel Big nebo Stage.';
      return;
    }
    setRunnerMonitorActive(layout.canvases.length === 1 && layout.canvases[0] === 'ledCanvas');
    try {
      for (const id of layout.canvases) {
        const canvas = doc.getElementById(id);
        // Pixel Big does not need a video transport. Moving the already
        // rendered 2D canvas into the same-origin popup is a zero-copy direct
        // presentation path: no captureStream encoder, video decoder, frame
        // queue or second browser cadence. The canvas is restored by stop().
        if (id === 'ledCanvas' && canvas?.parentNode) {
          const sourceStyle = owner.getComputedStyle(canvas);
          directCanvasProjection = {
            canvas,
            parent: canvas.parentNode,
            nextSibling: canvas.nextSibling,
            styleAttribute: canvas.getAttribute('style')
          };
          // A moved canvas no longer inherits Performance CSS. Preserve the
          // operator's Preview Brightness filter explicitly, otherwise Pixel
          // Big becomes visibly darker than the embedded preview even though
          // its RGB frame and physical LED output were unchanged.
          const filter = sourceStyle?.filter && sourceStyle.filter !== 'none'
            ? sourceStyle.filter
            : 'none';
          canvas.style.cssText = 'display:block;width:100%;height:100%;min-width:0;min-height:0;image-rendering:pixelated;filter:' + filter;
          body.append(canvas);
          continue;
        }
        // Request exactly one captured frame after each completed source draw.
        // Leaving capture cadence fully automatic lets Chromium coalesce
        // canvas changes under load and can turn a 60 FPS source into a
        // visibly uneven 15-45 FPS detached video.
        let stream = canvas.captureStream(0);
        let captureTrack = stream.getVideoTracks?.()[0] || null;
        if (!captureTrack?.requestFrame) {
          for (const track of stream.getTracks()) track.stop();
          stream = canvas.captureStream();
          captureTrack = null;
        }
        streams.push(stream);
        if (captureTrack) captureTracks.push(captureTrack);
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
        const fpsBadge = popup.document.createElement('span');
        fpsBadge.dataset.previewFps = id;
        fpsBadge.textContent = 'Video — FPS';
        fpsBadge.title = 'Skutečné snímky předané videu prohlížečem. Nejde o nastavené FPS ani potvrzení FPS fyzických LED.';
        fpsBadge.style.cssText = 'position:fixed;left:8px;top:' + (8 + frameMonitors.length * 22)
          + 'px;padding:3px 6px;background:#0009;color:#cde8e8;font:11px monospace;pointer-events:none;border-radius:3px';
        body.append(fpsBadge);
        if (typeof video.requestVideoFrameCallback === 'function') {
          let callbackId = 0, active = true, started = 0, firstFrame = 0;
          let lastArrival = owner.performance.now();
          const staleTimer = owner.setInterval(() => {
            if (owner.performance.now() - lastArrival > 1000) {
              fpsBadge.textContent = 'Video 0.0 FPS';
              started = 0;
            }
          }, 500);
          const onVideoFrame = (now, metadata) => {
            if (!active) return;
            lastArrival = owner.performance.now();
            if (!started) { started = now; firstFrame = metadata.presentedFrames; }
            const elapsed = now - started;
            if (elapsed >= 500) {
              const fps = (metadata.presentedFrames - firstFrame) * 1000 / elapsed;
              fpsBadge.textContent = 'Video ' + fps.toFixed(1) + ' FPS';
              started = now;
              firstFrame = metadata.presentedFrames;
            }
            callbackId = video.requestVideoFrameCallback(onVideoFrame);
          };
          callbackId = video.requestVideoFrameCallback(onVideoFrame);
          frameMonitors.push(() => {
            active = false;
            owner.clearInterval(staleTimer);
            video.cancelVideoFrameCallback?.(callbackId);
          });
        }
      }
      const sourceBadge = popup.document.createElement('span');
      sourceBadge.dataset.previewSourceFps = '1';
      sourceBadge.textContent = directCanvasProjection ? 'Window — FPS' : 'Source — FPS';
      sourceBadge.title = directCanvasProjection
        ? 'Skutečné snímky kreslené přímo do projekčního okna bez captureStream.'
        : 'Skutečné dokončené snímky zdrojového preview před captureStream.';
      sourceBadge.style.cssText = 'position:fixed;left:8px;top:' + (8 + layout.canvases.length * 22)
        + 'px;padding:3px 6px;background:#0009;color:#9fffd6;font:11px monospace;pointer-events:none;border-radius:3px';
      body.append(sourceBadge);
      let sourceFrames = 0;
      let sourceWindowStarted = owner.performance.now();
      let sourceLastArrival = sourceWindowStarted;
      let sourceTargetFps = 0;
      let sourceRenderMs = 0;
      let sourceRenderer = '';
      const onSourceFrame = (event) => {
        sourceFrames += 1;
        sourceLastArrival = owner.performance.now();
        sourceTargetFps = Number(event?.detail?.targetFps || sourceTargetFps || 0);
        sourceRenderMs = Number(event?.detail?.renderMs || sourceRenderMs || 0);
        sourceRenderer = String(event?.detail?.renderer || sourceRenderer || '');
        for (const track of captureTracks) track.requestFrame();
      };
      owner.addEventListener('led-preview-frame', onSourceFrame);
      for (const track of captureTracks) track.requestFrame();
      const sourceFpsTimer = owner.setInterval(() => {
        const now = owner.performance.now();
        const elapsed = now - sourceWindowStarted;
        if (elapsed >= 500) {
          const fps = sourceFrames * 1000 / elapsed;
          sourceBadge.textContent = (directCanvasProjection ? 'Window ' : 'Source ') + fps.toFixed(1)
            + (sourceTargetFps > 0 ? ' / ' + sourceTargetFps.toFixed(0) : '') + ' FPS'
            + (sourceRenderMs > 0 ? ' · ' + sourceRenderMs.toFixed(1) + ' ms' : '');
          sourceBadge.title = 'Renderer: ' + (sourceRenderer || '--')
            + '. Čas zahrnuje složení a vykreslení jednoho zdrojového snímku.';
          sourceFrames = 0;
          sourceWindowStarted = now;
        }
        if (now - sourceLastArrival > 1000) {
          sourceBadge.textContent = directCanvasProjection ? 'Window 0.0 FPS' : 'Source 0.0 FPS';
        }
      }, 500);
      frameMonitors.push(() => {
        owner.removeEventListener('led-preview-frame', onSourceFrame);
        owner.clearInterval(sourceFpsTimer);
      });
      // Drive the source canvas from the visible projection window's vsync.
      // Edge can throttle requestAnimationFrame in the covered source window
      // even though this popup is actively presenting its captureStream.
      let projectionRaf = 0;
      let projectionClockActive = true;
      const tickProjection = () => {
        if (!projectionClockActive || !popup || popup.closed) return;
        owner.__ledPreviewProjectionTick?.();
        projectionRaf = popup.requestAnimationFrame(tickProjection);
      };
      projectionRaf = popup.requestAnimationFrame(tickProjection);
      frameMonitors.push(() => {
        projectionClockActive = false;
        popup?.cancelAnimationFrame?.(projectionRaf);
      });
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
      else {
        rememberGeometry();
        await projection.documentElement.requestFullscreen();
      }
    } catch {
      popup?.alert('Celou obrazovku lze zapnout také klávesou F11 v okně náhledu.');
    }
  }
  button.addEventListener('click', () => {
    if (popup && !popup.closed) { popup.focus(); return; }
    const storedGeometry = readStoredGeometry();
    const geometry = storedGeometry || { width: 960, height: 600 };
    const popupFeatures = ['popup', 'resizable=yes', `width=${geometry.width}`, `height=${geometry.height}`];
    if (storedGeometry) popupFeatures.push(`left=${geometry.left}`, `top=${geometry.top}`);
    popup = owner.open('', '_blank', popupFeatures.join(','));
    if (!popup) { owner.alert('Povol pro LED Dj Live otevírání vyskakovacích oken.'); return; }
    lastSavedGeometry = storedGeometry ? JSON.stringify(storedGeometry) : '';
    startGeometryTracking();
    pinToken = 'LED-DJ-PREVIEW-' + Date.now().toString(36).toUpperCase()
      + '-' + Math.random().toString(36).slice(2, 10).toUpperCase();
    popup.addEventListener('pagehide', () => {
      setRunnerMonitorActive(false);
      rememberGeometry();
      stopGeometryTracking();
      stop(); popup = null;
      delete owner.__ledPreviewWindowSizes;
      delete owner.__ledPreviewProjectionActive;
      setCollapsed(false);
      owner.dispatchEvent(new owner.CustomEvent('led-preview-layout-changed'));
    }, { once:true });
    popup.addEventListener('resize', resizeProjection);
    setCollapsed(true);
    popup.document.addEventListener('dblclick', event => {
      if (event.target.tagName === 'VIDEO' || event.target.tagName === 'CANVAS') void toggleFullscreen();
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
  owner.addEventListener('pagehide', () => {
    setRunnerMonitorActive(false);
    rememberGeometry();
    stopGeometryTracking();
    observer.disconnect(); stop(); popup?.close();
  }, { once:true });
  sync();
}
