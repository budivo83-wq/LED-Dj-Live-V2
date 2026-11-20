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
  let popup, key, streams = [];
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
    const body = popup.document.body;
    body.replaceChildren();
    popup.document.title = 'LED Dj Live · ' + (layout?.title || 'Preview');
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
        video.style.cssText = 'width:100%;height:100%;min-height:0;object-fit:contain';
        const style = owner.getComputedStyle(canvas);
        video.style.filter = style.filter;
        video.style.imageRendering = style.imageRendering;
        video.srcObject = stream;
        body.append(video);
      }
    } catch {
      stop();
      body.textContent = 'Tento prohlížeč nemůže přenést náhled.';
    }
  }
  button.addEventListener('click', () => {
    if (popup && !popup.closed) { popup.focus(); return; }
    popup = owner.open('', '_blank', 'popup,width=960,height=600');
    if (!popup) { owner.alert('Povol pro LED Dj Live otevírání vyskakovacích oken.'); return; }
    popup.addEventListener('pagehide', () => { stop(); popup = null; }, { once:true });
    sync();
  });
  const observer = new MutationObserver(sync);
  observer.observe(doc.body, { attributes:true, attributeFilter:['data-preview-mode','data-stage-preview-variant','data-shader-preview-size'] });
  owner.addEventListener('pagehide', () => { observer.disconnect(); stop(); popup?.close(); }, { once:true });
  sync();
}
