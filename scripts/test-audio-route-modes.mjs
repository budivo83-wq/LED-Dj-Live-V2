import assert from 'node:assert/strict';
import { applyAudioRouter, getAudioRouterRouteTrace, getAudioRouterTargetBus } from '../public/runtime/audio_router.js';
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);
const audio = {enabled:true,bass:.6,beatPulse:.5,downbeat:.25,at:1000};
const route = {source:'bass',target:'shaderParam0',amount:.5,threshold:.2,min:.1,max:.9,curve:'linear'};
// Gate maps .6 to .5; Min/Max map that to .5.
for (const [mode,expected] of Object.entries({add:.45,pulse:.45,multiply:.25,replace:.35,trigger:.45,quantizeToBeat:.325,quantizeToBar:.2625})) {
  const config = {active:true,routes:[{...route,mode}]};
  near(applyAudioRouter([.2],audio,config).params[0],expected);
  const bus = getAudioRouterTargetBus(audio,config).shaderParam0;
  near(bus, mode==='quantizeToBeat'?.125:mode==='quantizeToBar'?.0625:.25);
}
const smooth = {active:true,routes:[{...route,mode:'add',threshold:0,min:0,max:1,attackMs:100,releaseMs:200}]};
const evaluate = (bass,at) => {
  const a={enabled:true,bass,at};
  const value=applyAudioRouter([0],a,smooth).params[0];
  near(value,getAudioRouterTargetBus(a,smooth).shaderParam0);
  return value;
};
near(evaluate(0,2000),0);
const attack=evaluate(1,2100);
near(attack,.5*(1-Math.exp(-1)));
near(evaluate(0,2200),attack*Math.exp(-.5));
near(applyAudioRouter([.2],audio,{active:false,routes:[route]}).params[0],.2);
const soloConfig = { active: true, routes: [
  { ...route, target: 'shaderParam0', solo: true },
  { ...route, target: 'shaderParam1' }
] };
const soloParams = applyAudioRouter([0, 0], audio, soloConfig).params;
near(soloParams[0], .25);
near(soloParams[1], 0);
const muteParams = applyAudioRouter([0], audio, { active: true, routes: [{ ...route, muted: true }] }).params;
near(muteParams[0], 0);
const trace = getAudioRouterRouteTrace(audio, {shaderParam3:.2}, {active:true, routes:[{...route, target:'shaderParam3', mode:'add'}]});
near(trace[0].final, .45);
assert.equal(trace[0].target, 'shaderParam3');
console.log('PASS: all seven modes, gate, min/max, attack/release and shader bus parity');

const pulse = {active:true,routes:[{...route,mode:'pulse',threshold:.2,min:.2,max:.8,attackMs:100,releaseMs:200}]};
const tick = (bass,at) => {
  const a={enabled:true,bass,at};
  const params=applyAudioRouter([.1,.5,.5,.5],a,pulse).params;
  near(params[0]-.1,getAudioRouterTargetBus(a,pulse).shaderParam0);
  return params;
};
near(tick(.1,3000)[0],.1);
near(tick(1,3100)[0],.1);
near(tick(1,3150)[0],.3);
const peak=tick(1,3200);
near(peak[0],.5);
near(tick(1,3300)[0],.3);
const rest=tick(1,3400);
near(rest[0],.1);
near(tick(1,3500)[0],.1); // held signal cannot retrigger
tick(0,3600);
tick(1,3700);
near(tick(1,3800)[0],.5);
const {renderByName}=await import('../public/shader_anim_engine.js');
let changed=false;
for(let x=0;x<1;x+=.1) {
  if(JSON.stringify(renderByName('shader_prism_field',x,.37,1,peak)) !==
     JSON.stringify(renderByName('shader_prism_field',x,.37,1,rest))) changed=true;
}
assert.ok(changed,'Pulse envelope must change actual shader animation output');
console.log('PASS: pulse attack, release, gate, rearm, held input and shader render output');
