import assert from 'node:assert/strict';
import { getAudioAnimationProfile, listAudioAnimationProfiles, saveAudioAnimationProfile } from '../public/runtime/audio_animation_profiles.js';

const storage = new Map();
const fakeStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
const prism = getAudioAnimationProfile('Prism Field', null, fakeStorage);
assert.equal(prism[0].target, 'shaderParam0');
assert.ok(listAudioAnimationProfiles().includes('shader_stellar_gate'));
saveAudioAnimationProfile('shader_stellar_gate', [{ target: 'shaderParam3', source: 'onset', mode: 'trigger', amount: 0.9 }], fakeStorage);
assert.equal(getAudioAnimationProfile('Stellar Gate', null, fakeStorage)[0].amount, 0.9);
console.log('Audio animation profiles: PASS (built-ins, normalization, per-animation persistence).');
