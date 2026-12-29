// Real-time browser smoke test: production Audio Analysis page, synthetic input,
// isolated origin/profile, no application server or physical output routes.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean)
  .map(dir => join(dir, 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
assert.ok(edge, 'Microsoft Edge is required');
const publicRoot = new URL('../public/', import.meta.url);
// Instrument only the test-served copy; production runtime has no trace cost.
const audioSource = readFileSync(new URL('audio_analysis.js', publicRoot), 'utf8');
const tracePoint = '  const currentBpm = beatPeriodMs ? 60000 / beatPeriodMs : 0;';
assert.ok(audioSource.includes(tracePoint));
const paintEndPoint = '  renderAudioMeters(now, rmsDb, peak, bpm, onset, kick, snare, clap, tom, hihat, vocal, drop);';
assert.ok(audioSource.includes(paintEndPoint));
const tracedAudioSource = audioSource.replace(tracePoint, `
  const trace = window.__audioTempoTrace || (window.__audioTempoTrace = []);
  trace.push({now, bestLag, bestScore, candidateBpm, stableBpm, interpolation,
    currentBpm: beatPeriodMs ? 60000 / beatPeriodMs : 0,
    onsetMax: Math.max(...tempoEnvelopeHistory),
    sampleSpan: (tempoEnvelopeTimeHistory.at(-1)-tempoEnvelopeTimeHistory[0]) / (tempoEnvelopeTimeHistory.length-1)});
  if(trace.length > 200) trace.shift();
`+tracePoint).replace(paintEndPoint, `
  renderAudioMeters(now, rmsDb, peak, bpm, onset, kick, snare, clap, tom, hihat, vocal, drop);
  const analysisCostMs = performance.now() - analysisStartedAt;
  const analysisCosts = window.__audioAnalysisCosts || (window.__audioAnalysisCosts = []);
  analysisCosts.push(analysisCostMs);
  if(analysisCosts.length > 2000) analysisCosts.shift();
`);
const harness = `<script>
let fixtureContext, fixtureSource, fixtureStream, waveformDraws = 0;
const errors = [];
window.addEventListener('error', e => errors.push(String(e.message)));
window.addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
const stroke = CanvasRenderingContext2D.prototype.stroke;
CanvasRenderingContext2D.prototype.stroke = function(...args) {
  if (this.canvas.id === 'waveCanvas') waveformDraws++;
  return stroke.apply(this, args);
};
Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
  fixtureContext = new AudioContext({sampleRate:48000});
  const buffer = fixtureContext.createBuffer(1, 48000 * 2, 48000);
  const data = buffer.getChannelData(0);
  for(let i=0;i<data.length;i++) {
    const beatTime = (i / 48000) % 0.5;
    if(beatTime < 0.12) data[i] = 0.85 * Math.sin(2*Math.PI*70*beatTime) * Math.exp(-beatTime*35);
  }
  fixtureSource = fixtureContext.createBufferSource();
  fixtureSource.buffer = buffer; fixtureSource.loop = true;
  const destination = fixtureContext.createMediaStreamDestination();
  fixtureSource.connect(destination); fixtureStream = destination.stream;
  await fixtureContext.resume(); fixtureSource.start();
  return fixtureStream;
} });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function check(ok, message) { if(!ok) throw Error(message); }
async function phase(name, duration) {
  await fetch('/progress?phase='+name);
  const started = performance.now(), drawsBefore = waveformDraws, audioStarted = fixtureContext?.currentTime;
  const costStart = (window.__audioAnalysisCosts || []).length;
  const timestamps = [], bpms = [], ages = [], storageAges = [];
  while(performance.now() - started < duration) {
    await sleep(100);
    const state = window.leddjAudioAnalysisState;
    if(state) {
      if(timestamps.at(-1) !== state.timestamp) timestamps.push(state.timestamp);
      ages.push(performance.now()-state.timestamp);
      if(state.bpm) bpms.push(state.bpm);
    }
    const bpm = JSON.parse(localStorage.getItem('leddj.audioAnalysis.bpm.v1') || 'null');
    if(bpm) storageAges.push(Date.now()-bpm.at);
  }
  const sorted = bpms.sort((a,b)=>a-b);
  const analysisCosts = (window.__audioAnalysisCosts || []).slice(costStart).sort((a,b)=>a-b);
  const costPercentile = value => analysisCosts[Math.min(analysisCosts.length - 1, Math.floor(analysisCosts.length * value))] || 0;
  return {name, observations:timestamps.length, draws:waveformDraws-drawsBefore,
    maxStateAgeMs:Math.round(Math.max(0,...ages)), maxBpmAgeMs:Math.max(0,...storageAges),
    bpmMedian:sorted[Math.floor(sorted.length/2)] || 0, bpmSamples:bpms.length,
    analysisCostMs:{count:analysisCosts.length,p50:Number(costPercentile(.5).toFixed(3)),
      p95:Number(costPercentile(.95).toFixed(3)),max:Number((analysisCosts.at(-1)||0).toFixed(3))},
    audioClockRatio:audioStarted == null ? null : (fixtureContext.currentTime-audioStarted)*1000/(performance.now()-started),
    tempoTrace:(window.__audioTempoTrace || []).filter(item=>item.now>=started).map(item=>Object.fromEntries(Object.entries(item).map(([key,value])=>[key,Math.round(value*1000)/1000])))};
}
window.addEventListener('DOMContentLoaded', async () => {
  const phases = [];
  let result;
  try {
    for(let i=0;i<100 && !window.__leddjAudioAnalysisLoaded;i++) await sleep(50);
    check(window.__leddjAudioAnalysisLoaded, 'Audio module did not load');
    document.getElementById('startBtn').click();
    phases.push(await phase('visible-warmup', 14000));
    check(phases[0].draws > 150, 'visible waveform did not render');
    check(phases[0].analysisCostMs.count > 150, 'analysis cost trace did not sample the active hot path');
    check(phases[0].analysisCostMs.p95 < 33.34, 'analysis p95 exceeded the 30 FPS frame budget');
    document.querySelector('[data-close-audio]').click();
    check(document.body.classList.contains('audio-ui-hidden'), 'Hide action failed');
    phases.push(await phase('hidden', 7000));
    check(phases[1].draws === 0, 'hidden waveform still renders');
    check(fixtureStream.getTracks().every(track=>track.readyState==='live'), 'hide stopped input');
    window.postMessage({type:'audio-analysis-show'}, location.origin);
    await sleep(100);
    phases.push(await phase('shown', 3000));
    check(!document.body.classList.contains('audio-ui-hidden'), 'Show message failed');
    check(phases[2].draws > 40, 'shown waveform did not resume');
    for(const entry of phases.slice(1)) {
      check(entry.observations > 20 && entry.maxStateAgeMs < 500, entry.name+' stale analysis');
      check(entry.bpmSamples > 20, entry.name+' missing BPM');
      check(entry.maxBpmAgeMs < 1500, entry.name+' stale BPM publication');
    }
    document.getElementById('startBtn').click();
    await sleep(400);
    const stoppedAt = window.leddjAudioAnalysisState?.timestamp, stoppedDraws = waveformDraws;
    await sleep(700);
    check(window.leddjAudioAnalysisState?.timestamp===stoppedAt, 'analysis continued after stop');
    check(waveformDraws===stoppedDraws, 'waveform continued after stop');
    check(fixtureStream.getTracks().every(track=>track.readyState==='ended'), 'stop leaked tracks');
    await fixtureContext.close();
    document.getElementById('startBtn').click();
    phases.push(await phase('restarted', 2000));
    check(phases.at(-1).observations > 10 && phases.at(-1).draws > 25, 'restart failed');
    check(errors.length===0, errors.join('; '));
    const accuracyPassed = phases.slice(1,3).every(entry => Math.abs(entry.bpmMedian-120)<8);
    result = {ok:accuracyPassed, lifecyclePassed:true, accuracyPassed,
      error:accuracyPassed ? undefined : '120 BPM fixture exceeds the 8 BPM median tolerance',
      scope:'Headless Edge, actual Audio Analysis, 120 BPM synthetic Web Audio input; CSS hide/show, stop/restart. No physical microphone or OS minimization.', phases};
  } catch(error) { result={ok:false,error:String(error.stack||error), errors, phases}; }
  finally {
    try { fixtureSource?.stop(); await fixtureContext?.close(); } catch {}
    await fetch('/result', {method:'POST',body:JSON.stringify(result)});
  }
});
</script>`;
const html = readFileSync(new URL('audio-analysis.html', publicRoot), 'utf8').replace('</head>', harness+'</head>');
let finish;
const outcome = new Promise(resolve => { finish = resolve; });
const server = createServer(async (req,res) => {
  const url = new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/result' && req.method==='POST') {
    let body=''; for await(const chunk of req) body+=chunk;
    res.end(); finish(JSON.parse(body)); return;
  }
  if(url.pathname==='/progress') { console.log('[audio-browser] '+url.searchParams.get('phase')); res.end(); return; }
  if(url.pathname==='/audio-analysis.html') { res.setHeader('Content-Type','text/html'); res.end(html); return; }
  if(url.pathname==='/audio_analysis.js') { res.setHeader('Content-Type','text/javascript'); res.end(tracedAudioSource); return; }
  if(!['/audio_analysis.js','/runtime/audio_analysis_scheduler.js','/runtime/audio_bridge_peaks.js','/audio_analysis.css'].includes(url.pathname)) { res.writeHead(404); res.end(); return; }
  try { res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'text/javascript'); res.end(readFileSync(new URL('.'+url.pathname,publicRoot))); }
  catch { res.writeHead(404); res.end(); }
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const profile = mkdtempSync(join(tmpdir(),'led-audio-browser-'));
const browser = spawn(edge,['--headless=new','--no-first-run','--disable-background-networking',
  '--disable-extensions','--autoplay-policy=no-user-gesture-required','--mute-audio',
  '--user-data-dir='+profile, 'http://127.0.0.1:'+server.address().port+'/audio-analysis.html?audioWindow=1'],
  {stdio:'ignore',windowsHide:true});
browser.on('error', error=>finish({ok:false,error:String(error)}));
let timeout;
try {
  const result=await Promise.race([outcome,new Promise(resolve=>{timeout=setTimeout(()=>resolve({ok:false,error:'browser timeout'}),60000);})]);
  console.log(JSON.stringify(result,null,2));
  assert.equal(result.ok,true,result.error);
} finally { clearTimeout(timeout); browser.kill(); server.close(); server.closeAllConnections(); }
