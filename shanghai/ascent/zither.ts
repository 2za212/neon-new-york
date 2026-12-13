import type {Effect} from './trial.ts';
export function soundscape(){
  let ctx:AudioContext|undefined,master:GainNode,noise:AudioBuffer,muted=false;
  function wake(){
    if(!window.AudioContext)return;
    if(!ctx){
      ctx=new AudioContext();master=ctx.createGain();master.gain.value=muted?0:.42;
      const limit=ctx.createDynamicsCompressor();master.connect(limit);limit.connect(ctx.destination);
      noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    }
    if(ctx.state==='suspended')void ctx.resume();
  }
  function sound(start:number,end:number,duration:number,level:number,air=false,delay=0){
    if(!ctx||muted)return;
    const now=ctx.currentTime+delay,env=ctx.createGain();
    env.gain.setValueAtTime(.0001,now);env.gain.exponentialRampToValueAtTime(level,now+.009);
    env.gain.exponentialRampToValueAtTime(.0001,now+duration);
    env.connect(master);
    const node=air?ctx.createBufferSource():ctx.createOscillator();
    let frequency:AudioParam;
    if(node instanceof OscillatorNode){node.connect(env);frequency=node.frequency;}
    else{
      node.buffer=noise;
      const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.Q.value=.88;
      node.connect(filter);filter.connect(env);frequency=filter.frequency;
    }
    frequency.setValueAtTime(start,now);frequency.exponentialRampToValueAtTime(end,now+duration*.87);
    node.start(now);node.stop(now+duration);
  }
  const notes=[220,247,294,330,370,440,494,587];
  function pluck(hz:number,vol=.21,delay=0){
    sound(hz*1.008,hz,1.84,vol,false,delay);
    sound(hz*2.003,hz*1.998,.84,.42*vol,false,delay);
    sound(hz*3.01,hz*3,.47,.23*vol,false,delay);
    sound(2800,660,.092,.36*vol,true,delay);
  }
  let beat=0,next=0;
  function wind(t:number,phase:number){
    if(!ctx||t<next&&t>next-4)return;
    const i=[0,2,4,5,3,1,2,4,3,5,7,6,3,2,1,2][beat++%16];
    pluck(notes[i]/2,.117);if(beat%4===0)pluck(110,.16,.035);
    if(beat%2===1)sound(155,91,1.92,.12,true);
    if(beat%2===0){sound(137,44,.2,.29);sound(690,180,.18,.23,true);}
    next=t+(phase===3?.275:phase===2?.345:.44);
  }
  function play(e:Effect){
    switch(e.kind){
      case 'start':beat=0;next=0;pluck(146.83,.3);break;
      case 'gather':sound(460,1680,.49,.144,true);pluck(440,.064);break;
      case 'ready':pluck(880,.092);pluck(1320,.048,.062);break;
      case 'rise':sound(360,1500,.87,.36,true);pluck(e.strength>0?587:294);break;
      case 'step':sound(1640,132,.51,.68,true);break;
      case 'throw':
        if(e.strength===1)sound(2950,640,.16,.36,true);
        else {sound(1700,305,.27,.63,true);pluck(740,.11);}
        break;
      case 'warn':sound(97,53,1.28,.56);sound(158,913,.98,.36,true);break;
      case 'cut':if(e.strength<32){sound(2740,1450,.133,.16,true);break;}sound(148,45,.26,.44);sound(3437,460,.24,.6,true);pluck(587,.12);break;
      case 'impact':case 'wound':sound(163,27,.92,.8);sound(1370,79,1.18,.86,true);sound(56,27,.84,.44,false,.1);break;
      case 'reflect':case 'break':case 'surge':case 'array':case 'dodge':
        sound(265,30,1,.65);sound(2400,133,1.07,.61,true);
        [294,440,587,880,1175].forEach((f,i)=>pluck(f,.22-i*.03,i*.058));break;
      case 'lost':sound(164,28,1.82,.74);break;
      case 'won':[147,220,294,440,494,587].forEach((f,i)=>pluck(f,.23,i*.18));break;
    }
  }
  return {wake,play,wind,toggle(){muted=!muted;wake();if(ctx)master.gain.setTargetAtTime(muted?0:.42,ctx.currentTime,.025);return muted;},
    dispose(){if(ctx)void ctx.close();}};
}
