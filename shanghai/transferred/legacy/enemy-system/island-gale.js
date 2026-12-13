import * as T from 'three';
import {sealWeather} from './island-seal-tempest.js';
import {CAVE_LAYOUT} from './memory-cave-layout.mjs';

const ease=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const tau=Math.PI*2;
const {width,depth,center}=CAVE_LAYOUT.boss;
const pulse=(x,start,peak,end)=>ease(start,peak,x)*(1-ease(peak,end,x));

// One clock for the cloud deck, the moving floor shadow, suspended grit
// and the draw-only camera response. Never predict an impact from a timer.
export function attackFlow(s){
  if(!s||s.finished||['forming','dying','dead'].includes(s.phase))return null;
  const seal=sealWeather(s);
  const pillar=s.impacts?.find(m=>m.kind==='pillar'&&m.age>=0&&m.age<.57);
  const mark=s.circles?.find(m=>m.kind==='pillar'&&m.status==='warn');
  const player=s.player??center;
  const source=seal??pillar??mark;
  if(source){
    const age=source.status==='warn'?-1:source.age;
    const contact=age>=0;
    const pull=seal?Math.max(seal.pull,seal.fall):ease(.03,.95,source.progress??0);
    const power=(seal?1:.65)*(contact?1-ease(.045,seal?.98:.56,age):pull);
    return {kind:seal?'seal':'pillar',x:source.x,z:source.z,age,power,
      progress:contact?age:seal?seal.rise+.18*seal.fall:source.progress,
      front:contact?2.2+age*(seal?27:22):source.z-45+49*ease(0,.91,seal?.rise??source.progress??0),
      tone:seal?0:1};
  }
  const c=s.clasp,t=s.bloodTide;
  if(t){
    const impact=t.stage==='impact';
    const age=t.returnImpactAge??-1;
    const power=age>=0?1-ease(0,.8,age):impact?1-ease(.04,1,t.progress):t.stage==='breaking'?.97:
      .42+.55*ease(0,1,t.progress??0)+.025*Math.sin((t.castAge??0)*4);
    return {kind:'tide',x:center.x,z:center.z,power:power*ease(0,.58,t.castAge??0),
      age:-1,progress:t.castAge??0,front:-34+47*ease(0,1.95,t.castAge??0),tone:2};
  }
  if(c){
    const closing=c.stage==='closing';
    const power=closing?(.44+.54*(c.closure??0))*ease(0,.67,c.castAge??0):1-ease(0,.67,c.age??0);
    return {kind:'clasp',x:center.x,z:center.z,power,age:-1,
      progress:c.castAge??0,front:-32+43*ease(0,1.34,c.castAge??0),tone:3};
  }
  const wave=s.surge;
  if(wave&&wave.stage!=='punish'&&wave.point){
    return {kind:'surge',x:wave.point.x,z:wave.point.z,power:.36,age:-1,
      progress:s.time??0,front:player.z-12,tone:1};
  }
  let bead=null,gain=0;
  for(const orb of s.orbs??[]){
    if(orb.stage!=='flying'&&orb.stage!=='ready')continue;
    const power=pulse(-orb.launchIn,-.32,.14,1.45);
    // Follow the leading live projectile through the counter window.
    // A newly launched pearl must not pull the wave back to the caster.
    if(power>0&&(!bead||orb.launchIn<bead.launchIn)){bead=orb;gain=power;}
  }
  if(!bead)return null;
  return {kind:'orb',x:bead.x,z:bead.z,side:bead.index%2?1:-1,
    age:-1,progress:-bead.launchIn,front:bead.z,power:.64*gain,tone:0};
}

// Two independent scale ranges share one immutable ribbon. A quadratic
// centre line spans the full island. The short curls ride just over the
// stone and run past either flank, leaving feet and aim markers readable.
export function createIslandGale(root){
  const geo=new T.PlaneGeometry(1,1,32,2);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i)+.5;
    pos.setXYZ(i,u,pos.getY(i),4*u*(1-u));
  }
  geo.computeVertexNormals();
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{time:{value:0},phase:{value:0},glyph:{value:2},shape:{value:0},
      a:{value:new T.Vector3()},progress:{value:0}}});
  material.userData.effectFamily='seal-storm';
  const wind=new T.InstancedMesh(geo,material,28);
  wind.name='法相 · 卷地长风';wind.count=0;wind.frustumCulled=false;wind.visible=false;
  wind.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(wind);
  const origin=new T.Vector3(),span=new T.Vector3(),height=new T.Vector3(),arc=new T.Vector3();
  const matrix=new T.Matrix4();
  function curl(x,y,z,dx,dy,dz,h,bx,by,bz){
    if(wind.count>=wind.instanceMatrix.count||h<.005)return;
    matrix.makeBasis(span.set(dx,dy,dz),height.set(0,h,0),arc.set(bx,by,bz));
    matrix.setPosition(origin.set(x,y,z));
    wind.setMatrixAt(wind.count++,matrix);
  }
  function clear(){wind.visible=false;wind.count=0;}
  function draw(flow,t,feet,sockets,box,reduced){
    clear();
    if(!flow||reduced||!feet||flow.power<.012)return;
    const {kind,x,z,age,power,progress,front,tone}=flow;
    const hit=age>=0,pearl=kind==='orb',tide=kind==='tide',closing=kind==='clasp';
    const ritual=tide||closing||kind==='surge';
    const u=material.uniforms;
    u.a.value.copy(feet);u.time.value=t;u.phase.value=progress;
    u.shape.value=tone;u.progress.value=hit?1:0;material.opacity=power;
    if(hit){
      // A low, torn lip crosses the player first. Its wake rises only
      // once clear of the dodge lane, and breaks into uneven banks.
      for(let i=0;i<11;i++){
        const a=i*tau/11+.14*Math.sin(i*24),dx=Math.sin(a),dz=Math.cos(a);
        const r=front*(.81+.18*Math.cos(i*5.31)**2),len=r*(.39+.16*Math.sin(i));
        const h=(.73+1.55*Math.sin(i*3.81)**2)*ease(0,.18,age);
        curl(x+dx*r-dz*len,.22,z+dz*r+dx*len,2*dz*len,h*.09,-2*dx*len,
          h*1.39,dx*r*.14,.13+h*.17,dz*r*.14);
      }
    }else{
      for(const side of [-1,1]){
        const hand=side<0?sockets?.right:sockets?.left;
        const farX=hand?.x??side*32,farY=Math.max(6,Math.min(24,hand?.y??12));
        const farZ=hand?.z??-35;
        const lane=ritual?center.x:pearl?(flow.x+feet.x)*.5:x;
        const nearZ=ritual?center.z+17:pearl?Math.max(farZ+9,front+3):z+7;
        const swell=pearl?.48:1;
        // From the actual animated sleeve to the edge of the play space.
        // The bow makes the two streams sweep in opposing directions.
        for(let i=0;i<3;i++){
          const a=progress*(ritual?1.31:3.24)+i*2.61+side*.8;
          const end=lane+side*((ritual?10:5.1)+i*2.24+1.35*Math.sin(a));
          const y=i===2?1.68:.17;
          const baseY=farY*(1-i*.18);
          curl(farX,baseY,farZ,end-farX,y-baseY,nearZ-farZ,
            (i===1?5:2.14)*swell,side*(4.7+4.1*Math.cos(a)),2.8*Math.sin(a)-1.85,1.4);
        }
        // Travelling pressure, not a screen overlay. The first fronts
        // chase the cast along Z. The rites draw laterally across the arena.
        for(let i=0;i<5;i++){
          const seed=i*2.39996+side;
          const cycle=ritual?(progress*.61+i*.382)%1:0;
          const reach=pearl?3.4:ritual?3.8:2.4;
          const off=reach+i*1.48+.72*Math.cos(seed+progress*3);
          const start=lane+side*(off+(ritual?11*(1-cycle):4.7));
          const zz=ritual?center.z-13+i*6.1:front-13-i*1.72;
          const h=(i%2?.77:1.55)*swell*(ritual?Math.sin(Math.PI*cycle):1);
          curl(start,.23,zz,-side*(ritual?8:5.8),.22+.39*Math.sin(seed),19+2.7*Math.sin(i),
            h,side*(2.3+1.6*Math.sin(seed)),.15+.53*Math.cos(seed)**2,-1.2);
        }
      }
    }
    wind.visible=wind.count>0;wind.instanceMatrix.needsUpdate=true;
    if(hit){
      // A travelling uplift, with no collision or additional hazard. Slabs
      // only break the surface once the real impact has crossed that tile.
      for(let row=0;row<4;row++){
        const r=3.4+row*2.74;
        for(let j=0;j<21;j++){
          const a=tau*j/21+row*2.63,seed=Math.sin(j*33.71+row*7.94);
          const dx=Math.cos(a),dz=Math.sin(a),d=r+.54*seed;
          const px=x+d*dx,pz=z+d*dz;
          if(((px-center.x)/(.47*width))**2+((pz-center.z)/(.47*depth))**2>1)continue;
          const local=age-(d-2.2)/(kind==='seal'?27:22);
          if(local<0||local>.46)continue;
          const rise=pulse(local,0,.105,.46)*ease(.85,2.6,Math.hypot(px-feet.x,pz-feet.z))*power;
          const size=.74+.31*seed;
          if(rise<.02)continue;
          box('rift',px,.008,pz,.85*size*rise,0,-a,0,.025,1.38*size*rise);
          box(seed>.22?'ash':'slate',px+rise*dx*.24,(.31*rise-.11)*size,pz+rise*dz*.24,
            size*.71,.17*rise,-a,-rise*(.53+.19*seed),.23*size,1.22*size);
        }
      }
    }
    // Feet are a visibility exclusion only. Debris stays in island space
    // even when the player turns, sprints away or jumps over a wave.
    for(let i=0;i<106;i++){
      const seed=i*2.399963,flank=i%2?1:-1;
      const f=(i*.381966+t*(ritual?.62:.92))%1;
      const rock=Math.sin(i*8.16)**8;
      let px,pz,y,gain;
      if(hit){
        const speed=13+16*Math.cos(seed*4.6)**2;
        const lag=.023+.074*Math.sin(seed*8)**2;
        const a=age-lag;
        if(a<=0)continue;
        const r=2.3+speed*a;
        px=x+Math.sin(seed)*r;pz=z+Math.cos(seed)*r;
        y=a*(4.1+7.3*Math.sin(seed*3)**2-15*a);
        if(y<0)continue;
        gain=power*ease(0,.055,a);
      }else{
        const radius=3.6+9.5*Math.sin(seed)**2;
        px=(ritual?center.x:x)+flank*(radius+2.7*Math.sin(f*3.3+seed));
        pz=ritual?center.z+Math.cos(seed*3)*17:front-13+f*18;
        if(ritual)px+=flank*(1-f)*8;
        gain=power*Math.sin(f*Math.PI);
        y=gain*(.13+2.51*rock);
      }
      if(((px-center.x)/(.49*width))**2+((pz-center.z)/(.49*depth))**2>1)continue;
      const gap=Math.hypot(px-feet.x,pz-feet.z);
      gain*=ease(1.4,3.5,gap);
      const w=(.033+.22*rock)*gain;
      if(w>.011)box(i%13===0?'amber':i%3?'slate':'stone',px,y+.07,pz,w*1.54,
        seed+t*4,seed*3+f,seed+age*7,w*.61,w);
    }
  }
  return {draw,clear};
}
