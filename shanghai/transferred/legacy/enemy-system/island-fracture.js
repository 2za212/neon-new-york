import * as T from 'three';
import {createWristRite} from './island-wrist.js';
import {createFissures} from './island-fissures.js';
import {createStoneWake} from './island-stone-wake.js';
import {drawSpiritCast} from './island-spirit-cast.js';
import {createSealMist} from './island-seal-mist.js';
import {createSealStorm} from './island-seal-tempest.js';
import {createIslandGale} from './island-gale.js';

const fade=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const palette={
  ink:'#112d34',stone:'#4b5862',jade:'#115251',green:'#409a89',mint:'#9aded1',
  bronze:'#885326',amber:'#d09a4e',sun:'#ffedaf',red:'#ff4b18',wine:'#961934',
  rift:'#141217',slate:'#48434a',ash:'#636064',ember:'#d67635',
  ice:'#5be5ff',blue:'#2363e1',white:'#eefaff',violet:'#926fff',
  print:'#108177',dew:'#82f2d9',wisp:'#36bda9',
};
const shards={
  wristBreak:['jade','green','ink','mint','jade','amber'],
  ember:['green','mint','jade','ink','mint'],
  qi:['bronze','amber','jade','mint','green'],
  rift:['ink','jade','green','mint','violet'],steam:['mint','green','jade','stone','ice'],
  shatter:['jade','ice','green','ink','mint'],
  frost:['green','ice','mint','jade','green'],lightning:['jade','mint','green','ice','ink'],
  fire:['bronze','red','ember','jade','bronze'],water:['jade','ice','blue','green','mint'],
  orb:['bronze','green','sun','mint','jade','jade','ink'],pearl:['jade','green','mint','green','ink'],
  ward:['jade','ink','mint','green','amber'],tide:['wine','red','ink','wine','ember'],
  impact:['jade','mint','amber','stone','green'],rock:['stone','ink','stone','amber','ink'],
};

// Keep six differently lit faces even on unlit magical fragments. Instancing
// by colour leaves the native geometry resident as the live chip count varies.
function voxelPool(root){
  const cube=new T.BoxGeometry(),n=cube.getAttribute('normal'),rgb=[];
  for(let j=0;j<n.count;j++){
    const lum=.69+.43*n.getY(j)-.32*n.getX(j)+.11*n.getZ(j);
    rgb.push(lum,lum,lum);
  }
  cube.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  // Imprints are shaded by the mist field, with no vertex colour input.
  // Use the exact layout of the avatar's currents and veils so gathering
  // an imprint never creates a new translucent pipeline before the dodge.
  const spiritCell=new T.PlaneGeometry(1,1);
  const pools={},all=[],o=new T.Object3D();
  for(const [key,hex] of Object.entries(palette)){
    const gain=['white','sun','ice'].includes(key)?1.56:1;
    const jade=['ink','jade','green','mint'].includes(key);
    const metal=key==='bronze'||key==='amber';
    const properties={color:new T.Color(hex).multiplyScalar(gain),vertexColors:true};
    const projection=key==='print'||key==='dew'||key==='wisp';
    const mat=projection?new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{
      time:{value:0},a:{value:new T.Vector3()},b:{value:new T.Vector3()},progress:{value:0},isActive:{value:0},
      glyph:{value:key==='print'?0:key==='dew'?1:2},shape:{value:0},
    }}):jade||metal?
      new T.ShaderMaterial({uniforms:{tint:{value:properties.color},time:{value:0},glyph:{value:metal?1:0}}}):
      new T.MeshBasicMaterial(properties);
    if(jade||metal)mat.userData.effectFamily='island-jade';
    if(projection)mat.userData.effectFamily='spirit-imprint';
    const mesh=new T.InstancedMesh(projection?spiritCell:cube,mat,512);
    mesh.name='术法体素 · '+key;mesh.count=0;mesh.castShadow=false;mesh.receiveShadow=false;
    mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);pools[key]=mesh;all.push(mesh);
  }
  function box(c,x,y,z,s,rx=0,ry=0,rz=0,sy=s,sz=s){
    const mesh=pools[c];
    if(s<.003||mesh.count>=mesh.instanceMatrix.count)return;
    o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.scale.set(s,sy,sz);
    o.updateMatrix();mesh.setMatrixAt(mesh.count++,o.matrix);
  }
  const mist=createSealMist(root);
  const layers=[pools.print,pools.dew,pools.wisp];
  return {
    box,
    project(heel,unit,density,lift,wet,broken,time,motion,frame){
      for(const mesh of layers){
        const u=mesh.material.uniforms;
        u.a.value.copy(heel);
        u.b.value.set(0,1/unit,0).applyQuaternion(frame);
        u.progress.value=wet?1:0;
        u.isActive.value=broken?1:0;
        u.shape.value=motion?.clench??0;
        mesh.material.opacity=density;
      }
      mist.draw(heel,unit,density,lift,time,motion);
    },
    clear(){mist.clear();for(const node of all){node.visible=false;node.count=0;}},
    flush(time){
      for(const node of all)if(node.count){
        if(node.material.isShaderMaterial)node.material.uniforms.time.value=time;
        node.visible=true;node.instanceMatrix.needsUpdate=true;
      }
    },
  };
}

// Consecutive cuts overlap. An impact owns its location for its entire
// lifetime, even when the next hit drives the torso to a different position.
export function createIslandFracture(root,audio,{glow,show}){
  const storm=createSealStorm(root);
  const gale=createIslandGale(root);
  const {box,clear,flush,project}=voxelPool(root);
  const casts=Array.from({length:5},()=>glow('法相 · 聚势','#ffb659',7,7));
  const flare=glow('法相 · 出手','#ffe3a1',10,.42);
  const ground=glow('碎印 · 余光','#ff9b45',6,6,undefined,true);
  const impulses=[],seen=new Map(),fissures=createFissures();
  const wrist=createWristRite({glow,show,box});
  const stone=createStoneWake();
  const seeds=Array.from({length:139},(_,i)=>{
    const h=n=>{const x=Math.sin(i*19.17+n*62.31)*4781.23;return x-Math.floor(x);};
    return {a:i*2.39996,q:h(1),speed:h(2),lift:h(3),spin:h(4)*2-1,spin2:h(5)*2-1,v:h(6)};
  });
  const at=new T.Vector3();
  let clock=0,lastState=-1;
  function reset(){
    storm.clear();
    gale.clear();
    clear();seen.clear();fissures.reset();stone.reset();wrist.reset();impulses.length=0;lastState=-1;clock=0;
    ground.visible=flare.visible=false;for(const n of casts)n.visible=false;
  }
  function burst(kind,p,size,pattern,age=0){
    if(impulses.length===18)impulses.shift();
    const evt={kind,x:p.x,y:p.y,z:p.z,size,pattern,start:clock-age};
    impulses.push(evt);
    return evt;
  }
  function once(id,age,run){
    if(age<0||age>.36||seen.has(id))return;
    seen.set(id,clock);run();
  }
  function contact(p,counter,element){
    const kind=counter?'orb':element==='fire'||element==='water'?element:
      element==='skill-1'?'frost':element==='skill-2'||element==='thunder'?'lightning':'impact';
    burst(kind,p,counter?1.12:.81,'close');
  }
  function hurt(at,source,skill){
    const p=skill==='orb'&&Number.isFinite(source?.y)?source:{x:at.x,y:at.y+.97,z:at.z};
    burst(skill==='orb'?'pearl':skill==='bloodTide'?'tide':'impact',p,1,'hurt');
  }
  // Freeze the plane of the blow at contact. A later sword swing, chest
  // recoil or move by the player must not steer fragments already in flight.
  const flight=new T.Vector3(),edge=new T.Vector3(),orientation=new T.Quaternion();
  function cleave(state,hit,core,feet,kind,size,age){
    const shot=hit.key!=null&&state.arts?.find(a=>a.key===hit.key);
    const spark=hit.kind==='spark'&&state.clasp?.sparks?.find(a=>a.key===hit.key);
    const from=shot?.from??spark?.from??(hit.kind==='ember'?hit:feet);
    const evt=burst(kind,core,size,'heart',age);
    evt.z+=shot?.tideReturn?3.43:1.76;
    evt.seed=Number.isSafeInteger(state.hitSerial)?Math.abs(state.hitSerial*17)%seeds.length:0;
    flight.set(core.x-from?.x,core.y-from?.y,evt.z-from?.z);
    if(!(flight.lengthSq()>1e-6))flight.set(0,0,-1);
    flight.normalize();
    evt.shear=flight.x;
    let angle=kind==='lightning'?-1.42:kind==='frost'||kind==='shatter'?1.02:
      kind==='fire'||kind==='steam'?-.54:kind==='water'?.54:Math.atan2(flight.y,flight.x);
    // Match the blade span used by island-heart, including a tip-first thrust.
    if(shot?.orientation&&(shot.type==='water'||shot.type==='fire'||shot.type==='qi')){
      orientation.copy(shot.orientation).normalize();
      edge.set(1,0,0).applyQuaternion(orientation);
      if(Math.abs(edge.dot(flight))>.977)edge.set(0,0,1).applyQuaternion(orientation);
      edge.addScaledVector(flight,-edge.dot(flight));
      if(edge.x*edge.x+edge.y*edge.y>1e-5)angle=Math.atan2(edge.y,edge.x);
    }
    evt.angle=angle;evt.dx=Math.cos(angle);evt.dy=Math.sin(angle);
  }
  // Facets share one rigid transform. The chipped heel, dark backing and
  // exposed lip stay attached through the tumble. Only the lip catches light.
  const part=new T.Vector3(),turn=new T.Quaternion(),rot=new T.Euler(),point=new T.Vector3();
  function facet(ink,x,y,z,w,h,d){
    part.set(x,y,z).applyQuaternion(turn).add(point);
    box(ink,part.x,part.y,part.z,w,rot.x,rot.y,rot.z,h,d);
  }
  function peel(evt,age,reduced){
    const {kind,x,y,z,size,dx,dy,shear}=evt;
    const frost=kind==='frost'||kind==='shatter',fire=kind==='fire'||kind==='steam';
    const bolt=kind==='lightning',water=kind==='water',heavy=size>=1;
    const plates=reduced?1:heavy?(frost?6:4):size<.5?1:2;
    const chips=reduced?3:heavy?(frost?14:9):size<.5?3:6;
    const motion=reduced?.46:1;
    const light=frost||water?'ice':fire?'red':bolt?'white':'mint';
    for(let i=0;i<plates+chips;i++){
      const seed=seeds[(evt.seed+i)%seeds.length];
      const {q,speed,lift,spin,spin2,v}=seed;
      const plate=i<plates;
      // A small edge lifts first; adjacent flakes follow as the cut opens.
      const t=age-(i===0?0:plate?.016+.041*v:.032+.05*v);
      const life=(plate?.55+.23*q:.29+.23*q)*(reduced?.67:1);
      if(t<0||t>=life)continue;
      const sign=i%2?1:-1;
      const travel=t/(1+2.4*t);
      const speedAlong=(plate?7:12)+speed*(water?13:9);
      const along=sign*(.25+.58*q+speedAlong*travel);
      const across=spin*(.13+travel*(frost?6:water?2.2:4.3));
      const liftY=(fire?4.9:bolt?.3:1.45)+lift*(fire?4:2.3);
      const power=size*motion;
      point.set(x+(dx*along-dy*across+shear*11*travel)*power,
        y+(dy*along+dx*across+liftY*travel-(bolt?20:14)*t*t)*power,
        z+(.08+(2.6+6*lift)*travel)*power);
      const width=(plate?.28+.22*v:.089+.155*v)*size*(1-fade(.56,1,t/life));
      if(width<.01)continue;
      const w=width*(water?1.21:bolt?1.1:1);
      const h=w*(plate?.27+.19*speed:frost?.22:.35),d=h*(.48+.35*lift);
      const roll=t*motion*(plate?5:8);
      rot.set(spin*(.3+roll),spin2*(.2+roll*.7),evt.angle+spin2*(.39+roll));
      if(plate){
        turn.setFromEuler(rot);
        facet('ink',-.09*w,-.32*h,0,.82*w,.36*h,d);
        facet('jade',.04*w,.12*h,0,.78*w,.52*h,d);
        facet('green',.39*w,-.11*h,-.04*d,.22*w,.62*h,.8*d);
        facet(i===0?light:'mint',-.075*w,.45*h,.12*d,.55*w,.14*h,.68*d);
        // One remnant of inlay, on the broken edge of a heavy plate.
        facet(heavy&&i===1?'amber':'green',-.375*w,-.01*h,.04*d,.17*w,.26*h,.7*d);
      }else if(frost){
        turn.setFromEuler(rot);
        facet('green',-.14*w,0,0,.72*w,h,d);
        facet('mint',.36*w,.2*h,0,.28*w,.6*h,.7*d);
        facet(i%4===0?'ice':'jade',-.19*w,-.61*h,0,.38*w,.22*h,.78*d);
      }else{
        const ink=i===plates?light:i%3===0?'jade':i%3===1?'green':'mint';
        box(ink,point.x,point.y,point.z,w,rot.x,rot.y,rot.z,h,d);
      }
    }
  }
  function scatter(evt,reduced){
    const {kind,x,y,z,size,pattern}=evt,age=clock-evt.start;
    if(pattern==='heart')return peel(evt,age,reduced);
    const floor=pattern==='ground',hurt=pattern==='hurt',nick=pattern==='nick';
    const base=floor?(size>=1?22:16):hurt?12:nick?7:17;
    const count=reduced?Math.ceil(base*.36):base,colors=shards[kind];
    // Nearby contacts stay small enough to keep the character readable.
    for(let i=0;i<count;i++){
      const {a,q,speed,lift,spin,spin2,v}=seeds[i];
      const t=age-(i===0?0:(nick?.022:.06)*v);
      const life=nick?.14+.13*q:floor?.46+.47*q:.33+.28*q;
      if(t<0||t>=life)continue;
      const power=size*(reduced?.6:1);
      const radius=(.16+(1.77+4.06*speed)*t/(1+t*.69))*power;
      const px=x+Math.cos(a)*radius,pz=z+Math.sin(a)*radius*(hurt?.66:1);
      const vy=power*(floor?1.95+3.15*lift:1.17+3.6*lift);
      const g=12.5;
      const groundTime=(vy+Math.sqrt(vy*vy+4*g*y))/(2*g);
      const after=t-groundTime;
      const py=.061+(t<=groundTime?y+vy*t-g*t*t:Math.max(0,(.36*(2*g*groundTime-vy)-g*after)*after));
      const s=power*(floor?.042+.10*v*v:.039+.081*v*v)*(1-fade(.55,1,t/life));
      const roll=t*(reduced?2:8);
      box(colors[i%colors.length],px,py,pz,s,spin*(.52+roll),spin2*(.52+roll),spin*roll,s*(floor?.58:.43),s*.64);
    }
  }
  function glowAt(i,p,c,w,alpha,ratio=1){
    const n=i<0?flare:casts[i];
    show(n,p,alpha,c);n.scale.set(w,w*ratio,1);
  }
  const sound=(kind,strength)=>audio?.play?.({kind,strength});
  const tools={box,once,glowAt,burst,sound,project};
  function draw(t,state,sockets,feet,reduced=false,flow){
    if(t<clock||state?.time<lastState)reset();
    clock=t;lastState=state?.time??-1;
    clear();
    storm.draw(state,reduced,box);
    for(const lamp of casts)lamp.visible=false;
    ground.visible=flare.visible=false;
    for(const [id,born] of seen)if(clock-born>2.6)seen.delete(id);
    if(state&&sockets&&!state.finished){
      if(state.phase==='windup'&&state.skill==='seal'){
        const mark=state.circles?.find(m=>m.kind==='seal'&&m.status==='warn');
        if(mark)once('draft/'+mark.key,(state.progress-.41)*state.duration,()=>sound('sealDraft',.82));
      }
      const hit=state.lastBossHit;
      const event=state.wrist;
      // A following stroke in the same simulation tick can overwrite
      // lastBossHit. The jade still has to split exactly once.
      if(event?.stage==='windup')once('jade/'+event.key,event.age,()=>{
        burst('wristBreak',event.point,1.2,'close',event.age);
      });
      // A water/fire series can graze the same flame twice before the
      // final stroke. Only chip a still-present ember on confirmed contact.
      for(const shot of state.arts??[]){
        if(shot.emberKey==null||!shot.hit||!shot.to||!state.fires?.some(f=>f.key===shot.emberKey))continue;
        const age=shot.age-shot.duration;
        once('nick/'+shot.key,age,()=>burst(shot.type,shot.to,.66,'nick',age));
      }
      if(hit&&Number.isFinite(hit.at)){
        const age=state.time-hit.at;
        once('heart/'+state.hitSerial,age,()=>{
          const kind=hit.reaction==='iceBurst'?'shatter':
            shards[hit.reaction]?hit.reaction:shards[hit.kind]?hit.kind:'ward';
          if(hit.atWrist){
            if(kind==='wristBreak'){
              if(event?.stage!=='windup')burst(kind,hit,1.2,'close',age);
              burst(hit.kind==='fire'?'fire':'lightning',hit,.68,'close',age);
            }else burst(kind,hit,hit.finisher?.7:.43,'close',age);
            return;
          }
          if(hit.kind==='ember'){
            // The flame has already been removed. Its frozen contact is
            // also where the returning jade thread starts in updateEcho.
            if(Number.isFinite(hit.x)&&Number.isFinite(hit.y)&&Number.isFinite(hit.z)){
              burst('ember',hit,1.18,'close',age);
            }
            cleave(state,hit,sockets.core,feet,'ember',.77,age);
            return;
          }
          const size=hit.amount>=15?1.12:hit.amount>=9?1:hit.amount<=3?.41:.70;
          cleave(state,hit,sockets.core,feet,kind,size,age);
        });
      }
      drawSpiritCast(state,sockets,feet,reduced,tools);
    }
    for(let i=impulses.length-1;i>=0;i--){
      const evt=impulses[i],age=t-evt.start;
      if(age>1.06){impulses.splice(i,1);continue;}
      scatter(evt,reduced);
      if(evt.pattern==='ground'&&age<.52){
        at.set(evt.x,.066,evt.z);
        show(ground,at,(1-age/.52)**2*(reduced?.22:.73),'#ffa52b');
        ground.scale.setScalar((5+age*12)*evt.size);
      }
    }
    const event=state&&!state.finished?state.wrist:null;
    if(state?.phase&&!state.finished){
      const impacts=state.impacts??[];
      // A crack at the broken cuff remains on the island after the hand lifts.
      const split=event?.stage==='windup'&&event.age<.65;
      fissures.draw(state.time,split?[...impacts,{...event.point,key:event.key+'/cuff',age:event.age,radius:.64}]:impacts,box,reduced);
    }
    wrist.draw(event,reduced);
    if(state?.phase&&!state.finished)stone.draw(state.time,state.impacts??[],event,box,reduced);
    gale.draw(flow,state?.time??t,feet,sockets,box,reduced);
    flush(reduced?0:t);
  }
  return {draw,contact,hurt,reset};
}
