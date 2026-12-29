import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
  .filter(Boolean)
  .map(dir => join(dir, 'Microsoft/Edge/Application/msedge.exe'))
  .find(existsSync);
assert.ok(edge, 'Microsoft Edge is required');

const publicRoot = new URL('../public/', import.meta.url);
const modules = [
  '/runtime/audio_control_plane.js',
  '/runtime/audio_reactive_state.js',
  '/runtime/audio_control_profiles.js',
  '/runtime/audio_animation_profiles.js',
  '/runtime/audio_modulation_engine.js',
  '/runtime/audio_router.js'
];
const page = `<head><link rel="stylesheet" href="/performance.css"></head><body class="performance-page"><main id="audioReactivePanelMount"></main><script type="module">
const errors = [];
window.addEventListener('error', event => errors.push(String(event.message)));
window.addEventListener('unhandledrejection', event => errors.push(String(event.reason)));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let result;
try {
  localStorage.setItem('leddj.audioControl.profile.v1', JSON.stringify({profile:'beat'}));
  const control = await import('/runtime/audio_control_plane.js');
  const reactive = await import('/runtime/audio_reactive_state.js');
  reactive.setAudioReactiveSnapshot({enabled:true,at:Date.now(),source:'browser-fixture',values:{bass:.8,mid:.6,treble:.7,energy:.75,beatPulse:.9,kick:.8,impact:.7,groove:.6}});
  const cleanup = control.initAudioControlPlane({mount:document.getElementById('audioReactivePanelMount')});
  await sleep(350);
  const mountText = document.getElementById('audioReactivePanelMount').innerText;
  if (!mountText.includes('AUDIO REACTIVE') || !mountText.includes('CONNECTED')) throw Error('audio control panel did not render connected state');
  const detailsButton = document.getElementById('audioRouterDetails');
  const advanced = document.querySelector('.audio-router-detail');
  if (!detailsButton || !advanced || advanced.getBoundingClientRect().width <= 0) throw Error('audio router details did not render expanded');
  detailsButton.click();
  if (advanced.getBoundingClientRect().width !== 0 || localStorage.getItem('leddj.audioRouter.details.v1') !== '0') throw Error('audio router compact mode was not applied');
  detailsButton.click();
  if (advanced.getBoundingClientRect().width <= 0 || localStorage.getItem('leddj.audioRouter.details.v1') !== '1') throw Error('audio router details mode was not restored');
  if (document.getElementById('audioControlProfileSelect') || document.getElementById('audioControlMasterToggle')) throw Error('legacy audio controls are still rendered');
  if (reactive.getEffectiveAudioReactiveState({enabled:true,bass:1}).bass !== 0) throw Error('disabled router did not isolate audio analysis');
  const saved = () => JSON.parse(localStorage.getItem('leddj.audioRouter.v1'));
  const change = (selector, value, type = 'change') => {
    const element = document.querySelector(selector);
    if (!element) throw Error('Missing control: ' + selector);
    if (element.type === 'checkbox') element.checked = value;
    else element.value = value;
    element.dispatchEvent(new Event(type, {bubbles:true}));
  };
  const equal = (actual, expected, label) => { if (actual !== expected) throw Error(label + ': ' + actual + ' != ' + expected); };
  change('#audioRouterActive', true);
  equal(saved().active, true, 'enable');
  change('#audioRouterInputGate', '.2', 'input');
  change('#audioRouterInputGain', '1.4', 'input');
  equal(saved().inputGate, .2, 'global gate');
  equal(saved().inputGain, 1.4, 'global gain');
  for (const preset of ['ambient', 'bass-impact', 'club', 'minimal', 'full-reactive']) {
    change('#audioRouterPreset', preset);
    equal(saved().preset, preset, 'preset');
  }
  document.getElementById('audioRouterAdd').click();
  for (const [field, value] of [['source','clap'], ['target','shaderParam2'], ['mode','replace'], ['curve','exponential']]) {
    change('.audio-router-' + field, value);
    equal(saved().routes[0][field], value, field);
  }
  for (const [field, key, value] of [['amount','amount',.37], ['threshold','threshold',.21], ['min','min',.1], ['max','max',.8], ['attack','attackMs',120], ['release','releaseMs',450]]) {
    change('.audio-router-' + field + '-input', String(value), field === 'attack' || field === 'release' ? 'change' : 'input');
    equal(saved().routes[0][key], value, key);
  }
  change('.audio-router-enabled', false);
  equal(saved().routes[0].enabled, false, 'route enable');
  document.getElementById('audioRouterProfileName').value = 'Browser test';
  document.getElementById('audioRouterSaveProfile').click();
  const expectedRoutes = JSON.stringify(saved().routes);
  document.querySelector('.audio-router-remove').click();
  change('#audioRouterSavedProfile', 'Browser test');
  equal(JSON.stringify(saved().routes), expectedRoutes, 'profile restore');
  cleanup();
  const cleanupAgain = control.initAudioControlPlane({mount:document.getElementById('audioReactivePanelMount')});
  equal(document.querySelector('.audio-router-curve').value, 'exponential', 'remount curve');
  equal(document.querySelector('.audio-router-release-input').value, '450', 'remount release');
  document.getElementById('audioRouterReset').click();
  equal(saved().active, false, 'safe reset enable');
  equal(document.getElementById('audioRouterInputGate').value, '0', 'reset gate UI');
  equal(document.getElementById('audioRouterInputGain').value, '1', 'reset gain UI');
  document.querySelector('.audio-router-learn').click();
  document.getElementById('audioRouterCalibrate').click();
  for (let i = 0; i < 24; i++) {
    reactive.setAudioReactiveSnapshot({enabled:true,at:Date.now(),values:{bass:.8,mid:.4,energy:.6}});
    await sleep(130);
  }
  equal(document.querySelector('.audio-router-learn').textContent, 'LEARN', 'learn completed');
  equal(document.getElementById('audioRouterCalibrate').disabled, false, 'calibration completed');
  equal(Number(document.getElementById('audioRouterInputGain').value), saved().inputGain, 'calibration persisted');
  cleanupAgain();
  if (errors.length) throw Error(errors.join('; '));
  result = {ok:true, panelRendered:true, connected:true, routerDisabledIsolation:true, errors};
} catch (error) {
  result = {ok:false,error:String(error?.stack || error),errors};
}
await fetch('/result',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(result)});
</script>`;

let finish;
const outcome = new Promise(resolve => { finish = resolve; });
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/result' && req.method === 'POST') {
    let body = ''; for await (const chunk of req) body += chunk;
    res.end(); finish(JSON.parse(body)); return;
  }
  if (url.pathname === '/') { res.setHeader('Content-Type', 'text/html'); res.end(page); return; }
  if (url.pathname === '/performance.css') { res.setHeader('Content-Type', 'text/css'); res.end(readFileSync(new URL('../public/performance.css', import.meta.url), 'utf8')); return; }
  if (!modules.includes(url.pathname)) { res.writeHead(404); res.end(); return; }
  try {
    res.setHeader('Content-Type', 'text/javascript');
    res.end(readFileSync(new URL('.' + url.pathname, publicRoot), 'utf8'));
  } catch { res.writeHead(404); res.end(); }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const profile = mkdtempSync(join(tmpdir(), 'led-audio-control-browser-'));
const browser = spawn(edge, [
  '--headless=new', '--no-first-run', '--disable-background-networking',
  '--disable-extensions', '--autoplay-policy=no-user-gesture-required',
  '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port
], {stdio:'ignore', windowsHide:true});
let timer;
try {
  const result = await Promise.race([
    outcome,
    new Promise(resolve => { timer = setTimeout(() => resolve({ok:false,error:'browser timeout'}), 30000); })
  ]);
  console.log(JSON.stringify(result, null, 2));
  assert.equal(result.ok, true, result.error);
} finally {
  clearTimeout(timer);
  browser.kill();
  server.close();
  server.closeAllConnections();
}
