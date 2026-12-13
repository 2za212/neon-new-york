import test from 'node:test';
import assert from 'node:assert/strict';
import {createImpactAudio} from './impact-audio.js';

function fakeContext(){
  const sources=[], disconnected=[];
  const param=()=>({value:0,setValueAtTime(value){this.value=value;},exponentialRampToValueAtTime(value){this.value=value;}});
  const node=()=>({connect(){},disconnect(){disconnected.push(this);}});
  function source(){
    const object={...node(),playbackRate:param(),start(...args){this.started=true;this.startArgs=args;},stop(at){this.stops.push(at);},stops:[]};
    sources.push(object);return object;
  }
  return {state:'suspended',currentTime:2,sampleRate:48000,sources,disconnected,destination:node(),
    createGain:()=>({...node(),gain:param()}),
    createDynamicsCompressor:()=>({...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()}),
    createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)}),
    createBiquadFilter:()=>({...node(),frequency:param(),Q:param()}),
    createBufferSource:source,createOscillator:()=>Object.assign(source(),{frequency:param()}),
    async resume(){this.state='running';},async close(){this.state='closed';}};
}

test('the wave cue is distinct from the cast and the last bell replaces the contact through 1.6s',async()=>{
  const ctx=fakeContext(),audio=createImpactAudio({createContext:()=>ctx});
  await audio.unlock();
  assert.equal(audio.play({kind:'stoneBreak'}),true);
  assert.equal(audio.play({kind:'surgeJump'}),true);
  assert.equal(audio.play({kind:'surgeJump'}),false);
  ctx.currentTime+=.67;
  assert.equal(audio.play({kind:'heartTap'}),true);
  const begin=ctx.sources.length;
  assert.equal(audio.play({kind:'emberBreak'}),true);
  assert.equal(audio.play({kind:'heartTap'}),false);
  const rupture=ctx.sources.slice(begin);
  const start=ctx.sources.length;
  assert.equal(audio.play({kind:'spiritFade'}),true);
  assert.ok(rupture.every(s=>s.stops.at(-1)===undefined));
  assert.equal(audio.play({kind:'spiritFade'}),false);
  const ending=ctx.sources.slice(start);
  const final=Math.max(...ending.map(s=>s.stops.at(-1)))-ctx.currentTime;
  assert.ok(Math.abs(final-1.6)<.0001);
  audio.setMuted(true);
  assert.ok(ending.every(s=>s.stops.at(-1)===undefined));
  assert.equal(audio.play({kind:'spiritFade'}),false);
  audio.dispose();
});

test('a grounded seal keeps the chain distinct from the low impact and fracture',async()=>{
  const ctx=fakeContext(),audio=createImpactAudio({createContext:()=>ctx});
  await audio.unlock();
  assert.equal(audio.play({kind:'stampFall'}),true);
  assert.equal(audio.play({kind:'sealChain'}),true);
  assert.equal(audio.play({kind:'sealChain'}),false);
  ctx.currentTime+=1.5;
  assert.equal(audio.play({kind:'heartTap'}),true);
  assert.equal(audio.play({kind:'jadeBreak'}),true);
  assert.equal(audio.play({kind:'heartTap'}),false);
  ctx.currentTime+=.95;
  assert.equal(audio.play({kind:'sleeveSweep'}),true);
  audio.dispose();
});

test('ritual cues survive a simultaneous cast, return and phase change without echoing',async()=>{
  const ctx=fakeContext(),audio=createImpactAudio({createContext:()=>ctx});
  await audio.unlock();
  for(const kind of ['wardSeal','tideRush','tideBreak','realmShift']){
    assert.equal(audio.play({kind}),true);
    assert.equal(audio.play({kind}),false);
  }
  ctx.currentTime+=1;
  assert.equal(audio.play({kind:'sparkLift'}),true);
  assert.equal(audio.play({kind:'sparkHit'}),true);
  assert.equal(audio.play({kind:'heartBreak'}),true);
  assert.equal(audio.play({kind:'sparkHit'}),false);
  audio.dispose();
});

test('contacts stay silent until a successful gesture; blocked audio is optional and can recover',async()=>{
  let attempts=0;
  const context=fakeContext(), audio=createImpactAudio({createContext(){
    if(++attempts===1)throw new Error('Audio unavailable');
    return context;
  }});
  assert.equal(audio.play({kind:'blade'}),false);assert.equal(attempts,0);
  assert.equal(await audio.unlock(),false);
  context.resume=async()=>{throw new Error('Not allowed');};
  assert.equal(await audio.unlock(),false);
  assert.equal(audio.play({kind:'magic'}),false);
  context.resume=async()=>{context.state='running';};
  assert.equal(await audio.unlock(),true);
  assert.equal(context.sources.length,0); // Previously muted hits never play late.
  assert.equal(audio.play({kind:'magic'}),true);
  audio.dispose();
});

test('a crowd produces one voiced contact; armor, kills and incoming damage retain distinct cues',async()=>{
  const ctx=fakeContext(),audio=createImpactAudio({createContext:()=>ctx});await audio.unlock();
  assert.equal(audio.play({kind:'blade'}),true);
  const blade=[...ctx.sources];assert.equal(blade.length,2);
  for(let i=0;i<10;i++)assert.equal(audio.play({kind:'blade'}),false);
  assert.equal(audio.play({kind:'blade',armored:true}),true);
  assert.ok(blade.every(node=>node.stops.at(-1)===undefined));
  const armor=ctx.sources.slice(blade.length);
  assert.equal(armor.length,3);
  assert.equal(audio.play({kind:'blade',armored:true,killed:true}),true);
  assert.ok(armor.every(node=>node.stops.at(-1)===undefined));
  assert.equal(ctx.sources.slice(blade.length+armor.length).length,4);
  assert.equal(audio.play({kind:'hurt'}),true);
  assert.equal(audio.play({kind:'hurt'}),false);
  ctx.currentTime+=.08;assert.equal(audio.play({kind:'blunt'}),true);
  audio.dispose();
});

test('each air cut has a distinct recording; a cold cache plays immediately, while mute and contact stay independent',async()=>{
  const ctx=fakeContext(), recording={}, select=[];
  let decode;
  ctx.decodeAudioData=()=>new Promise(done=>{decode=done;});
  const audio=createImpactAudio({createContext:()=>ctx,loadAirCuts:async()=>new ArrayBuffer(8)});
  assert.equal(audio.swing('slash-1'),false);
  await audio.unlock();
  assert.equal(audio.swing('slash-1'),true);
  const cold=ctx.sources[0];
  await new Promise(setImmediate);decode(recording);await new Promise(setImmediate);
  assert.equal(ctx.sources.length,1);
  assert.notEqual(cold.buffer,recording);
  for(const role of ['slash-1','slash-2','slash-3']){
    assert.equal(audio.swing(role),true);const sound=ctx.sources.at(-1);
    assert.equal(sound.buffer,recording);select.push(sound.startArgs[1]);
  }
  assert.deepEqual(select,[0,.24,.47]);
  assert.equal(audio.swing('rapier-skill-3',2),true);
  assert.ok(ctx.sources.at(-1).playbackRate.value>1.5);
  assert.equal(audio.swing('rapier-skill-3',5),true);
  assert.equal(ctx.sources.at(-1).startArgs[1],.47);
  assert.equal(audio.swing('rapier-skill-3',6),false);
  assert.equal(audio.play({kind:'blade'}),true);
  assert.equal(audio.play({kind:'blade'}),false);
  assert.equal(audio.swing('punch'),false);
  audio.setMuted(true);assert.equal(audio.swing('slash-3'),false);
  assert.ok(ctx.sources.every(s=>s.stops.at(-1)===undefined));
  audio.dispose();
});

test('muting and resetting stop every tail; fresh encounters and a resumed tab start cleanly',async()=>{
  const ctx=fakeContext(),audio=createImpactAudio({createContext:()=>ctx});await audio.unlock();
  audio.play({kind:'blade',killed:true});
  audio.setMuted(true);
  assert.equal(audio.muted,true);assert.ok(ctx.sources.every(s=>s.stops.at(-1)===undefined));
  assert.equal(audio.play({kind:'hurt'}),false);
  audio.setMuted(false);assert.equal(audio.play({kind:'blade'}),true);
  audio.reset();assert.equal(audio.play({kind:'blade'}),true);
  ctx.state='suspended';assert.equal(audio.play({kind:'hurt'}),false);
  await audio.unlock();assert.equal(audio.play({kind:'hurt'}),true);
  for(const source of ctx.sources)source.onended?.(); // Natural completion disconnects the voice.
  assert.ok(ctx.sources.every(source=>ctx.disconnected.includes(source)));
  audio.dispose();audio.dispose();
  assert.equal(ctx.state,'closed');assert.equal(await audio.unlock(),false);
  assert.equal(audio.play({kind:'blunt'}),false);
});
