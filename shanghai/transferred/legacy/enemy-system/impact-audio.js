import {loadNativeAudio} from '../native-assets.js';

// Frequencies are in Hz and envelope lengths in seconds. Each contact has a
// short band of noise for the transient and one or two pitched resonances.
const timbres = {
  sealDraft:{
    noise:{frequency:427,duration:.78,gain:.193,peak:.46},
    tones:[{wave:'sine',from:46,to:104,duration:.86,gain:.23},
      {wave:'triangle',from:156,to:93,duration:.34,gain:.081,delay:.28},
      {wave:'sine',from:423,to:401,duration:.29,gain:.083,delay:.475,ring:true},
      {wave:'sine',from:636,to:627,duration:.26,gain:.048,delay:.56,ring:true}],
  },
  sealDepth:{
    noise:{frequency:178,duration:.78,gain:.15,peak:.25},
    tones:[{wave:'sine',from:57,to:77,duration:1.24,gain:.20},
      {wave:'triangle',from:112,to:75,duration:1.17,gain:.075,delay:.08}],
  },
  chainRasp:{
    noise:{frequency:779,duration:.42,gain:.108,peak:.135},
    tones:[{wave:'triangle',from:256,to:222,duration:.22,gain:.085},
      {wave:'sine',from:788,to:746,duration:.18,gain:.073,delay:.117},
      {wave:'sine',from:552,to:489,duration:.24,gain:.085,delay:.204}],
  },
  chainCatch:{
    noise:{frequency:1130,duration:.29,gain:.235},
    tones:[{wave:'sine',from:138,to:44,duration:.64,gain:.43},
      {wave:'triangle',from:263,to:204,duration:.27,gain:.17},
      {wave:'sine',from:823,to:779,duration:.44,gain:.128,delay:.018},
      {wave:'sine',from:1206,to:1177,duration:.34,gain:.071,delay:.072}],
  },
  sealAwake:{
    noise:{frequency:410,duration:.39,gain:.12,peak:.14},
    tones:[{wave:'triangle',from:142,to:73,duration:.89,gain:.126},
      {wave:'sine',from:94,to:59,duration:.82,gain:.23},
      {wave:'sine',from:385,to:369,duration:1.14,gain:.072,delay:.036}],
  },
  // The paired ascending notes end before the earliest wave reaches the
  // player's feet. The opening and defeat own their own, lower intervals.
  surgeJump:{
    noise:{frequency:2230,duration:.041,gain:.055},
    tones:[{wave:'sine',from:838,to:882,duration:.084,gain:.133},
      {wave:'sine',from:1280,to:1320,duration:.105,gain:.118,delay:.047}],
  },
  emberBreak:{
    noise:{frequency:1820,duration:.31,gain:.24},
    tones:[{wave:'triangle',from:327,to:112,duration:.18,gain:.11},
      {wave:'sine',from:140,to:49,duration:.57,gain:.32},
      {wave:'sine',from:587,to:587,duration:.51,gain:.112,delay:.072},
      {wave:'sine',from:881,to:875,duration:.64,gain:.096,delay:.119}],
  },
  spiritFade:{
    noise:{frequency:251,duration:.64,gain:.16},
    tones:[{wave:'sine',from:103,to:34,duration:.88,gain:.29},
      {wave:'triangle',from:137,to:63,duration:.62,gain:.085,delay:.065},
      {wave:'sine',from:222,to:220,duration:1.32,gain:.15,delay:.28,ring:true},
      {wave:'sine',from:445,to:442,duration:1.05,gain:.077,delay:.302,ring:true}],
  },
  sealChain:{
    noise:{frequency:870,duration:.17,gain:.19},
    tones:[{wave:'triangle',from:236,to:104,duration:.23,gain:.22},
      {wave:'sine',from:660,to:657,duration:.61,gain:.16,delay:.057},
      {wave:'sine',from:986,to:981,duration:.46,gain:.093,delay:.124}],
  },
  jadeBreak:{
    noise:{frequency:3110,duration:.17,gain:.43},
    tones:[{wave:'sine',from:165,to:42,duration:.51,gain:.48},
      {wave:'triangle',from:610,to:145,duration:.12,gain:.15},
      {wave:'sine',from:1872,to:1810,duration:.4,gain:.13,delay:.016},
      {wave:'sine',from:1210,to:1180,duration:.51,gain:.11,delay:.068},
      {wave:'triangle',from:277,to:89,duration:.21,gain:.15,delay:.092},
      {wave:'sine',from:87,to:44,duration:.39,gain:.24,delay:.104,ring:true}],
  },
  sleeveSweep:{
    noise:{frequency:268,duration:.58,gain:.47,peak:.112},
    tones:[{wave:'sine',from:113,to:35,duration:.49,gain:.34,ring:true},
      {wave:'triangle',from:228,to:64,duration:.39,gain:.18,delay:.11},
      {wave:'sine',from:104,to:47,duration:.25,gain:.17,delay:.39}],
  },
  pearlRelease:{
    noise:{frequency:794,duration:.44,gain:.18,peak:.096},
    tones:[{wave:'sine',from:864,to:269,duration:.24,gain:.129},
      {wave:'triangle',from:147,to:72,duration:.27,gain:.18},
      {wave:'sine',from:108,to:48,duration:.47,gain:.21,delay:.042}],
  },
  stampFall:{
    noise:{frequency:521,duration:.51,gain:.31},
    tones:[{wave:'triangle',from:173,to:47,duration:.35,gain:.28},
      {wave:'sine',from:91,to:32,duration:.96,gain:.52},
      {wave:'triangle',from:129,to:61,duration:.43,gain:.103,delay:.137},
      {wave:'sine',from:63,to:42,duration:.82,gain:.119,delay:.263}],
  },
  stoneBreak:{
    noise:{frequency:1740,duration:.26,gain:.23},
    tones:[{wave:'triangle',from:296,to:114,duration:.17,gain:.16},
      {wave:'sine',from:124,to:45,duration:.41,gain:.31}],
  },
  // Two rising notes confirm a finished ward. A different, lower interval
  // answers only when the reflected wave actually reaches the chest.
  wardSeal:{
    noise:{frequency:1880,duration:.12,gain:.09},
    tones:[{wave:'sine',from:587,to:587,duration:.47,gain:.16},
      {wave:'sine',from:882,to:879,duration:.89,gain:.145,delay:.083},
      {wave:'sine',from:1762,to:1756,duration:.41,gain:.05,delay:.09}],
  },
  tideRush:{
    noise:{frequency:370,duration:.68,gain:.30,peak:.17},
    tones:[{wave:'triangle',from:82,to:42,duration:.72,gain:.24},
      {wave:'sine',from:68,to:39,duration:1.22,gain:.48,delay:.16}],
  },
  tideBreak:{
    noise:{frequency:1080,duration:.32,gain:.25},
    tones:[{wave:'sine',from:169,to:43,duration:.76,gain:.46},
      {wave:'triangle',from:296,to:292,duration:.81,gain:.12,delay:.022},
      {wave:'sine',from:442,to:437,duration:1.2,gain:.13,delay:.079}],
  },
  sparkLift:{
    noise:{frequency:2060,duration:.105,gain:.15},
    tones:[{wave:'sine',from:392,to:782,duration:.23,gain:.17},
      {wave:'sine',from:1172,to:1318,duration:.35,gain:.059,delay:.038}],
  },
  sparkHit:{
    noise:{frequency:792,duration:.13,gain:.18},
    tones:[{wave:'sine',from:164,to:78,duration:.34,gain:.32},
      {wave:'triangle',from:661,to:656,duration:.38,gain:.114,delay:.024}],
  },
  realmShift:{
    noise:{frequency:157,duration:.47,gain:.24},
    tones:[{wave:'sine',from:84,to:60,duration:1.12,gain:.36},
      {wave:'triangle',from:111,to:86,duration:1.02,gain:.165,delay:.15}],
  },
  // Only the parry carries the long bell. Minor hits decay before the next
  // sword beat. A rupture sounds in two stages, then leaves room for pursuit.
  parryCue:{
    noise:{frequency:1890,duration:.055,gain:.08},
    tones:[{wave:'sine',from:1174,to:1318,duration:.148,gain:.11}],
  },
  heartTap:{
    noise:{frequency:1160,duration:.075,gain:.075},
    tones:[{wave:'sine',from:224,to:93,duration:.129,gain:.165}],
  },
  heartBreak:{
    noise:{frequency:860,duration:.24,gain:.28},
    tones:[{wave:'triangle',from:182,to:66,duration:.25,gain:.22},
      {wave:'sine',from:113,to:38,duration:.71,gain:.48},
      {wave:'sine',from:586,to:584,duration:1.26,gain:.17,delay:.089},
      {wave:'sine',from:1179,to:1174,duration:.79,gain:.08,delay:.106}],
  },
  iceBreak:{
    noise:{frequency:3350,duration:.23,gain:.27},
    tones:[{wave:'sine',from:2350,to:2180,duration:.32,gain:.11},
      {wave:'sine',from:1660,to:1530,duration:.42,gain:.09,delay:.041},
      {wave:'triangle',from:211,to:67,duration:.29,gain:.2}],
  },
  steamBreak:{
    noise:{frequency:2190,duration:.55,gain:.35},
    tones:[{wave:'sine',from:166,to:47,duration:.6,gain:.4},
      {wave:'sine',from:398,to:802,duration:.32,gain:.076,delay:.036}],
  },
  riftCut:{
    noise:{frequency:2640,duration:.15,gain:.23},
    tones:[{wave:'triangle',from:1580,to:274,duration:.143,gain:.106},
      {wave:'sine',from:124,to:36,duration:.86,gain:.48,delay:.032},
      {wave:'sine',from:1174,to:1169,duration:.73,gain:.103,delay:.08}],
  },
  returnBell:{
    noise:{frequency:712,duration:.21,gain:.13},
    tones:[{wave:'sine',from:782,to:777,duration:1.48,gain:.135},
      {wave:'sine',from:1582,to:1574,duration:.97,gain:.087},
      {wave:'sine',from:104,to:43,duration:.79,gain:.46}],
  },
  frostCast: {
    noise:{frequency:4100,duration:.34,gain:.17},
    tones:[{wave:'sine',from:1397,to:1174,duration:.23,gain:.11},
      {wave:'sine',from:2349,to:2093,duration:.38,gain:.055}],
  },
  thunderCast:{
    noise:{frequency:572,duration:.71,gain:.45},
    tones:[{wave:'sine',from:151,to:39,duration:.74,gain:.4},
      {wave:'triangle',from:81,to:34,duration:1.27,gain:.25}],
  },
  blade: {
    noise: {frequency: 2850, duration: .062, gain: .19},
    tones: [{wave: 'triangle', from: 780, to: 270, duration: .052, gain: .10}],
  },
  blunt: {
    noise: {frequency: 820, duration: .055, gain: .19},
    tones: [{wave: 'sine', from: 174, to: 63, duration: .115, gain: .41}],
  },
  armor: {
    noise: {frequency: 3400, duration: .035, gain: .14},
    tones: [{wave: 'triangle', from: 1230, to: 940, duration: .091, gain: .12},
      {wave: 'sine', from: 1860, to: 1780, duration: .117, gain: .07}],
  },
  magic: {
    noise: {frequency: 1560, duration: .083, gain: .12},
    tones: [{wave: 'sine', from: 510, to: 790, duration: .081, gain: .21},
      {wave: 'sine', from: 1060, to: 880, duration: .135, gain: .095}],
  },
  hurt: {
    noise: {frequency: 700, duration: .086, gain: .25},
    tones: [{wave: 'triangle', from: 205, to: 59, duration: .146, gain: .29}],
  },
};
const finishTone = {wave: 'sine', from: 118, to: 45, duration: .17, gain: .30};
const pitchSteps = [.97, 1.03, 1, .985];
// Three edited cuts in a mono PCM atlas. The shorter return cut is brighter,
// while the finisher keeps the lower band and a longer rush of displaced air.
const cut={offset:0,duration:.177,peak:.031,frequency:1950,gain:.92,rate:1};
const cross={offset:.24,duration:.152,peak:.031,frequency:2480,gain:.92,rate:1};
const finish={offset:.47,duration:.238,peak:.050,frequency:1320,gain:.92,rate:1};
const thrust={...cross,rate:1.62,gain:.49};
const flick={...cut,rate:1.58,gain:.52};
const airCuts = {
  'slash-1':[cut], 'slash-2':[cross], 'slash-3':[finish],
  'rapier-skill-1':[cut,cross,finish],
  'rapier-skill-2':[cross,cut,cross,finish],
  'rapier-skill-3':[thrust,flick,thrust,flick,thrust,finish],
};
export const getSwordAirCut=(role,index=0)=>airCuts[role]?.[index];

export function createImpactAudio({
  createContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)({latencyHint: 'interactive'}),
  loadAirCuts = async () => {
    return loadNativeAudio('./ue-rapier/effects/rapier-swings.wav');
  },
} = {}) {
  let context, output, compressor, noiseBuffer, airBuffer, pendingResume;
  let muted = false, disposed = false, serial = 0;
  const voices = new Set(), recent = new Map();

  // Call directly from a pointer or keyboard gesture. A rejected resume can
  // be retried on the next gesture; paused-tab hits are never queued.
  async function unlock() {
    if (disposed || muted) return false;
    try {
      if (!context) {
        context = createContext();
        output = context.createGain();
        output.gain.value = .57;
        compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -15;
        compressor.knee.value = 9;
        compressor.ratio.value = 6;
        compressor.attack.value = .002;
        compressor.release.value = .12;
        output.connect(compressor);
        compressor.connect(context.destination);
        noiseBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * .82), context.sampleRate);
        const samples = noiseBuffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        if(context.decodeAudioData) {
          void Promise.resolve().then(loadAirCuts).then(bytes=>context.decodeAudioData(bytes))
            .then(buffer=>{if(!disposed)airBuffer=buffer;}).catch(()=>{});
        }
      }
      if (context.state !== 'running') {
        pendingResume ??= context.resume().finally(() => { pendingResume = null; });
        await pendingResume;
      }
      return !disposed && !muted && context.state === 'running';
    } catch {
      return false;
    }
  }

  function stopVoice(voice) {
    voice.bus.disconnect();
    for (const source of voice.sources) {
      source.onended = null;
      source.stop();
    }
    for (const node of voice.nodes) node.disconnect();
    voices.delete(voice);
  }

  function newVoice(gain) {
    if (voices.size >= 4) stopVoice(voices.values().next().value);
    const bus=context.createGain();
    bus.gain.value=gain;bus.connect(output);
    const voice={bus,sources:new Set(),nodes:[]};
    voices.add(voice);
    return voice;
  }

  function swing(role,index=0) {
    const sound=getSwordAirCut(role,index);
    if (!sound || disposed || muted || context?.state!=='running') return false;
    const now=context.currentTime,voice=newVoice(sound.gain),source=context.createBufferSource();
    voice.sources.add(source);voice.nodes.push(source);
    source.onended=()=>{voice.sources.delete(source);stopVoice(voice);};
    if(airBuffer) {
      source.buffer=airBuffer;source.playbackRate.value=sound.rate;source.connect(voice.bus);
      source.start(now,sound.offset,sound.duration);
    } else {
      // The first gesture can release the blade before the recording decodes.
      // Play the air accent on this frame; never replay a late sample.
      const filter=context.createBiquadFilter(),gain=context.createGain();
      const peak=now+sound.peak/sound.rate,duration=sound.duration/sound.rate;
      filter.type='bandpass';filter.Q.value=.74;
      filter.frequency.setValueAtTime(sound.frequency*.5,now);
      filter.frequency.exponentialRampToValueAtTime(sound.frequency*1.55,peak);
      filter.frequency.exponentialRampToValueAtTime(sound.frequency*.42,now+duration);
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.exponentialRampToValueAtTime(.70,peak);
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      source.buffer=noiseBuffer;source.connect(filter);filter.connect(gain);gain.connect(voice.bus);
      voice.nodes.push(filter,gain);source.start(now,0,duration);
    }
    return true;
  }

  function play({kind, strength = .55, armored = false, killed = false} = {}) {
    if (disposed || muted || context?.state !== 'running' || !noiseBuffer) return false;
    const incoming = kind === 'hurt';
    const timbre = armored && !incoming ? timbres.armor : timbres[kind];
    if (!timbre) return false;
    const reacts = ['heartBreak','iceBreak','steamBreak','riftCut','jadeBreak','tideBreak','emberBreak','spiritFade'].includes(kind);
    const lane = incoming ? 'incoming' : kind==='surgeJump'?'jump':kind==='parryCue'?'parry':kind==='sealChain'?'wrist':
      ['sealDepth','chainRasp','chainCatch','sealAwake','sealDraft'].includes(kind)?'arrival':
      kind==='realmShift'?'realm':kind==='wardSeal'||kind==='sparkLift'?'rite':
      ['pearlRelease','stampFall','stoneBreak','sleeveSweep','tideRush'].includes(kind)?'spirit-cast':
      reacts||kind==='returnBell'||kind==='heartTap'||kind==='sparkHit'?'spirit':
      kind==='frostCast'||kind==='thunderCast' ? 'cast' : 'outgoing';
    const priority = kind==='spiritFade'?4:reacts ? 3 : killed ? 2 : armored||kind==='returnBell' ? 1 : 0;
    const now = context.currentTime, previous = recent.get(lane);
    // A sweep into a crowd gets one contact sound. A simultaneous lethal hit
    // may replace that sound without swallowing a blow received by the player.
    if (previous && now - previous.time < .052) {
      if (previous.priority >= priority) return false;
      if (voices.has(previous.voice)) stopVoice(previous.voice);
    }
    const intensity = Number.isFinite(strength) ? Math.max(0, Math.min(1, strength)) : .55;
    const voice=newVoice(.48+.50*intensity),bus=voice.bus;
    recent.set(lane, {time: now, priority, voice});
    const pitch = kind==='surgeJump'||kind==='spiritFade'?1:pitchSteps[serial++ % pitchSteps.length];

    function envelope(source, tail, duration, gain, start=now, ring=false,peak=.003) {
      const level = context.createGain();
      level.gain.setValueAtTime(peak>.003?gain*.12:.0001, start);
      level.gain.exponentialRampToValueAtTime(gain, start + peak);
      if(ring)level.gain.exponentialRampToValueAtTime(gain*.13,start+duration*.68);
      level.gain.exponentialRampToValueAtTime(.0001, start + duration);
      tail.connect(level);
      level.connect(bus);
      voice.nodes.push(source, level);
      voice.sources.add(source);
      source.onended = () => {
        voice.sources.delete(source);
        if (!voice.sources.size) stopVoice(voice);
      };
    }
    function tone({wave, from, to, duration, gain, delay=0, ring=false}) {
      const osc = context.createOscillator(), start=now+delay;
      osc.type = wave;
      osc.frequency.setValueAtTime(from * pitch, start);
      osc.frequency.exponentialRampToValueAtTime(to * pitch, start + duration);
      envelope(osc, osc, duration, gain, start, ring);
      osc.start(start);
      osc.stop(start + duration);
    }
    const noise = context.createBufferSource(), filter = context.createBiquadFilter();
    noise.buffer = noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = timbre.noise.frequency * pitch;
    if(kind==='tideRush'){
      filter.frequency.setValueAtTime(172*pitch,now);
      filter.frequency.exponentialRampToValueAtTime(924*pitch,now+.21);
      filter.frequency.exponentialRampToValueAtTime(106*pitch,now+.66);
    }else if(kind==='sleeveSweep'){
      filter.frequency.setValueAtTime(265*pitch,now);
      filter.frequency.exponentialRampToValueAtTime(1250*pitch,now+.11);
      filter.frequency.exponentialRampToValueAtTime(130*pitch,now+.56);
    }
    filter.Q.value = .8;
    noise.connect(filter);
    voice.nodes.push(filter);
    envelope(noise, filter, timbre.noise.duration, timbre.noise.gain,now,false,timbre.noise.peak);
    noise.start(now, (serial % 5) * .021);
    noise.stop(now + timbre.noise.duration);
    timbre.tones.forEach(tone);
    if (killed) tone(finishTone);
    return true;
  }

  function reset() {
    for (const voice of voices) stopVoice(voice);
    recent.clear();
  }
  function setMuted(value) {
    muted = Boolean(value);
    if (muted) reset();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    reset();
    output?.disconnect();
    compressor?.disconnect();
    airBuffer=null;
    context?.close().catch(() => {});
  }
  return {unlock, play, swing, setMuted, reset, dispose, get muted() { return muted; }};
}
