import assert from 'node:assert/strict';
import { getAudioAnimationProfile, listAudioAnimationProfiles, saveAudioAnimationProfile } from '../public/runtime/audio_animation_profiles.js';

const storage = new Map();
const fakeStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
const bass = getAudioAnimationProfile('Bass Pressure', null, fakeStorage);
assert.equal(bass[0].target, 'scale');
assert.ok(listAudioAnimationProfiles().includes('shader_drop_mandala'));
saveAudioAnimationProfile('shader_drop_mandala', [{ target: 'intensity', source: 'drop', mode: 'trigger', amount: 0.9 }], fakeStorage);
assert.equal(getAudioAnimationProfile('Drop Mandala', null, fakeStorage)[0].amount, 0.9);
console.log('Audio animation profiles: PASS (built-ins, normalization, per-animation persistence).');
