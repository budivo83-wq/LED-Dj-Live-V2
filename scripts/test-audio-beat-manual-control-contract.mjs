import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../public/audio_analysis.js', import.meta.url), 'utf8');
const tempoStart = source.indexOf('const tempoControls =');
const tempoEnd = source.indexOf('const phaseControls =', tempoStart);
assert.ok(tempoStart >= 0 && tempoEnd > tempoStart, 'tempo control boundary must exist');
const tempo = source.slice(tempoStart, tempoEnd);
assert.match(tempo, /id="tempoAuto"/, 'auto BPM control must remain available');
assert.match(tempo, /id="manualBpm"/, 'manual BPM control must remain available');
assert.match(tempo, /id="tapTempo"/, 'tap tempo control must remain available');
assert.match(tempo, /Math\.max\(40, Math\.min\(240, Number\(manualBpmNode\.value\)/, 'manual BPM must be bounded to a safe range');
assert.match(tempo, /tapTempoTimes\.push\(now\)/, 'tap tempo must collect tap timestamps');
assert.match(tempo, /tapTempoTimes\.length >= 2/, 'tap tempo must wait for at least two taps');
assert.match(tempo, /tempoConfidence = 1/, 'manual tap tempo must establish confidence');

const phaseStart = source.indexOf('const phaseControls =');
const phaseEnd = source.indexOf('const tempoCandidatesSummary', phaseStart);
const phase = source.slice(phaseStart, phaseEnd);
assert.match(phase, /phaseNudgeBack/, 'backward phase nudge must remain available');
assert.match(phase, /phaseNudgeForward/, 'forward phase nudge must remain available');
assert.match(phase, /beatPhaseOffsetMs \+= delta/, 'phase nudge must update the offset');
assert.match(phase, /lastBeatAt \+= delta/, 'phase nudge must move the active beat anchor');
assert.match(phase, /manualDropBeat/, 'manual drop/beat-one control must remain available');
assert.match(phase, /setBeatOne\(performance\.now\(\), 1, 'drop'\)/, 'manual drop must re-anchor beat one');

const beatStart = source.indexOf('function setBeatOne(');
const beatEnd = source.indexOf('function advanceBeat(', beatStart);
const beat = source.slice(beatStart, beatEnd);
assert.match(beat, /cycleBeat = 1/, 'beat one must reset cycle beat');
assert.match(beat, /beatInBar = 1/, 'beat one must reset beat in bar');
assert.match(beat, /bar32 = 1/, 'beat one must reset bar');
assert.match(beat, /lastBeatAt = now/, 'beat one must reset the clock anchor');
assert.match(beat, /RE-ANCHORED AFTER DROP/, 'drop re-anchor must be visible');

assert.match(source, /cycleLengthSelect\?\.addEventListener\('change'/, 'cycle length changes must be handled');
assert.match(source, /cycleLength = Number\(cycleLengthSelect\.value\) \|\| 128/, 'cycle length must have a safe default');

console.log('Audio manual beat control contract: PASS (tap tempo, BPM bounds, phase, beat one, drop re-anchor, cycle length).');
