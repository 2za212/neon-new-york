export const lifeMax=4650;
export const sealMax=570;
export const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n));
export const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
export const smooth=(n:number)=>clamp(n)**2*(3-2*clamp(n));
export const swordCount=7;
export type Target=-1|0|1;
export type Ritual='tide'|'net'|'mountain'|'thunder'|'sweep';
export type Mode='ready'|'fight'|'won'|'lost';
export type Control='gather'|'step'|'rise'|'array';
export type EventName='start'|'gather'|'ready'|'rise'|'step'|'throw'|'break'|'impact'|'cut'|'wound'|'dodge'|'reflect'|'surge'|'array'|'warn'|'won'|'lost';
export type Point={x:number;y:number;z:number};
export type Effect=Point & {kind:EventName;strength:number;age:number;side:Target};
export type Cast=Point & {kind:Ritual;delay:number;age:number;side:Target;hit:boolean;reflected:boolean};
export type Flight=Point & {target:Target;count:number;damage:number;age:number;time:number;spirit:boolean;ultimate:boolean};
export const rites:Record<Ritual,string>={tide:'沧海倒悬',net:'天罗禁空',mountain:'移山镇岳',thunder:'九霄雷劫',sweep:'袖里乾坤'};
export const chapters=['','破印','登天','渡劫'];
const sequence:Ritual[][]=[[],['tide','mountain','net','sweep'],['sweep','mountain','tide','net','thunder'],['thunder','thunder','mountain','net','thunder','tide','sweep']];
const lead={tide:1.32,net:1.22,mountain:1.04,thunder:1.36,sweep:1.36};
export const swordBeat=.08,autoFire=.72,stepCooldown=.72,counterWindow=.65;
const aftermath=.46;
export const altitude=6;
export function blocked(c:Cast,p:Point){
  switch(c.kind){
    case 'tide':return p.y<2.64;
    case 'net':return p.y>3.36;
    case 'mountain':return Math.hypot(p.x-c.x,p.z-c.z)<3.6;
    case 'sweep':return c.side*p.x>-.5;
    case 'thunder':return true;
  }
}
export class Trial {
  mode:Mode='ready'; travel=0; time=0; sceneTime=0; phase=1; phaseTime=0;
  hp=lifeMax;life=100;qi=0; seals=[sealMax,sealMax]; side:Target=-1;
  x=-2.54;y=0;z=3.1;vx=0;vz=0;high=false;
  casting:Cast|null=null; turns=0;next=.47;
  held=false; gathering=0; release=false; recover=0; swordLock=0;
  dash=0;dx=0;dz=0;cooldown=0; shield=0;flourish=0;
  freeze=0;slow=0;recoil=0;immortal=0; finishTime=0;
  hits=0;deflected=0;escaped=0;bursts=0;
  flights:Flight[]=[]; effects:Effect[]=[];
  private stepBuffer=0;
  private arrayBuffer=0;
  private nextGather=false;
  private leadCooldown=0;
  constructor(private notify:(e:Effect)=>void=()=>{}){}
  get swords(){return !this.held&&!this.release?0:1+Math.min(6,Math.floor((this.gathering+1e-6)/swordBeat));}
  get target():Target{return this.phase===1?this.side:0;}
  get sealed(){return this.phase===1&&this.seals[this.side<0?0:1]===0;}
  get journey(){return this.phase===1?0:this.phase===2?smooth(this.phaseTime/2.36):1;}
  get awaitingCounter(){return this.casting?.kind==='thunder'&&!this.casting.reflected&&!this.casting.hit;}
  get storm(){return this.phase===3?smooth(this.phaseTime/1.22):0;}
  get safe(){return !!this.casting&&(!blocked(this.casting,this)||this.casting.reflected);}
  get timing(){return this.casting?this.casting.delay-this.casting.age:Infinity;}
  private emit(kind:EventName,strength=1,p:Point=this,side:Target=this.target){
    const e={kind,strength,age:0,x:p.x,y:p.y,z:p.z,side};this.effects.push(e);this.notify(e);
  }
  start(){if(this.mode==='ready'){this.mode='fight';this.emit('start');}}
  press(cmd:Control){
    this.start();if(this.mode!=='fight')return;
    if(cmd==='gather'){
      if(this.release){this.nextGather=true;return;}
      if(this.held)return;
      this.held=true;this.gathering=0;this.emit('gather');
      // A tap casts one sword immediately. The other six can gather while it travels.
      if(!this.leadCooldown&&!this.sealed)this.launch(false,true);
    }
    if(cmd==='step')this.stepBuffer=.19;
    if(cmd==='rise'){this.high=!this.high;this.emit('rise',this.high?1:-1);}
    if(cmd==='array'&&this.qi>=100)this.arrayBuffer=.25;
  }
  lift(){
    this.nextGather=false;
    if(!this.held)return;
    this.release=this.swords>1;
    this.held=false;
    if(!this.release)this.gathering=0;
  }
  clear(){this.nextGather=this.held=this.release=false;this.gathering=this.stepBuffer=this.arrayBuffer=0;}
  private end(mode:'lost'|'won'){
    this.mode=mode;this.casting=null;this.flights=[];this.clear();this.freeze=.115;
    this.slow=.5;this.emit(mode);this.dash=this.flourish=0;
  }
  private transition(phase:number){
    this.phase=phase;this.phaseTime=0;this.turns=0;this.casting=null;
    this.next=phase===2?.8:.46;
    this.life=Math.min(100,this.life+12);this.freeze=.06;this.slow=.18;
    this.emit('surge',phase);
  }
  private hurt(e:Cast){
    if(e.reflected||!blocked(e,this))return;
    if(this.shield>0&&e.kind!=='tide'&&e.kind!=='net'&&e.kind!=='sweep'){
      this.escaped++;this.qi=Math.min(100,this.qi+9);this.slow=.095;
      this.emit('dodge');return;
    }
    if(this.immortal>0)return;
    const damage=e.kind==='thunder'?24:e.kind==='mountain'?18:22;
    this.life=Math.max(0,this.life-damage);
    this.recoil=.27;this.freeze=.048;this.emit('wound',damage);
    if(!this.life)this.end('lost');
  }
  private strike(f:Flight){
    let damage=f.damage;
    if(f.target!==0){
      const i=f.target<0?0:1;
      if(!this.seals[i])return;
      damage=Math.min(damage,this.seals[i]);this.seals[i]-=damage;
    }else{
      damage=Math.min(this.hp,damage);this.hp-=damage;
    }
    this.hits++;this.emit('cut',damage,f,f.target);
    this.freeze=Math.max(this.freeze,f.ultimate?.056:f.count===7?.016:0);
    if(!f.ultimate)this.qi=Math.min(100,this.qi+(f.count===7?9:f.count*.8));
    if(!this.hp){this.end('won');return;}
    if(f.target!==0){
      if(this.seals[f.target<0?0:1]===0){
        this.emit('break',1,f,f.target);this.slow=.105;this.qi=Math.min(100,this.qi+12);
        if(!this.seals[0]&&!this.seals[1])this.transition(2);
      }
    }else if(this.phase===2&&this.hp<=lifeMax*.43)this.transition(3);
  }
  private launch(ultimate:boolean,quick=false,auto=false){
    const n=ultimate?swordCount:this.swords;
    if(!ultimate&&!quick){this.release=false;this.gathering=0;}
    if(this.sealed)return;
    const c=this.casting;
    const spirit=!ultimate&&c?.kind==='thunder'&&!c.reflected&&n>=4&&this.timing>0&&this.timing<=counterWindow;
    if(spirit&&c){
      c.reflected=true;this.deflected++;this.slow=.18;this.qi=Math.min(100,this.qi+23);this.emit('reflect');
    }
    if(ultimate){
      this.qi=0;this.immortal=.72;this.flourish=.74;this.arrayBuffer=0;this.bursts++;
    }
    this.flights.push({x:this.x,y:this.y,z:this.z,target:this.target,count:n,age:0,
      time:ultimate?.55:quick?.16:.18+n*.019,
      damage:ultimate?490:quick?18:Math.round((8+n*12+n*n*1.12)*(spirit?2.25:auto?.84:1)),spirit,ultimate});
    if(quick)this.leadCooldown=.26;
    else if(!ultimate){this.recover=.13;this.swordLock=.115;}
    this.emit(ultimate?'array':'throw',n);
  }
  private begin(){
    const pattern=sequence[this.phase],kind=pattern[this.turns++%pattern.length];
    const side=this.x>=0?1:-1;
    const delay=lead[kind]-(this.phase===3&&kind!=='thunder'?.1:0);
    this.casting={kind,x:this.x,y:this.y,z:this.z,delay,age:0,side,hit:false,reflected:false};
    this.emit('warn',1,this,side);
  }
  private move(dt:number,x:number,z:number){
    const length=Math.max(1,Math.hypot(x,z));
    x/=length;z/=length;
    if(this.stepBuffer&&!this.cooldown){
      this.dx=x||z?x:this.x>0?-1:1;this.dz=z;
      this.stepBuffer=0;this.dash=.19;this.cooldown=stepCooldown;this.shield=.3;this.emit('step');
    }
    const k=1-Math.exp(-dt*20),speed=this.high||this.phase>1?16.8:13.7;
    this.vx=lerp(this.vx,x*speed,k);this.vz=lerp(this.vz,z*speed,k);
    const surge=19+33*this.dash/.19;
    this.x=clamp(this.x+dt*(this.dash?this.dx*surge:this.vx),-10.8,10.8);
    this.z=clamp(this.z+dt*(this.dash?this.dz*surge:this.vz),-5.5,7.9);
    const dest=this.high?altitude:0;
    this.y=lerp(this.y,dest,1-Math.exp(-dt*9.6));
    if(Math.abs(dest-this.y)<.012)this.y=dest;
    if(this.x<-.38)this.side=-1;else if(this.x>.38)this.side=1;
  }
  private step(dt:number,x:number,z:number){
    const decay=['cooldown','leadCooldown','stepBuffer','arrayBuffer','dash','shield','recover','swordLock','flourish','recoil','immortal'] as const;
    for(const k of decay)this[k]=Math.max(0,this[k]-dt);
    const previous=this.journey;
    this.time+=dt;this.phaseTime+=dt;
    this.travel+=94*(this.journey-previous)+dt*this.journey*(19+12*this.storm);
    this.move(dt,x,z);
    if(this.held){
      const prev=this.swords;this.gathering=Math.min(autoFire,this.gathering+dt);
      if(prev<swordCount&&this.swords===swordCount)this.emit('ready');
    }
    if(!this.recover){
      if(this.release){
        this.launch(false);
        if(this.nextGather){this.nextGather=false;this.press('gather');}
      }
      // Keep the charged fan during a thunder tell so only a deliberate release counters it.
      else if(this.held&&this.gathering>=autoFire&&!this.sealed&&!this.awaitingCounter){
        this.launch(false,false,true);
      }
    }
    if(this.arrayBuffer&&this.qi>=100)this.launch(true);
    for(const f of this.flights){
      f.age+=dt;
      if(f.age>=f.time)this.strike(f);
      if(this.mode!=='fight')return;
    }
    this.flights=this.flights.filter(f=>f.age<f.time);
    const c=this.casting;
    if(!c){
      this.next-=dt;if(this.next<=0)this.begin();
    }else{
      c.age+=dt;
      if(!c.hit&&c.age>=c.delay){
        c.hit=true;this.emit('impact',1,c,c.side);this.hurt(c);
      }
      if(c.age>c.delay+aftermath){
        this.casting=null;this.next=this.phase===1?.38:this.phase===2?.23:.1;
      }
    }
  }
  update(seconds:number,x=0,z=0){
    if(x||z)this.start();
    for(let left=seconds;left>1e-7;){
      const step=Math.min(left,1/120);left-=step;
      if(this.freeze>0){this.freeze=Math.max(0,this.freeze-step);continue;}
      const dt=this.slow>0?step*.54:step;
      this.slow=Math.max(0,this.slow-step);this.sceneTime+=dt;
      for(const e of this.effects)e.age+=dt;
      while(this.effects[0]?.age>2.4)this.effects.shift();
      if(this.mode==='fight')this.step(dt,x,z);
      else if(this.mode!=='ready')this.finishTime+=dt;
    }
  }
  read(){
    const {mode,time,x,y,z,hp,life,qi,high,phase,phaseTime,seals,target,swords,casting,dash,bursts,hits,escaped,deflected}=this;
    return {mode,time,x,y,z,hp,life,qi,high,phase,phaseTime,seals,target,swords,casting,dash,bursts,hits,escaped,deflected,
      journey:this.journey,travel:this.travel,flights:this.flights.length};
  }
}
