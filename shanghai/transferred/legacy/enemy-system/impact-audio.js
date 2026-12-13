import {loadNativeAudio} from '../native-assets.js';

// Frequencies are in Hz and envelope lengths in seconds. Each contact has a
// short band of noise for the transient and one or two pitched resonances.
const timbres = {
  returnBell:{
    noise:{frequency:712,duration:.21,gain:.13},
    tones:[{wave:'sine',from:782,to:777,duration:.72,gain:.14},
      {wave:'sine',from:1568,to:1560,duration:.52,gain:.084},
      {wave:'sine',from:104,to:43,duration:.53,gain:.46}],
  },
  frostCast: {
    noise:{frequency:4100,duration:.34,gain:.17},
    tones:[{wave:'sine',from:1397,to:1174,duration:.23,gain:.11},
      {wave:'sine',from:2349,to:2093,duration:.38,gain:.055}],
  },
  thunderCast:{
    noise:{frequency:440,duration:.42,gain:.35},
    tones:[{wave:'sine',from:151,to:39,duration:.48,gain:.39}],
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
        noiseBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * .24), context.sampleRate);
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
    const lane = incoming ? 'incoming' : kind==='returnBell'?'spirit':kind==='frostCast'||kind==='thunderCast' ? 'cast' : 'outgoing';
    const priority = killed ? 2 : armored ? 1 : 0;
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
    const pitch = pitchSteps[serial++ % pitchSteps.length];

    function envelope(source, tail, duration, gain) {
      const level = context.createGain();
      level.gain.setValueAtTime(.0001, now);
      level.gain.exponentialRampToValueAtTime(gain, now + .003);
      level.gain.exponentialRampToValueAtTime(.0001, now + duration);
      tail.connect(level);
      level.connect(bus);
      voice.nodes.push(source, level);
      voice.sources.add(source);
      source.onended = () => {
        voice.sources.delete(source);
        if (!voice.sources.size) stopVoice(voice);
      };
    }
    function tone({wave, from, to, duration, gain}) {
      const osc = context.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(from * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(to * pitch, now + duration);
      envelope(osc, osc, duration, gain);
      osc.start(now);
      osc.stop(now + duration);
    }
    const noise = context.createBufferSource(), filter = context.createBiquadFilter();
    noise.buffer = noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = timbre.noise.frequency * pitch;
    filter.Q.value = .8;
    noise.connect(filter);
    voice.nodes.push(filter);
    envelope(noise, filter, timbre.noise.duration, timbre.noise.gain);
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
