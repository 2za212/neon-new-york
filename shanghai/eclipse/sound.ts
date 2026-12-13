import type {Pulse} from './duel.ts';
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
  function play(e:Pulse){
    switch(e.kind){
      case 'cut':sound(480+e.power*370,190,.31,.62,true);sound(260+e.power*42,68,.21,.28);break;
      case 'dash':sound(1750,143,.43,.68,true);sound(415,69,.32,.21);break;
      case 'impact':case 'hurt':sound(138,22,.83,.91);sound(1354,94,.82,.91,true);sound(55,31,.68,.52,false,.051);break;
      case 'hit':sound(196,42,.31,.72);sound(3480,468,.156,.66,true);sound(830+e.side*146,689,.33,.18);break;
      case 'warn':sound(89,135,.88,.48);sound(198,970,1.14,.59,true);break;
      case 'burst':case 'perfect':case 'break':
        sound(244,38,.6,.67);sound(4300,761,.47,.7,true);
        [880,1320,1760,2349].forEach((f,i)=>sound(f,f*.997,.93,.19/(1+i*.45),false,i*.039));break;
      case 'phase':case 'lost':sound(166,26,1.82,.82);sound(760,50,1.63,.82,true);break;
      case 'won': [220,330,440,554,660,880].forEach((f,i)=>sound(f,f,1.81,.27,false,i*.126));break;
    }
  }
  return {wake,play,toggle(){muted=!muted;wake();if(ctx)master.gain.setTargetAtTime(muted?0:.42,ctx.currentTime,.025);return muted;},
    dispose(){if(ctx)void ctx.close();}};
}
