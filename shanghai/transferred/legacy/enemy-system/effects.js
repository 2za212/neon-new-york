import * as T from 'three';
import {createAttackStrokes,coverEndpoint,maxAttackStrokeSections} from './attack-visuals.js';
import {containsEnemyAttack} from './ai.js';

// All effects are original, texture-free voxel geometry. This module never
// writes to AI snapshots, player state, collision, health or game resources.
export const ENEMY_EFFECT_LIMITS=Object.freeze({particles:384,bursts:48,instances:1536,perColour:384,events:96,strokeSections:maxAttackStrokeSections});
const colours={
  white:['#e4fbff',.86],cyan:['#56dbe8',.65],blue:['#658fff',.7],
  gold:['#edbf80',.86],violet:['#bc79ff',.66],red:['#ff795e',.84],
  acid:['#a6d653',.8],metal:['#7c939a',.88],
};
const tau=Math.PI*2,up=new T.Vector3(0,1,0),unit=v=>T.MathUtils.clamp(v,0,1);
const p=point=>({x:point?.x??0,y:point?.y??0,z:point?.z??0});
const plus=(a,x=0,y=0,z=0)=>({x:a.x+x,y:a.y+y,z:a.z+z});
const noise=n=>{const value=Math.sin(n*71.319+3.7)*24315.398;return value-Math.floor(value);};
const heading=d=>Math.atan2(d.x,d.z);
const forwards=s=>({x:Math.sin(s.heading??0),y:0,z:Math.cos(s.heading??0)});
function direction(value,fallback={x:0,y:0,z:1}){
  const length=Math.hypot(value?.x??0,value?.z??0);
  return length>.00001?{x:value.x/length,y:0,z:value.z/length}:p(fallback);
}
function local(origin,d,x=0,y=0,z=0){return {x:origin.x+d.z*x+d.x*z,y:origin.y+y,z:origin.z-d.x*x+d.z*z};}
function skillColour(skill){
  if(['AcidSpit','Beam'].includes(skill))return 'acid';
  if(['Siphon','Stomp','Deposit','DivineExecution'].includes(skill))return 'violet';
  if(['BurstShot','StunBaton','Reinforce','RestartElectricField'].includes(skill))return 'cyan';
  if(['ChainExplosion','PackPounce','CeilingDrop'].includes(skill))return 'red';
  return 'gold';
}

export function createEnemyEffects(scene,{visibleDistance}={}){
  const root=new T.Group();root.name='敌人招式特效';scene.add(root);
  root.userData.excludeFromAO=true;
  const geometry=new T.BoxGeometry(1,1,1),batches=new Map(),piece=new T.Object3D();
  const axis=new T.Vector3(),quaternion=new T.Quaternion();
  for(const [name,[colour,opacity]]of Object.entries(colours)){
    const material=new T.MeshBasicMaterial({color:colour,opacity,transparent:true,depthWrite:false,
      toneMapped:false,blending:['metal','acid','gold','red'].includes(name)?T.NormalBlending:T.AdditiveBlending});
    const mesh=new T.InstancedMesh(geometry,material,ENEMY_EFFECT_LIMITS.perColour);
    mesh.name='EnemyFX/'+name;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);batches.set(name,{mesh,count:0});
  }
  const strokes=createAttackStrokes(root);
  const stroke=strokes.draw;
  function ring(ink,origin,radius,height,width,opacity,start=0,span=tau,sections=28){
    stroke(ink,width,opacity,sections,u=>{
      const a=start+u*span;
      return plus(origin,radius*Math.sin(a),height,radius*Math.cos(a));
    },span>=tau);
  }
  let now=0,serial=0,seed=1,total=0,dropped=0,emitted=0,disposed=false,particles=[],bursts=[],pending=[];
  const tracks=new Map(),projectiles=new Set();let persistent=[];
  function box(colour,position,sx,sy=sx,sz=sx,yaw=0,rotation){
    const batch=batches.get(colour)??batches.get('white');
    if(total>=ENEMY_EFFECT_LIMITS.instances||batch.count>=ENEMY_EFFECT_LIMITS.perColour){dropped++;return;}
    if(sx<=.0001||sy<=.0001||sz<=.0001)return;
    piece.position.set(position.x,position.y,position.z);
    if(rotation)piece.quaternion.copy(rotation);else piece.quaternion.setFromAxisAngle(up,yaw);
    piece.scale.set(sx,sy,sz);piece.updateMatrix();batch.mesh.setMatrixAt(batch.count++,piece.matrix);total++;
  }
  function line(colour,a,b,width=.06){
    axis.set(b.x-a.x,b.y-a.y,b.z-a.z);const length=axis.length();if(length<.001)return;
    quaternion.setFromUnitVectors(up,axis.divideScalar(length));
    box(colour,{x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2},width,length,width,0,quaternion);
  }
  function arc(colour,origin,radius,y=0,width=.055,start=0,span=tau,segments=24){
    const count=Math.max(2,Math.ceil(segments*span/tau));
    for(let i=0;i<count;i++){
      const angle=start+span*(i+.5)/count;
      box(colour,plus(origin,Math.sin(angle)*radius,y,Math.cos(angle)*radius),width,width,
        radius*span/count*1.06,angle+Math.PI/2);
    }
  }
  function spark(origin,colour,count=10,speed=2,owner,extra={}){
    for(let i=0;i<count;i++){
      if(particles.length>=ENEMY_EFFECT_LIMITS.particles){dropped++;break;}
      const n=seed++,angle=noise(n)*tau,velocity=speed*(.3+noise(n+1)*.7);
      particles.push({origin:p(origin),x:origin.x,y:origin.y,z:origin.z,vx:Math.sin(angle)*velocity,
        vy:speed*(.3+noise(n+2)*.8),vz:Math.cos(angle)*velocity,age:0,life:.35+noise(n+3)*.55,
        size:.035+noise(n+4)*.075,spin:noise(n+5)*tau,gravity:6,colour,owner,...extra});
      emitted++;
    }
  }
  function burst(kind,owner,origin,d,range=1,duration=.6,extra={}){
    if(bursts.length>=ENEMY_EFFECT_LIMITS.bursts){bursts.shift();dropped++;}
    const value={kind,owner,origin:p(origin),direction:direction(d),range,duration,age:0,...extra};
    bursts.push(value);emitted++;return value;
  }
  function clearOwner(owner){
    particles=particles.filter(value=>value.owner!==owner||value.postMortem);
    bursts=bursts.filter(value=>value.owner!==owner||value.postMortem);
  }
  function activated(state,track){
    const {skill,origin,direction:d}=track,range=state.attack?.range??state.telegraph?.range??3;
    const id=state.id,colour=skillColour(skill);
    if(['HammerSlam','Stomp','CeilingDrop'].includes(skill)){
      burst('shockwave',id,origin,d,range,.58,{colour,skill});
      spark(plus(origin,0,.13),skill==='Stomp'?'violet':'metal',14,3.4,id);
    }else if(['ClawPounce','PackPounce'].includes(skill)){
      spark(plus(state.position,0,.15),colour,5,1.3,id);
    }else if(skill==='ArmSweep'){
      burst('sweep',id,origin,d,range,.38,{colour,angle:(state.attack?.angle??150)*Math.PI/180});
      spark(local(origin,d,0,.9,range*.7),'gold',12,2,id);
    }else if(skill==='StunBaton'){
      burst('electric-strike',id,plus(origin,0,.8),d,range,.30,{colour:'cyan',angle:state.attack?.angle??90});
    }else if(skill==='Reinforce')burst('signal',id,plus(origin,0,1.5),d,2.2,1.1,{colour:'cyan'});
    else if(skill==='Deposit'){
      burst('deposit',id,origin,d,1.4,.9,{colour:'violet'});
      spark(plus(origin,0,2.5),'violet',18,1.5,id,{gravity:2,vy:-2});
    }else if(skill==='DivineExecution'){
      burst('execution',id,origin,d,range,.9,{colour:'violet'});
      spark(plus(origin,0,1.5),'gold',22,3,id,{gravity:1});
    }else if(skill==='AcidSpit')spark(local(origin,d,0,.5,.4),'acid',12,2,id);
  }
  function sync(states){
    const ids=new Set(states.map(s=>s.id));
    for(const id of tracks.keys())if(!ids.has(id)){clearOwner(id);tracks.delete(id);}
    for(const state of states){
      if(state.hp<=0||state.state==='Dead'){clearOwner(state.id);tracks.delete(state.id);continue;}
      let track=tracks.get(state.id);
      const skill=state.attack?.kind??state.skill;
      const newAttack=!track||track.skill!==skill||
        (state.attackTime??0)<track.attackTime-.02||
        state.state==='Windup'&&!['Windup','Active'].includes(track.state);
      if(!track)track={};
      if(newAttack){
        track.origin=p(state.telegraph?.origin??state.position);
        track.direction=direction(state.telegraph?.direction,forwards(state));track.cycle=++serial;track.hookLaunched=false;
      }
      track.skill=skill;
      if(state.state==='Active'&&(newAttack||track.state!=='Active'))activated(state,track);
      if(skill==='ExecutionHook'&&['Active','GrabHold'].includes(state.state))track.hookLaunched=true;
      track.fieldPosition=p(state.fieldPosition??state.position);
      track.state=state.state;track.attackTime=state.attackTime??0;tracks.set(state.id,track);
    }
  }
  function eventEffect(event,player){
    const owner=event.id??event.source?.id,track=tracks.get(owner),origin=p(event.origin??event.center??event.source??track?.origin);
    const d=direction(event.direction,track?.direction),skill=event.skill??track?.skill;
    if(event.type==='contact'){
      // Reserve space for enemy telegraphs even if an area spell hits the entire wave.
      if(bursts.length>=ENEMY_EFFECT_LIMITS.bursts||bursts.filter(fx=>fx.kind==='contact').length>=8)return;
      const colour=event.armored?'gold':event.contactKind==='magic'?'violet':event.contactKind==='blade'?'cyan':'metal';
      burst('contact',owner,origin,d,.26+.21*event.strength,.21,{colour,contactKind:event.contactKind,
        armored:event.armored,variant:++serial,postMortem:true});
    }else if(event.type==='projectile'){
      const key=owner+'/'+(track?.cycle??'standalone')+'/'+event.shot;
      if(projectiles.has(key))return;projectiles.add(key);
      if(projectiles.size>128)projectiles.delete(projectiles.values().next().value);
      const start=plus(origin,0,.85),end=coverEndpoint(start,local(start,d,0,0,event.range??11),visibleDistance);
      const range=Math.hypot(end.x-start.x,end.z-start.z);
      if(range>.02){
        burst('pulse',owner,start,d,range,.23,{colour:'cyan',shot:event.shot});
        spark(start,'blue',3,.5,owner);
      }
    }else if(event.type==='damage'&&!event.periodic&&player){
      spark(plus(player,0,.8),skillColour(skill),8,1.8,owner);
      burst('hit',owner,plus(player,0,.8),d,.35,.22,{colour:skillColour(skill)});
    }else if(event.type==='pool'){
      spark(plus(p(event.pool?.center),0,.045),'acid',4,.95,owner,{size:.038,gravity:8,life:.26});
    }else if(event.type==='reinforcement'){
      for(const position of event.positions??[])burst('arrival',owner,position,d,.6,.85,{colour:'cyan'});
    }else if(event.type==='grant-invulnerability'&&player){
      burst('protection',owner,player,d,1.1,event.duration??.5,{colour:'gold'});
    }else if(event.type==='scenario'){
      if(['FurnaceExploded','MutantChainExploded'].includes(event.name)){
        const colour=event.name==='FurnaceExploded'?'violet':'red';
        burst('explosion',owner,origin,d,event.radius??4.3,.95,{colour,postMortem:true});
        spark(plus(origin,0,.5),colour,40,6,owner,{postMortem:true});
        spark(plus(origin,0,.5),'gold',18,4,owner,{postMortem:true});
      }else if(event.name==='ArmorRestart_CoreExposed'){
        burst('shockwave',owner,origin,d,2,.7,{colour:'blue'});spark(plus(origin,0,1),'cyan',22,3,owner);
      }else if(event.name==='ConduitDisabled15Seconds'){
        burst('shutdown',owner,track?.fieldPosition??origin,d,1.5,.6,{colour:'cyan'});
      }else if(event.name==='HookEscaped'||event.name==='AttackInterrupted'){
        spark(plus(origin,0,.8),'white',10,2,owner);
      }else if(event.name==='EnemyDied')clearOwner(owner);
    }
  }
  function chain(origin,end,age,retract=false){
    const length=Math.hypot(end.x-origin.x,end.y-origin.y,end.z-origin.z),count=Math.max(2,Math.min(36,Math.ceil(length/.24)));
    if(length<.05)return;
    stroke('ochre',.046,.74,16,u=>({x:T.MathUtils.lerp(origin.x,end.x,u),
      y:T.MathUtils.lerp(origin.y,end.y,u)-Math.sin(u*Math.PI)*.16,z:T.MathUtils.lerp(origin.z,end.z,u)}));
    for(let i=0;i<count;i++){
      const t=(i+.5)/count,pos={x:T.MathUtils.lerp(origin.x,end.x,t),y:T.MathUtils.lerp(origin.y,end.y,t)-Math.sin(t*Math.PI)*.16,z:T.MathUtils.lerp(origin.z,end.z,t)};
      box(i%2?'metal':'cyan',pos,i%2?.16:.09,.1,.18,age*2+(i%2)*Math.PI/2);
    }
    if(!retract){
      const tip=p(end),to=direction({x:end.x-origin.x,z:end.z-origin.z});
      box('gold',local(tip,to,0,0,-.10),.16,.16,.20,heading(to));
      for(const side of [-1,1]){
        line('metal',local(tip,to,side*.20,0,-.31),tip,.070);
        line('metal',local(tip,to,side*.20,0,-.31),local(tip,to,side*.22,0,-.17),.055);
      }
    }
  }
  function lightning(a,b,colour,time,width=.035,seedOffset=0){
    let previous=a;
    for(let i=1;i<=10;i++){
      const t=i/10,jitter=i===10?0:.16,seed=Math.floor(time*24)+i*7+seedOffset;
      const next={x:T.MathUtils.lerp(a.x,b.x,t)+(noise(seed)-.5)*jitter,
        y:T.MathUtils.lerp(a.y,b.y,t)+(noise(seed+2)-.5)*jitter,z:T.MathUtils.lerp(a.z,b.z,t)+(noise(seed+3)-.5)*jitter};
      line(colour,previous,next,width*2);line('white',previous,next,width*.42);previous=next;
    }
  }
  function pillar(origin,height,radius,colour,age,amount=1){
    const ink=colour==='violet'?'violet':colour==='gold'?'amber':'jade';
    for(let i=0;i<3;i++){
      const spin=age*1.9+i*tau/3;
      stroke(ink,.085*amount,.8*amount,18,u=>{
        const angle=spin+u*tau*(ink==='violet'?-1:1),r=radius*(.55+.45*Math.sin(u*Math.PI));
        return plus(origin,Math.sin(angle)*r,.10+u*height,Math.cos(angle)*r);
      });
      const lift=(age*.67+i/3)%1;
      ring(ink,origin,radius*.94,.15+lift*height,.033,amount*Math.sin(lift*Math.PI),spin,Math.PI*1.35,12);
    }
    box(colour,plus(origin,0,height*.5),radius*.12*amount,height,radius*.12*amount,age*.3);
  }
  function fields(state){
    for(const field of state.fields??[]){
      const origin=p(field.origin),radius=field.range??1.4;
      persistent.push({owner:state.id,kind:field.kind,origin});
      if(field.kind==='regeneration'){
        pillar(origin,4.2,.6,'cyan',now,.8);
        for(let i=0;i<12;i++){
          const t=(now*.34+i/12)%1,a=i*2.4;
          box(i%3?'cyan':'acid',plus(origin,Math.sin(a)*(.5+t*.8),t*3.4+.15,Math.cos(a)*(.5+t*.8)),.1,.2,.1,a);
        }
      }else if(field.kind==='acid'){
        for(let i=0;i<5;i++){
          const seed=i*17+field.origin.x*3+field.origin.z;
          const life=(now*(.48+.18*noise(seed+1))+noise(seed))%1;
          const r=Math.sqrt(noise(seed+3))*radius*.72,a=noise(seed+5)*tau;
          const surface=plus(origin,Math.sin(a)*r,.055,Math.cos(a)*r);
          if(life<.62){
            const rise=Math.sin(life/.62*Math.PI),size=(.038+.027*noise(seed+9))*rise;
            box('acid',plus(surface,0,.026*rise),size,size*.72,size,seed);
          }else if(i<2&&life<.88){
            const pop=(life-.62)/.26;
            ring('sap',surface,.024+.15*pop,.012,.014,.52*(1-pop),0,tau,12);
          }
        }
      }else if(field.kind==='electric'){
        for(let i=0;i<3;i++){
          const a=now*1.8+i*tau/3,b=a+.9;
          lightning(plus(origin,Math.sin(a)*radius,.4+noise(i+Math.floor(now*5)),Math.cos(a)*radius),
            plus(origin,Math.sin(b)*radius,.45,Math.cos(b)*radius),'blue',now,.025,i*17);
        }
      }else if(field.kind==='explosion'){
        const urgency=1-unit((field.remaining??8)/8),spin=now*(1+urgency*3);
        arc('red',origin,.65+urgency*.4,1.7,.06,spin,tau,12);
        for(let i=0;i<4;i++)box('violet',plus(origin,Math.sin(spin+i*Math.PI/2)*.6,.6,Math.cos(spin+i*Math.PI/2)*.6),.12,.6,.12,spin);
      }
    }
  }
  function continuous(state,track,player){
    const {origin,direction:d,skill}=track,range=state.attack?.range??3,age=state.attackTime??state.elapsed??0;
    const windup=state.state==='Windup',active=state.state==='Active',progress=unit(1-(state.remaining??0)/Math.max(.05,state.telegraph?.total??state.attack?.windup??1));
    if(state.projectile){
      const {travel,slope}=state.projectile,tail=Math.max(0,travel-1.25);
      const start=plus(origin,0,.85),wanted=local(start,d,0,travel*slope,travel);
      const head=coverEndpoint(start,wanted,visibleDistance);
      if(head===wanted){
        stroke('ice',.12,.92,7,u=>{const z=T.MathUtils.lerp(tail,travel,u);return local(start,d,0,z*slope,z);});
        for(const wing of [-1,1])line('gold',local(head,d,wing*.13,-.04,-.32),head,.032);
        box('white',head,.072,.072,.11,heading(d));
      }
    }
    if(windup){
      const colour=skillColour(skill),charge=.09+.14*progress;
      const chargeOrigin=state.siphonOrigin??local(origin,d,0,skill==='CeilingDrop'?.3:.85,.35);
      box(colour,chargeOrigin,charge,charge,charge,age*3);
      if(['HammerSlam','Stomp'].includes(skill)){
        for(let i=0;i<5;i++){
          const a=i*tau/5+age,r=.8*(1-progress)+.2;
          box(colour,plus(origin,Math.sin(a)*r,.5+progress*.6,Math.cos(a)*r),.09,.22,.09,a);
        }
      }else if(skill==='Reinforce'){
        arc('cyan',origin,.2+progress*.6,1.5+progress,.055,age,tau,12);
      }else if(skill==='CeilingDrop'){
        for(let i=0;i<4;i++){
          const a=i*Math.PI/2;
          const lower=plus(origin,Math.sin(a)*.7,.3+(1-progress)*4,Math.cos(a)*.7);
          line('red',lower,plus(lower,0,1.2),.055);
        }
        arc('gold',origin,.55+(1-progress)*.8,.12,.07,heading(d),tau,12);
      }else if(skill==='ChainExplosion'){
        box('red',plus(origin,0,.8),.25+progress*.45,.25+progress*.45,.25+progress*.45,age*5);
        arc('gold',origin,.65,1.15,.06,age*5,tau,12);
      }else if(skill==='DivineExecution'){
        pillar(origin,1+progress*5,.7,'violet',age,.5+progress*.5);
        arc('gold',origin,.8+progress,2.2+progress*2,.05,age,tau,12);
      }else if(skill==='Deposit')pillar(origin,1.8,.65,'violet',age,.45);
    }
    if(active&&['ClawPounce','PackPounce'].includes(skill)){
      const size=state.type==='CaveHound'?1.85:skill==='PackPounce'?1.24:1;
      const ink=skill==='PackPounce'?'hot':'amber';
      for(let i=0;i<3;i++){
        const side=i-1;
        stroke(ink,.067*size,.95,11,u=>local(state.position,d,
          size*side*(.11+.16*Math.sin(Math.PI*u)),size*(.22+.39*Math.sin(Math.PI*u)+.14*u),
          size*(-.72+1.34*u-.10*side*side)));
      }
    }
    if(active&&skill==='AcidSpit'){
      for(let i=0;i<5;i++){
        const lane=(i-2)/2, yaw=heading(d)+lane*(state.attack?.angle??60)*Math.PI/360*.87;
        const jet={x:Math.sin(yaw),z:Math.cos(yaw)},reach=range*(.90-.13*lane*lane);
        const muzzle=local(origin,d,0,.43,.23);
        const impact=coverEndpoint(muzzle,local(origin,jet,0,.09,reach),visibleDistance);
        const open=Math.hypot(impact.x-muzzle.x,impact.z-muzzle.z)/Math.max(.001,Math.hypot(jet.x*reach-d.x*.23,jet.z*reach-d.z*.23));
        const head=(age*2.6+i*.237)%1,tail=Math.max(0,head-.40);
        const sample=t=>({x:T.MathUtils.lerp(muzzle.x,impact.x,t),z:T.MathUtils.lerp(muzzle.z,impact.z,t),
          y:T.MathUtils.lerp(muzzle.y,impact.y,t)+.62*open*Math.sin(t*Math.PI)});
        stroke(i%2?'sap':'acid',.09-.015*Math.abs(lane),.87,10,u=>sample(T.MathUtils.lerp(tail,head,u)));
        const droplet=sample(head);
        box('acid',droplet,.065,.07,.12,yaw);
      }
    }
    if(skill==='ExecutionHook'&&(active||state.state==='GrabHold'||track.hookLaunched&&state.state==='Recovery'&&(state.elapsed??0)<.25)){
      const retract=state.state==='Recovery',t=retract?1-unit((state.elapsed??0)/.25):active?unit((state.elapsed??0)/.12):1;
      const start=plus(state.state==='GrabHold'?state.position:origin,0,1),wanted=state.state==='GrabHold'&&player?
        plus(player,0,.8):local(origin,d,0,.8,range*t);
      const end=coverEndpoint(start,wanted,visibleDistance);
      chain(start,end,age,retract);persistent.push({owner:state.id,kind:'hook',origin:p(start),end:p(end)});
    }
    if(active&&skill==='Siphon'&&player&&containsEnemyAttack(state.attack??{range},origin,d,player)){
      const start=state.siphonOrigin??plus(origin,0,.9),end=coverEndpoint(start,plus(player,0,.8),visibleDistance);
      const cable=u=>({x:T.MathUtils.lerp(start.x,end.x,u),z:T.MathUtils.lerp(start.z,end.z,u),
        y:T.MathUtils.lerp(start.y,end.y,u)-.25*Math.sin(Math.PI*u)});
      stroke('dark',.14,1,18,cable);
      stroke('violet',.064,.90,18,cable);
      for(let i=0;i<4;i++){
        const t=1-(age*1.0+i/4)%1;
        stroke('pearl',.086,.93,5,u=>cable(Math.max(0,t-.09+u*.09)));
      }
      persistent.push({owner:state.id,kind:'siphon',origin:p(start),end:p(end)});
    }
    if(state.state==='ArmorRestart'){
      for(let i=0;i<4;i++){
        const a=now*2+i*Math.PI/2;
        lightning(plus(state.position,Math.sin(a)*.6,.3,Math.cos(a)*.6),
          plus(state.position,-Math.sin(a)*.3,1.8,-Math.cos(a)*.3),'cyan',now,.035,i*11);
      }
      persistent.push({owner:state.id,kind:'armor-restart',origin:p(state.position)});
    }
    if(state.type==='DivineAvatar'&&state.target&&state.state!=='Returning'&&player){
      for(let i=0;i<6;i++){
        const a=now*.4+i*tau/6;
        box(i%2?'gold':'violet',plus(player,Math.sin(a)*.8,.2+i%2*.2,Math.cos(a)*.8),.08,.2,.08,a);
      }
      persistent.push({owner:state.id,kind:'suppression',origin:p(player)});
    }
    fields(state);
  }
  function renderBurst(fx){
    const t=unit(fx.age/fx.duration),fade=1-t,origin=fx.origin,d=fx.direction,colour=fx.colour??'gold';
    if(fx.kind==='contact'){
      const span=fx.range,flip=fx.variant%2?1:-1,spread=span*(.18+1.3*t);
      if(fx.contactKind==='blade'){
        const a=local(origin,d,-span*flip*fade,-span*.65*fade,-.02);
        const b=local(origin,d,span*flip*fade,span*.65*fade,-.02);
        line(colour,a,b,.052*fade);line('white',a,b,.020*fade);
      }
      for(let i=0;i<4;i++){
        const angle=i*Math.PI/2+.35*flip,side=Math.cos(angle),rise=Math.sin(angle);
        const head=local(origin,d,side*spread,(rise*.74+.45)*spread,-spread*.48);
        if(fx.contactKind==='blunt'&&!fx.armored){
          box(i%2?'gold':colour,head,.066*fade,.074*fade,.06*fade,angle+t*3);
        }else{
          const tail=local(head,d,-side*span*.29*fade,-rise*span*.29*fade,span*.1*fade);
          line(i%2?colour:'white',tail,head,.034*fade);
        }
      }
    }else if(['shockwave','explosion','shutdown'].includes(fx.kind)){
      const radius=Math.min(fx.range,.16+fx.range*(1-Math.pow(1-t,2)));
      const ink=fx.skill==='Stomp'?'violet':fx.skill==='CeilingDrop'?'hot':fx.kind==='shutdown'?'ice':fx.kind==='explosion'?'hot':'amber';
      const height=.08+.13*Math.sin(t*Math.PI);
      ring(ink,origin,radius,height,.11*fade+.02,fade);
      for(let i=0;i<5;i++){
        const a=i*tau/5+.18;
        ring(ink,origin,Math.max(.06,radius-.27),height+.09*fade,.06,.69*fade,a,tau*.14,6);
      }
      if(fx.kind==='explosion'){
        for(let i=0;i<9;i++){
          const a=i*tau/9;
          stroke(i%2?'violet':'amber',.13*fade,.92*fade,9,u=>plus(origin,
            Math.sin(a)*radius*u,.18+Math.sin(u*Math.PI)*(.45+noise(i)*1.2)*fade,Math.cos(a)*radius*u));
        }
      }
      if(fx.skill)for(let i=0;i<7;i++){
        const a=i*tau/7+.37*noise(i),r=.40+.53*noise(i+4);
        stroke(ink,.048*fade,fade,8,u=>{
          const angle=a+.16*Math.sin(u*13+i),dist=radius*(.14+u*r);
          return plus(origin,Math.sin(angle)*dist,.053,Math.cos(angle)*dist);
        });
      }
    }else if(fx.kind==='sweep'){
      const head=unit(.21+t*1.9),tail=Math.max(0,head-.69);
      for(let i=0;i<2;i++){
        const radius=fx.range*(.92-i*.10);
        stroke(i?'ochre':'amber',i?.055:.14,.95*fade,20,u=>{
          const k=T.MathUtils.lerp(tail,head,u),a=heading(d)+(k-.5)*fx.angle;
          return plus(origin,Math.sin(a)*radius,.65+.44*k+i*.08,Math.cos(a)*radius);
        });
      }
    }else if(fx.kind==='pulse'){
      const head=fx.range*unit((fx.age+.008)/.10),tail=Math.max(0,head-1.9);
      const a=local(origin,d,0,0,tail),b=local(origin,d,0,0,head);
      if(fx.age<.09)line('cyan',origin,local(origin,d,0,0,fx.range),.035*(1-fx.age/.09));
      stroke('arc',.12*fade,.94*fade,10,u=>local(a,d,0,0,(head-tail)*u));
      line('white',a,b,.032*fade);
      const r=.045+.25*t;
      stroke('ice',.047*fade,fade,16,u=>local(origin,d,r*Math.cos(tau*u),r*Math.sin(tau*u),0),true);
    }else if(fx.kind==='electric-strike'){
      for(const fork of [-1,0,1]){
        const a=heading(d)+fork*fx.angle*.34*Math.PI/180;
        const axis={x:Math.sin(a),z:Math.cos(a)};
        const end=coverEndpoint(origin,local(origin,axis,0,fork*.12,fx.range*(1-.18*Math.abs(fork))),visibleDistance);
        stroke(fork?'arc':'ice',fork?.065:.095,fade,12,u=>{
          const offset=Math.sin(Math.PI*u)*Math.sin(31*u+3*fork+fx.age*34)*.085;
          return {x:T.MathUtils.lerp(origin.x,end.x,u)+axis.z*offset,z:T.MathUtils.lerp(origin.z,end.z,u)-axis.x*offset,
            y:T.MathUtils.lerp(origin.y,end.y,u)+Math.sin(25*u+fx.age*36)*Math.sin(Math.PI*u)*.11};
        });
      }
    }else if(fx.kind==='signal'){
      for(let i=0;i<3;i++){
        const phase=(t+i/3)%1;
        ring('ice',origin,.1+phase*fx.range,phase*1.35,.058,(1-phase)*fade,.35*i,tau,24);
      }
    }else if(['deposit','arrival','execution','protection'].includes(fx.kind)){
      const height=fx.kind==='execution'?8:fx.kind==='protection'?2.7:3.3;
      pillar(origin,height,fx.kind==='execution'?1.1:fx.range*.6,colour,fx.age,fade);
      if(fx.kind==='execution'||fx.kind==='protection')arc('gold',origin,fx.range*.08+.6,.18,.08*fade,fx.age,tau,16);
    }else if(fx.kind==='hit')box(colour,origin,.25*fade,.25*fade,.25*fade,t*4);
  }
  function handleEvent(event,playerPosition){
    if(disposed||!['contact','projectile','scenario','damage','reinforcement','grant-invulnerability','pool'].includes(event?.type))return;
    if(event.type==='damage'&&event.periodic)return;
    if(event.type==='scenario'&&['AttackTelegraph','DivineProtection_0_2SecondsBeforeHit','DivineExecutionProtected_ZeroDamage','ReinforcementsRequested'].includes(event.name))return;
    if(pending.length>=ENEMY_EFFECT_LIMITS.events){pending.shift();dropped++;}
    pending.push({...event,agent:undefined,source:event.source?{...p(event.source),id:event.source.id}:undefined,
      origin:event.origin?p(event.origin):undefined,direction:event.direction?p(event.direction):undefined,
      center:event.center?p(event.center):undefined,positions:event.positions?.map(p),
      pool:event.pool?{...event.pool,center:p(event.pool.center)}:undefined,player:playerPosition?p(playerPosition):null});
  }
  function contact(position,height,{kind='blunt',amount,direction:incoming,strength=.5,armored=false,target}){
    if(!(amount>0)||!position)return;
    const d=direction(incoming);
    const origin=local(position,d,0,height*.62,-T.MathUtils.clamp(height*.39,.25,.9));
    handleEvent({type:'contact',id:target,origin,direction:d,contactKind:kind,strength:unit(strength),armored});
  }
  function update(dt,states=[],playerPosition){
    if(disposed||!Number.isFinite(dt)||dt<=0)return;
    const step=Math.min(dt,.1);now+=step;
    bursts=bursts.filter(fx=>{fx.age+=step;return fx.age<fx.duration;});
    particles=particles.filter(value=>{
      value.age+=step;if(value.age>=value.life)return false;
      value.vy-=value.gravity*step;value.x+=value.vx*step;value.y+=value.vy*step;value.z+=value.vz*step;return true;
    });
    sync(states);
    const dead=new Set(states.filter(s=>s.hp<=0||s.state==='Dead').map(s=>s.id));
    for(const event of pending){
      const owner=event.id??event.source?.id;
      if(dead.has(owner)&&!['scenario','pool','contact'].includes(event.type))continue;
      eventEffect(event,event.player??(playerPosition?p(playerPosition):null));
    }
    pending.length=0;total=0;persistent=[];strokes.reset();
    for(const batch of batches.values())batch.count=0;
    const player=playerPosition?p(playerPosition):null;
    for(const state of states){
      if(state.hp>0&&state.state!=='Dead')continuous(state,tracks.get(state.id),player);
      // Acid remains a gameplay hazard after its caster dies. No corpse beams,
      // trails or regeneration persist; only explicitly surviving acid fields.
      else fields({...state,fields:(state.fields??[]).filter(field=>field.kind==='acid')});
    }
    for(const fx of bursts)renderBurst(fx);
    for(const value of particles){
      const size=value.size*Math.sqrt(1-unit(value.age/value.life));
      const head={x:value.x,y:Math.max(.045,value.y),z:value.z};
      if(value.colour==='metal'||value.colour==='acid'){
        box(value.colour,head,size*1.15,size*(value.colour==='metal'?.42:.8),size*.85,value.spin+value.age*3);
      }else{
        const tail=plus(head,-value.vx*.045,-value.vy*.045,-value.vz*.045);
        line(value.colour,tail,head,size*.42);
      }
    }
    for(const {mesh,count}of batches.values()){
      mesh.count=count;mesh.visible=count>0;mesh.instanceMatrix.needsUpdate=true;
    }
    strokes.finish();
  }
  function reset(){
    particles=[];bursts=[];pending=[];tracks.clear();projectiles.clear();persistent=[];now=serial=0;seed=1;total=dropped=emitted=0;
    strokes.reset();
    for(const batch of batches.values()){batch.count=0;batch.mesh.count=0;batch.mesh.visible=false;}
  }
  function dispose(){
    if(disposed)return;reset();disposed=true;root.removeFromParent();geometry.dispose();strokes.dispose();
    for(const {mesh}of batches.values()){mesh.dispose();mesh.material.dispose();}
  }
  function getStats(){
    return {time:now,particles:particles.length,bursts:bursts.length,pendingEvents:pending.length,tracked:tracks.size,
      instances:total,strokeSections:strokes.sections,draws:[...batches.values()].filter(b=>b.count).length+Number(strokes.sections>0),dropped,emitted,disposed,
      effects:bursts.map(fx=>({kind:fx.kind,owner:fx.owner,origin:p(fx.origin),direction:p(fx.direction),age:fx.age,duration:fx.duration,shot:fx.shot,postMortem:!!fx.postMortem})),
      persistent:persistent.map(value=>({...value,origin:p(value.origin),end:value.end?p(value.end):undefined}))};
  }
  return {update,contact,handleEvent,reset,dispose,getStats};
}
