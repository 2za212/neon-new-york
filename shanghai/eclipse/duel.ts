// All combat clocks are in seconds. A hit tests the same ground footprint that the renderer draws.
export type Move='palm'|'wave'|'spears'|'twins';
export type State='ready'|'fight'|'won'|'lost';
export type Command='cut'|'dash'|'burst';
export type EventKind='cut'|'dash'|'perfect'|'hit'|'hurt'|'warn'|'impact'|'break'|'phase'|'burst'|'won'|'lost';
export type Pos={x:number,z:number};
export type Pulse=Pos & {kind:EventKind,t:number,power:number,side:number};
export type Mark=Pos & {move:Move,age:number,delay:number,side:number,r:number,fired:boolean,spent:boolean};
export type Blade=Pos & {stage:number,age:number,flight:number,boost:boolean,damage:number};
export type Action={age:number,stage:number,duration:number,boost:boolean,fired:boolean};
export type Controls=Pos & {held:boolean};
export const total=2850;
export const clamp=(n:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export const moves={palm:'坠天掌',wave:'断潮',spears:'落星阵',twins:'双劫'};
export function waveZ(m:Mark){return -7+16*(m.age-m.delay);}
const patterns:Move[][]=[['palm','wave','spears','twins'],['twins','spears','wave','palm','spears']];
export class Duel {
  state:State='ready';
  time=0; life=100; hp=total; guard=100; charge=0;
  x=-1.7;z=4;vx=0;vz=0; stride=0;
  stage=0; chain=0; streak=0; best=0; hits=0; perfects=0; phase=1;
  cooldown=0; dash=0; dx=1; dz=0; grace=0; counter=0; stagger=0;
  invincible=0; stunned=0; freeze=0; slow=0; shield=0;
  sequence=0; next=.85; active:Move|null=null;
  action:Action|null=null; marks:Mark[]=[]; blades:Blade[]=[]; pulses:Pulse[]=[];
  private buffer={dash:0,cut:0,burst:0};
  private dodged=false;
  private dashFrom={x:0,z:0};
  private notify:(event:Pulse)=>void;
  constructor(notify:(e:Pulse)=>void=()=>{}){this.notify=notify;}
  start(){if(this.state==='ready')this.state='fight';}
  press(key:Command){
    this.start();
    if(this.state==='fight')this.buffer[key]=key==='cut'?.21:.16;
  }
  clear(){this.buffer={dash:0,cut:0,burst:0};}
  private emit(kind:EventKind,power=1,x=this.x,z=this.z,side=1){
    const e={kind,power,x,z,t:0,side};
    this.pulses.push(e);this.notify(e);
  }
  private end(state:'won'|'lost'){
    this.dash=0;this.counter=0;this.shield=0;this.stagger=0;this.vx=0;this.vz=0;
    this.state=state;this.marks=[];this.blades=[];this.active=null;this.action=null;
    this.freeze=.11;this.slow=.45;this.emit(state);
  }
  private land(blade:Blade){
    const damage=Math.round(blade.damage*(this.stagger>0?1.65:1));
    this.hp=Math.max(0,this.hp-damage);this.hits++;
    this.streak++;this.chain=1.24;this.best=Math.max(this.best,this.streak);
    if(blade.stage!==4)this.charge=clamp(this.charge+[0,5,6,10][blade.stage]+(blade.boost?9:0),0,100);
    if(this.stagger<=0)this.guard=Math.max(0,this.guard-(blade.boost?35:blade.stage===4?35:blade.stage===3?11:4));
    this.freeze=blade.stage===4?.095:blade.boost||blade.stage===3?.056:.023;
    this.emit('hit',damage,0,-19,blade.stage);
    if(!this.hp){this.end('won');return;}
    if(this.hp<=total*.5&&this.phase===1){
      this.phase=2;this.sequence=0;this.emit('phase');this.slow=.4;
      this.marks=[];this.next=1.25;this.active=null;
    }
    if(this.guard===0&&this.stagger===0){
      this.stagger=3;this.next=3.23;this.marks=[];this.active=null;
      this.emit('break');this.freeze=.1;this.slow=.24;
    }
  }
  private incoming(m:Mark){
    if(m.spent)return;
    const wave=m.move==='wave';
    const distance=wave?Math.abs(waveZ(m)-this.z):Math.hypot(m.x-this.x,m.z-this.z);
    const reach=wave?.58:m.r;
    // Credit a timed exit even if the dash already carried the player beyond the circle.
    const entered=wave?distance<=reach+.95:Math.hypot(m.x-this.dashFrom.x,m.z-this.dashFrom.z)<=reach;
    if(this.grace>0&&!this.dodged&&(entered||distance<reach+.58)){
      this.dodged=true;m.spent=true;this.counter=1.65;this.perfects++;
      this.cooldown=.09;this.charge=Math.min(100,this.charge+26);
      this.freeze=.047;this.slow=.38;this.emit('perfect');
      return;
    }
    if(distance>reach)return;
    m.spent=true;
    if(this.invincible>0||this.shield>0)return;
    const damage=(wave?18:m.move==='spears'?13:22)+(this.phase===2?4:0);
    if(this.stagger<=0)this.guard=Math.min(100,this.guard+34);
    this.life=Math.max(0,this.life-damage);this.invincible=.67;this.stunned=.15;
    this.freeze=.061;this.action=null;this.streak=0;this.chain=0;this.stage=0;
    this.vz=5;this.vx=Math.sign(this.x-m.x)*3;
    this.emit('hurt',damage);
    if(!this.life)this.end('lost');
  }
  private cast(){
    const pattern=patterns[this.phase-1],move=pattern[this.sequence%pattern.length];
    const side=this.sequence%2===0?-1:1;
    this.sequence++;this.active=move;
    const delay=this.phase===1?1.29:1.04;
    const mark=(x:number,z:number,r:number,d:number,s=side)=>{
      this.marks.push({move,x,z,r,delay:d,age:0,side:s,fired:false,spent:false});
    };
    if(move==='palm')mark(this.x,this.z,3.05,delay);
    if(move==='twins'){
      mark(this.x,this.z,2.8,delay,-1);
      mark(clamp(this.x+(this.x>0?-4.7:4.7),-9,9),this.z,2.8,delay+.53,1);
    }
    if(move==='spears'){
      mark(this.x,this.z,2.26,delay);
      for(const s of [-1,1]){
        mark(clamp(this.x+s*4.8,-10,10),clamp(this.z-1.1,-4,8),2.06,delay+.23,s);
        mark(clamp(this.x+s*2.5,-10,10),clamp(this.z+3.8,-4,8),1.96,delay+.44,s);
      }
    }
    if(move==='wave')mark(0,-7,1,delay-.45);
    this.next=delay+(move==='wave'?1.68:move==='palm'?1.29:1.73)-(this.phase-1)*.25;
    this.emit('warn');
  }
  private act(input:Controls,dt:number){
    const length=Math.hypot(input.x,input.z)||1;
    const ix=input.x/length,iz=input.z/length;
    if(this.stunned<=0&&this.dash<=0&&this.action?.stage!==4){
      if(this.buffer.dash>0&&this.cooldown<=0){
        this.dashFrom={x:this.x,z:this.z};
        this.dx=ix||iz?ix:this.x>=0?-1:1;this.dz=iz;
        this.dash=.234;this.cooldown=.72;this.grace=.22;this.invincible=.278;
        this.action=null;this.dodged=false;this.buffer.dash=0;
        this.emit('dash',1,this.x,this.z,this.dx);
      }else if(this.buffer.burst>0&&this.charge>=100){
        this.buffer.burst=0;this.charge=0;this.shield=.96;this.stage=0;
        this.action={age:0,duration:.84,stage:4,boost:true,fired:false};
        this.slow=.16;this.emit('burst');
      }else if(!this.action&&(input.held||this.buffer.cut>0)){
        this.buffer.cut=0;
        const boost=this.counter>0;
        this.stage=boost?3:this.stage%3+1;this.counter=0;this.chain=1.24;
        this.action={age:0,duration:boost?.4:[0,.33,.36,.51][this.stage],stage:this.stage,boost,fired:false};
        this.emit('cut',this.stage,this.x,this.z,boost?2:1);
      }
    }
    const a=this.action;
    if(a){
      a.age+=dt;
      if(!a.fired&&a.age>=a.duration*(a.stage===4?.42:.24)){
        a.fired=true;
        this.blades.push({stage:a.stage,x:this.x,z:this.z,age:0,flight:a.stage===4?.28:.19,
          boost:a.boost,damage:a.stage===4?280:a.boost?149:[0,23,31,54][a.stage]});
      }
      if(a.age>=a.duration)this.action=null;
    }
    const speed=this.stunned>0?0:!a?7.9:a.stage===4?1:5.5;
    const k=1-Math.exp(-dt*(this.stunned>0?8:24));
    this.vx=mix(this.vx,ix*speed,k);this.vz=mix(this.vz,iz*speed,k);
    const dashSpeed=8+33*this.dash/.234;
    this.x+=dt*(this.dash>0?this.dx*dashSpeed:this.vx);
    this.z+=dt*(this.dash>0?this.dz*dashSpeed:this.vz);
    this.z=clamp(this.z,-4.6,8.1);
    const width=10.4-Math.max(0,Math.abs(this.z-1.8)-3.6)*.8;
    this.x=clamp(this.x,-width,width);this.stride+=dt*Math.hypot(this.vx,this.vz)*1.85;
  }
  private step(dt:number,input:Controls){
    for(const key of ['dash','cut','burst'] as const)this.buffer[key]=Math.max(0,this.buffer[key]-dt);
    for(const k of ['cooldown','dash','invincible','counter','grace','shield','stunned','chain','stagger','next'] as const)
      this[k]=Math.max(0,this[k]-dt);
    if(!this.chain){this.stage=0;this.streak=0;}
    if(!this.stagger&&!this.guard)this.guard=100;
    this.time+=dt;
    this.act(input,dt);
    for(const b of this.blades){
      b.age+=dt;
      if(b.age>=b.flight)this.land(b);
      if(this.state!=='fight')return;
    }
    this.blades=this.blades.filter(b=>b.age<b.flight);
    if(!this.next)this.cast();
    for(const m of this.marks){
      m.age+=dt;
      if(!m.fired&&m.age>=m.delay){
        m.fired=true;this.emit('impact',m.r,m.x,m.z,m.side);
        if(m.move!=='wave')this.incoming(m);
      }
      if(m.fired&&m.move==='wave')this.incoming(m);
      if(this.state!=='fight')return;
    }
    this.marks=this.marks.filter(m=>m.age<m.delay+(m.move==='wave'?1.2:.71));
    if(!this.marks.length)this.active=null;
  }
  update(seconds:number,input:Controls){
    if(this.state==='ready'&&(input.held||input.x||input.z))this.start();
    for(let left=seconds;left>1e-7;){
      const part=Math.min(1/120,left);left-=part;
      if(this.freeze>0){this.freeze=Math.max(0,this.freeze-part);continue;}
      const dt=this.slow>0?part*.38:part;
      this.slow=Math.max(0,this.slow-part);
      for(const p of this.pulses)p.t+=dt;
      if(this.pulses[0]?.t>1.6)this.pulses=this.pulses.filter(e=>e.t<1.6);
      if(this.state==='fight')this.step(dt,input);
    }
  }
  inspect(){
    const {state,time,x,z,hp,life,guard,charge,stagger,streak,hits,perfects,phase,active,dash,counter,marks,action}=this;
    return {state,time,x,z,hp,life,guard,charge,stagger,streak,hits,perfects,phase,active,dash,counter,marks,action};
  }
}
