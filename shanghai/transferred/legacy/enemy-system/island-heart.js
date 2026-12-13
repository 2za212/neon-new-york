import * as T from 'three';
import {createDamageReadout,createImpactWake,impactRank} from './island-damage.js';

// Travel and contact are sampled from the fight clock. Never start FX from a
// key press: a stagger before release must leave nothing in the air.
const clamp=u=>Math.max(0,Math.min(1,u));
const color={frost:'#3acfff',lightning:'#71a6ff',water:'#36f6ff',fire:'#ff6523',rift:'#ffa879',qi:'#dfa450'};
const v=()=>new T.Vector3();
const up=new T.Vector3(0,1,0);
const breastplateDepth=3.43;
function crystal(){
  // Five interlocked voxel courses form one ice point. The facets remain
  // readable from the chase camera just before it fractures at the heart.
  const g=new T.BoxGeometry(),p=g.attributes.position,n=g.attributes.normal;
  const pos=[],rgb=[],idx=[];
  const blocks=[
    [0,0,-.13,.66,.56,.27,'#237ac3'],[0,0,.07,1.12,.74,.18,'#36b5f5'],
    [0,0,.225,.88,.66,.15,'#57dfff'],[0,0,.36,.53,.48,.13,'#9af4ff'],
    [0,0,.514,.29,.29,.19,'#f1ffff'],[-.53,.085,-.08,.44,.42,.155,'#187ae3'],
    [.51,-.055,-.09,.39,.46,.17,'#a0ffff'],[.06,.365,.018,.32,.33,.24,'#99fcff'],
    [-.12,-.37,-.014,.34,.28,.23,'#177bc4'],
  ];
  for(const [x,y,z,w,h,d,ink] of blocks){
    const base=pos.length/3,c=new T.Color(ink);
    for(let i=0;i<p.count;i++){
      pos.push(p.getX(i)*w+x,p.getY(i)*h+y,p.getZ(i)*d+z);
      const l=.82+.41*n.getY(i)-.29*n.getX(i)-.13*n.getZ(i);
      rgb.push(c.r*l,c.g*l,c.b*l);
    }
    for(const i of g.index.array)idx.push(base+i);
  }
  g.dispose();
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  result.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  result.setIndex(idx);result.computeVertexNormals();
  return result;
}

// Fold each light sheet backwards at its tips. The surface is open and
// carries only UVs and normals. Its edge, colour and falloff live in WGSL.
function lightSheet(kind,shape,palette){
  const cut=shape==='cut',trail=shape==='trail';
  const geometry=trail?new T.PlaneGeometry(2,1,2,24):new T.PlaneGeometry(2,cut?.62:1.12,24,2);
  const pos=geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i);
    if(trail){
      // Length, sag and width are transformed separately for each swing.
      const f=.5-y;
      const width=.023+Math.sin(Math.PI*f)**.62*(1.34-.91*f);
      pos.setXYZ(i,x*width,f,4*f*(1-f));
    }else pos.setZ(i,cut?0:-.41*x*x-.19*Math.abs(y));
  }
  geometry.computeVertexNormals();
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{time:{value:0},tint:{value:new T.Color(palette[3])},
      deep:{value:new T.Color(palette[2])},glyph:{value:trail?2:cut?1:0},shape:{value:kind==='fire'?1:kind==='water'?-1:0}},
  });
  material.userData.effectFamily='spirit-edge';
  return {geometry,material};
}

// Preserve the original compressed knuckles for a charged punch.
function fistGeometry(palette){
  const cube=new T.BoxGeometry(),position=cube.attributes.position,normal=cube.attributes.normal;
  const xyz=[],rgb=[],indices=[],colors=palette.map(hex=>new T.Color(hex));
  function cell(x,y,z,w,h,d,level){
    const base=xyz.length/3,c=colors[level];
    for(let i=0;i<position.count;i++){
      xyz.push(x+position.getX(i)*w,y+position.getY(i)*h,z+position.getZ(i)*d);
      const light=.82+.26*normal.getY(i)-.22*normal.getX(i)-.10*normal.getZ(i);
      rgb.push(c.r*light,c.g*light,c.b*light);
    }
    for(const i of cube.index.array)indices.push(i+base);
  }
  cell(0,0,0,.82,.82,.84,2);
  cell(0,0,-.46,.48,.48,.16,4);
  for(const dir of [-1,1]){
    cell(dir*.55,0,-.25,.24,.54,.86,3);
    cell(0,dir*.55,-.25,.54,.24,.86,3);
    cell(dir*.53,0,-1,.17,.27,.85,1);
    cell(0,dir*.53,-1,.27,.17,.85,1);
  }
  cube.dispose();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

function bladePools(root){
  const pools={},all=[];
  const palettes={
    water:['#0c3048','#0d526d','#139da3','#62e4d4','#cfefce'],
    fire:['#501826','#8c2616','#d44717','#ff962b','#ffdb73'],
    qi:['#523120','#8c5e23','#c18b43','#f5ca6d','#ffe3a2'],
  };
  const names={water:'水剑气',fire:'火剑气',qi:'罡气'};
  for(const [kind,palette] of Object.entries(palettes)){
    const shapes=kind==='qi'?['blade','cut','fist']:['blade','trail','cut'];
    for(const shape of shapes){
      const {geometry,material}=shape==='fist'?
        {geometry:fistGeometry(palette),material:new T.MeshBasicMaterial({vertexColors:true})}:
        lightSheet(kind,shape,palette);
      const node=new T.InstancedMesh(geometry,material,12);
      node.name=names[kind]+' · '+({blade:'离锋弧光',trail:'行气',cut:'心口切痕',fist:'拳罡'})[shape];
      node.frustumCulled=false;node.count=0;node.visible=false;
      // Immutable topology. The clock is shared across all active cuts.
      node.userData.nativeKeepGeometry=true;
      node.instanceMatrix.setUsage(T.DynamicDrawUsage);
      pools[kind+shape]=node;all.push(node);root.add(node);
    }
  }
  const basis=new T.Matrix4(),scale=v();
  return {
    clear(){for(const node of all)node.count=0;},
    add(kind,shape,at,x,y,z,width,height,depth){
      const mesh=pools[kind+shape];
      if(!mesh||mesh.count>=mesh.instanceMatrix.count||width<=.001)return;
      basis.makeBasis(x,y,z).scale(scale.set(width,height,depth)).setPosition(at);
      mesh.setMatrixAt(mesh.count++,basis);
    },
    flush(clock){for(const node of all){
      node.visible=node.count>0;
      if(node.visible&&node.material.isShaderMaterial)node.material.uniforms.time.value=clock;
      if(node.visible)node.instanceMatrix.needsUpdate=true;
    }},
  };
}
export function heartTrails(root,{streaks,glow,show,paint}){
  const ice=new T.InstancedMesh(crystal(),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),7);
  ice.name='破冰 · 凝锋';ice.frustumCulled=false;
  ice.userData.nativeKeepGeometry=true;
  root.add(ice);
  const tmp=new T.Object3D();
  const lines=streaks(root,780,'贯心 · 锋芒'),blue=streaks(root,800,'贯心 · 青痕');
  const fire=streaks(root,460,'贯心 · 赤痕'),glint=streaks(root,350,'贯心 · 碎玉');
  const haze=streaks(root,480,'贯心 · 流光');
  const steel=streaks(root,184,'折界 · 斩痕');
  const sign=streaks(root,154,'灵台 · 灵痕');
  const opening=streaks(root,114,'灵台 · 破绽');
  const lamps=Array.from({length:8},()=>glow('离锋',color.frost,4,4));
  const spark=glow('灵台 · 闪',color.lightning,10,10);
  const glimmer=glow('灵台 · 一线天','#fff6d5',26,.64);
  const damage=createDamageReadout({glow,show,paint});
  const split=createImpactWake(root,streaks);
  const from=v(),to=v(),side=v(),p=v(),q=v(),a=v(),b=v(),d=v(),e=v(),f=v(),s=v(),k=v();
  const mix=(tip,u,offset,h)=>tip.lerpVectors(from,to,u).addScaledVector(side,offset).addScaledVector(up,h);
  let n=0;
  const shine=(at,w,h,gain,ink)=>{
    if(n>=lamps.length)return;
    const l=lamps[n++];show(l,at,gain,ink);l.scale.set(w,h,1);
  };
  function frost(u,age,decay,reduced,unit){
    // The outer shards break from the palm, fan out and fold into one point.
    for(let i=-2;i<=2;i++){
      const path=(out,t)=>{
        const spread=Math.sin(Math.PI*t),twist=.67*Math.sin(3.8*t)*(unit===1?1:spread);
        return mix(out,t,(i*3.24*spread+twist)*unit,(spread*((2-Math.abs(i))*2.55-.67*i+.56)+twist)*unit);
      };
      const at=clamp((u-.055*Math.abs(i))/(1-.055*Math.abs(i)));
      path(p,at);
      const width=(.36+1.14*at)*(i===0?1.48:.95)*decay*unit;
      if(at<1&&at>0){
        path(q,Math.min(1,at+.02));
        tmp.position.copy(p);tmp.lookAt(q);tmp.rotateZ(.56*i+age*3);
        tmp.scale.set(width,width,(1.93+at*6.34)*(i===0?1.48:.93)*unit);
        tmp.updateMatrix();ice.setMatrixAt(ice.count++,tmp.matrix);
        shine(p,width*4.6,width*4.6,.46,'#2488ff');
      }
      const steps=reduced?10:25;
      for(let j=0;j<steps;j++){
        const t=at*(1-(j+1)/steps),r=(1-j/steps)**1.53;
        path(q,t);
        const w=r*width;
        lines.add(p,q,w*.112);blue.add(p,q,w*.297);haze.add(p,q,w*.74);
        if(!reduced){
          const phase=i*3.8+t*24;
          d.copy(p).addScaledVector(side,width*.43*Math.cos(phase));
          d.y+=width*.39*Math.sin(phase);
          e.copy(q).addScaledVector(side,width*.43*Math.cos(phase-.77*at));
          e.y+=width*.39*Math.sin(phase-.77*at);
          blue.add(d,e,w*.054);
        }
        if(j%2===0&&!reduced){
          d.copy(p).addScaledVector(side,width*Math.sin(i*7+j*23)*.76);
          d.y+=width*Math.cos(j*15+i);
          e.copy(d).addScaledVector(up,.28*r*unit);blue.add(d,e,w*.096);
        }
        p.copy(q);
      }
    }
  }
  function lightning(u,age,decay,reduced,storm,unit){
    const t=age<.208||reduced?1:2,force=unit*decay*(reduced?.56:1);
    const crack=(start,end,bend,height,thickness,steps)=>{
      a.copy(start);
      for(let i=1;i<=steps;i++){
        // A few long changes in direction carry most of the stroke. Short
        // leaders split from a bend and taper before reaching the socket.
        const x=i/steps,wave=Math.sin(x*Math.PI);
        const noise=Math.sin(i*43.3+t*63+bend)*Math.cos(i*2.41);
        const bendA=Math.sin(x*12.7+t+bend),bendB=Math.sin(x*22.6-t+height);
        b.lerpVectors(start,end,x).addScaledVector(side,unit*wave*(bend+.68*noise+1.87*bendA+.54*bendB));
        b.y+=unit*wave*(height+.46*Math.sin(4.67*i+t)+1.71*bendB+.52*noise);
        const w=(.18+.68*x)*force*thickness*(.83+.25*noise+.16*bendA);
        lines.add(a,b,w);blue.add(a,b,w*1.87);haze.add(a,b,w*4.91);
        if(i%7===3&&!reduced){
          d.copy(b);
          const dir=bendA<0?-1:1;
          for(let j=0;j<8;j++){
            e.copy(d).addScaledVector(side,unit*(.61*Math.sin(i*57+j*11)+dir*(.84-.048*j)));
            e.z+=unit*.42*Math.cos(i*7+j);e.y-=unit*(.35+.58*Math.sin(7.9*j+i));
            const twig=w*(1-j/8)*.62;
            blue.add(d,e,twig*1.3);lines.add(d,e,twig*.65);d.copy(e);
          }
        }
        a.copy(b);
      }
    };
    mix(p,u,0,0);
    crack(from,p,-3.6,3,.29,39);
    if(u===1){
      q.copy(to).addScaledVector(side,16*unit);q.y+=41*unit;q.z-=2*unit;
      crack(q,to,4.1,-1,.55,39);
      if(storm){
        for(const sign of [-1,1]){
          q.copy(to).addScaledVector(side,sign*8);q.y+=34;
          f.copy(to).addScaledVector(side,sign*2.6);f.y+=1;
          crack(q,f,sign*4,2,.31,32);
        }
      }
      if(!reduced){
        q.copy(to).addScaledVector(side,-19.5*unit);q.y+=31*unit;
        crack(q,to,-2,2,.26,28);
      }
    }
    shine(p,14*unit,14*unit,force*.65/unit,'#528aff');
  }
  const blades=bladePools(root),edge=v(),face=v(),release=v(),basisUp=v(),orientation=new T.Quaternion();
  function bladeAxes(shot,fist=false){
    // Project the authored sword span onto the plane normal to the real
    // hand-to-heart flight. In a thrust, use the sweep's departure instead.
    basisUp.crossVectors(side,s).normalize();
    if(shot.orientation){
      orientation.copy(shot.orientation).normalize();
      edge.set(1,0,0).applyQuaternion(orientation);
      release.set(0,0,1).applyQuaternion(orientation);
      if(Math.abs(edge.dot(s))>.977)edge.copy(release);
    }else{
      edge.copy(side).addScaledVector(basisUp,fist?1:shot.type==='fire'?-.63:.63);
      release.copy(edge);
    }
    edge.addScaledVector(s,-edge.dot(s));
    if(edge.lengthSq()<1e-5)edge.copy(side);
    edge.normalize();
    face.crossVectors(s,edge).normalize();
    return release.dot(face)<0?-1:1;
  }
  const bend=v(),tail=v(),stroke=v();
  function slash(shot,u,reduced){
    const {type,finisher}=shot,hot=type==='fire',qi=type==='qi';
    const fist=qi&&shot.skill==='charged-punch',strong=finisher&&!qi;
    const wake=hot?fire:qi?steel:blue;
    const size=qi?.69:strong?1.44:.88;
    const unit=shot.to?.115:1;
    const motion=bladeAxes(shot,fist);
    const length=from.distanceTo(to);
    const ranged=!qi&&!shot.to;
    // The departing sword plane sets the side of the sweep. Short casts
    // stay close to the original wrist target, without a long return arc.
    bend.copy(face).multiplyScalar(motion*(fist?.13:shot.to?.29:qi?1.05:hot?2.61:3.32))
      .addScaledVector(basisUp,qi?.2:shot.to?.26:hot?.76:1.11);
    if(ranged){
      // Let the cut turn into the flight. The hand's departure decides
      // which side of the actor the stroke crosses before converging.
      const outside=release.dot(side)+motion*.68*face.dot(side);
      const sweep=outside<0?-1:1;
      const pitch=edge.dot(basisUp);
      bend.copy(side).multiplyScalar(sweep*(strong?2.37:hot?3.06:3.93))
        .addScaledVector(basisUp,(hot?-.62:.63)+pitch*1.12);
      bend.multiplyScalar(Math.min(1,length/44)*(reduced?.54:1));
      // Keep thickness when the blade is edge-on to the chase camera.
      stroke.copy(side).addScaledVector(basisUp,-sweep*(.6+.22*pitch)).normalize();
    }
    const path=(out,t)=>out.lerpVectors(from,to,t).addScaledVector(bend,4*t*(1-t));
    const extent=t=>shot.to?(.48+Math.min(.23,length*.035)*t)*size:
      ranged?size*(.88+Math.min(1.56,length*.032)*Math.sin(Math.PI*t)):
        (.87+Math.min(5.2,length*.074)*t)*size;
    const since=shot.age-shot.duration;
    if(ranged&&since<.115&&length>.01){
      // For a quadratic path the midpoint offset from a chord is exactly
      // bend * lag². Retract the tail to the registered hit over 115 ms.
      const lag=Math.min(u,(reduced?.27:hot?.57:.69)*(1-clamp(since/.115)));
      if(lag>.005){
        path(p,u);
        path(tail,u-lag).sub(p);
        const w=extent(u-lag*.29)*Math.min(1,lag*5)*(hot?.83:1);
        blades.add(type,'trail',p,stroke,tail,bend,w,1,lag*lag);
      }
    }
    if(!shot.hit){
      const span=extent(u);
      path(p,u);
      const shape=fist?'fist':'blade';
      const flare=ranged?size*(.16+1.08*(1-T.MathUtils.smoothstep(u,.035,.28))):span;
      blades.add(type,shape,p,edge,face,s,flare,ranged?flare*.43:flare,flare);
      // A single arc belongs to each release. Draw a few tapered streamers
      // along the real path instead of copying the entire head behind it.
      if(!reduced&&!ranged){
        const count=fist?5:strong?6:3;
        for(let j=0;j<count;j++){
          const x=.74*Math.sin(j*2.4+.32);
          const lag=Math.min(u,.055+.096*Math.cos(j*7.18)**2);
          const steps=fist?1:5;
          for(let i=0;i<=steps;i++){
            const f=i/steps,t=u-lag*f,r=extent(t);
            path(b,t).addScaledVector(edge,x*r*(1-.53*f))
              .addScaledVector(face,motion*r*((.22-.37*x*x)*(1-f)-.16*f+.08*Math.sin(4*f+j)))
              .addScaledVector(s,-r*(.41*x*x+.04));
            if(i)wake.add(a,b,span*(strong?.012:.009)*(1.1-f));
            a.copy(b);
          }
        }
      }
      shine(p,span*1.93,span*1.09,reduced?.036:strong?.26:ranged?.19:.104,color[type]);
      return;
    }
    // Hold cut marks on the moving breastplate. Only the registered hit
    // can leave a scar, even if a preview clock samples progress = 1 early.
    const life=strong?.31:qi?.24:.17;
    const fade=1-T.MathUtils.smoothstep(since,life*.29,life);
    if(fade<=0)return;
    const snap=clamp(since/.064);
    const r=(strong?9.5:qi?4.1:4.8)*(.66+.34*snap)*Math.sqrt(fade)*unit;
    p.copy(to).addScaledVector(s,shot.to?-.048:-2.27);
    if(shot.to)p.y+=.065;
    if(fist){
      blades.add(type,'fist',p,edge,face,s,r*.67,r*.67,r*.24);
    }else{
      blades.add(type,'cut',p,edge,face,s,r,r*fade,1);
      if(strong){
        q.copy(p).addScaledVector(face,-.13*r);
        blades.add(type,'cut',q,edge,face,s,r*.57,r*.23*fade,1);
      }
    }
    for(const sign of [-1,1]){
      a.copy(p).addScaledVector(edge,r*.23*sign).addScaledVector(s,-.18*unit);
      b.copy(a).addScaledVector(edge,r*sign*(strong?1.18:.74));
      if(!ranged)wake.add(a,b,(strong?.24:.098)*fade*unit);
      if(strong&&!reduced&&!ranged){
        for(let i=0;i<5;i++){
          d.copy(b).addScaledVector(edge,(i-2)*r*.13).addScaledVector(face,Math.sin(i*23)*r*.18);
          e.copy(d).lerp(a,.14+.07*(i%3));
          wake.add(d,e,.133*fade*unit);
        }
      }
    }
  }
  // The chasing art has a single blade, thin at release and broad at the
  // far end. Its second edge tears open *only* after the hit was confirmed.
  function rift(shot,u,fade,reduced){
    const t=u*u;
    mix(p,t,-1.24*Math.sin(Math.PI*t),1.66*Math.sin(Math.PI*t));
    const span=(.62+11.2*t)*Math.sqrt(fade);
    const cuts=shot.hit?2:1;
    for(let j=0;j<cuts;j++){
      const sign=j?-1:1,r=span*(j?.77:1);
      const curve=(dest,x,back)=>dest.copy(p)
        .addScaledVector(side,(.81*x+.13*x*x)*r)
        .addScaledVector(up,sign*(.58*x-.13*x*x)*r)
        .addScaledVector(s,-r*(.35*x*x+back));
      for(let i=0;i<22;i++){
        const x=i/11-1,weight=1-x*x;
        curve(a,x,0);curve(b,x+1/11,0);
        lines.add(a,b,r*.024*weight);
        steel.add(a,b,r*.051*weight);
        if(reduced)continue;
        curve(d,x,.076*weight);curve(e,x+1/11,.073*weight);
        steel.add(d,e,r*.014*weight);
        if(i%2===0){
          e.copy(a).addScaledVector(s,-r*(.13+.49*weight));
          steel.add(a,e,r*.013*weight);
        }
      }
    }
    if(!shot.hit){
      mix(b,Math.max(0,t-.61),0,0);
      steel.add(b,p,.087);lines.add(b,p,.038);
      shine(p,span*.88,span,.19,color.rift);
    }
  }
  function riteShot(shot,reduced){
    const tide=!!shot.tideReturn,ember=shot.emberKey!=null,u=shot.progress;
    const age=Math.max(0,shot.age-shot.duration);
    const gain=1-clamp(age/(tide?.29:.116));
    if(gain<=0)return;
    const reach=from.distanceTo(to);
    const rise=tide?Math.min(4.1,reach*.064):Math.min(.84,reach*.081);
    const trajectory=(v,t)=>mix(v,t,0,Math.sin(Math.PI*t)*rise);
    const width=(tide?.37+2.43*u:ember?(.32+.21*u)*(shot.finisher?1.26:1):.147+.14*u)*gain;
    const wake=ember?(shot.type==='fire'?fire:blue):steel;
    const ink=ember?color[shot.type]:'#ffd668';
    const blade=shot.type==='water'||shot.type==='fire';
    if(blade)bladeAxes(shot);
    trajectory(p,u);
    if(!shot.hit){
      // Keep the equipped form at the head of the gold return. The target
      // for a link is the chosen spark itself, including while it is moving.
      if(blade){
        blades.add(shot.type,'blade',p,edge,face,s,width,width,width);
      }else if(ice.count<ice.instanceMatrix.count){
        tmp.position.copy(p);trajectory(q,Math.min(1,u+.03));tmp.lookAt(q);
        tmp.scale.set(width*.78,width*.78,width*2.6);
        tmp.updateMatrix();ice.setMatrixAt(ice.count++,tmp.matrix);
      }
      shine(p,width*3.1,width*2.1,reduced?.12:.35,ink);
    }else if(!tide){
      shine(to,width*3.4,width*2.5,gain*(reduced?.14:.47),ink);
    }
    // A narrow trail traverses the actual path. Stop at the contact instead
    // of repurposing the wrist cut or creating a second chest impact.
    const steps=reduced?6:ember?10:16;
    const tail=tide?.72:.59;
    const length=Math.min(u,tail*gain);
    for(let j=0;j<steps;j++){
      const f=j/steps,t=u-length*(j+1)/steps;
      trajectory(q,t);
      const w=width*(1-f)**1.23;
      wake.add(p,q,w*(tide?.118:ember?.14:.26));
      if(!reduced){
        const curve=Math.sin((u-t)*Math.PI/tail);
        const axis=blade?edge:side;
        for(const sideSign of [-1,1]){
          a.copy(p).addScaledVector(axis,sideSign*w*(.38+.45*curve));
          b.copy(q).addScaledVector(axis,sideSign*w*(.34+.43*curve));
          (ember?wake:opening).add(a,b,w*(ember?.055:.087));
        }
      }
      p.copy(q);
    }
  }
  function heartState(state,sockets,reduced){
    const mark=state.comboMark,breach=state.opening;
    const hit=state.lastBossHit,age=hit?state.time-hit.at:Infinity;
    const steam=hit?.reaction==='steam'&&age<.49;
    const shatter=hit?.reaction==='shatter'&&age<.42;
    const charge=mark||shatter||steam;
    const mist=mark?.kind==='water'||steam;
    const clock=reduced?0:state.time;
    p.copy(sockets.core);p.z+=3.8;
    if(charge){
      // A frost crack branches along the breastplate. The water sigil runs
      // in two narrow curling bands. Each dissolves with its combat timer.
      const gain=mark?clamp(mark.remaining/.38):clamp(1-age/(steam?.49:.42));
      const spread=mark?1:1+age*(reduced?.86:2.88);
      sign.begin(mist?'#3ecfc4':'#8cd8ff',1.82);
      if(mist){
        for(const side of [-1,1]){
          for(let j=0;j<=26;j++){
            const t=j/26,angle=t*3.5-clock*1.63;
            const r=(2.7+2.7*t)*spread;
            a.set(side*r*Math.cos(angle),side*r*.74*Math.sin(angle)+(steam?age*11:0),.3).add(p);
            if(j>0)sign.add(a,b,.24*Math.sin(Math.PI*t)*gain);
            b.copy(a);
          }
        }
      }else{
        for(let i=0;i<5;i++){
          const angle=i*2.4+.64,cs=Math.cos(angle),sn=Math.sin(angle);
          a.copy(p).addScaledVector(d.set(cs,sn,0),2.08*spread);
          for(let j=1;j<=5;j++){
            const r=(2.17+j*(.67+.31*Math.sin(i*41)**2))*spread;
            const x=Math.sin(j*11+i*9)*.48;
            b.set(cs*r-sn*x,sn*r+cs*x,.16*j).add(p);
            sign.add(a,b,(.32-.04*j)*gain);
            if(j===3){
              e.copy(b).addScaledVector(d,1.1);e.x+=sn;e.y-=cs;
              sign.add(b,e,.097*gain);
            }
            a.copy(b);
          }
        }
      }
    }
    if(!breach||state.phase!=='exposed')return;
    // Two broken guard plates pull away. Their open edges point inward,
    // closing them spends the window without a second circular reticle.
    const open=clamp((breach.duration-breach.remaining)/.19)*clamp(breach.remaining/.24);
    const gap=breach.spent?.64:1.55;
    for(const side of [-1,1]){
      const extent=gap*open;
      const width=open*(breach.spent?.075:.184);
      a.set(side*(2.26+extent),5.56+side*.62,-.38).add(p);
      b.set(side*(4.58+extent),2.84+side*.62,-.16).add(p);
      opening.add(a,b,width*.65);
      d.set(side*(4.58+extent),.94+side*.62,-.16).add(p);
      opening.add(b,d,width);
      e.set(side*(3.9+extent),1.75+side*.62,-.11).add(p);
      opening.add(d,e,width*.71);
      a.set(side*(4.58+extent),-.39+side*.62,-.16).add(p);
      b.set(side*(4.58+extent),-2.31+side*.62,-.14).add(p);
      opening.add(a,b,width);
      d.set(side*(1.57+extent),-5.33+side*.62,-.19).add(p);
      opening.add(b,d,width*.63);
    }
  }
  function impact(state,sockets,reduced){
    const hit=state.lastBossHit;
    if(!hit){split.reset();return;}
    const age=state.time-hit.at;
    if(age<0||age>1.05){split.reset();return;}
    const blade=hit.kind==='water'||hit.kind==='fire';
    const finisher=blade&&(hit.finisher||state.arts?.some(shot=>shot.key===hit.key&&shot.finisher&&shot.hit));
    const accent=finisher||!!hit.reaction||hit.kind==='orb'||hit.amount>=24;
    const ink=hit.reaction==='tideReturn'||hit.reaction==='sparkBreak'?'#ffd986':hit.kind==='spark'?'#ff75a3':hit.reaction==='wristBreak'?'#ffc86c':hit.reaction==='steam'?'#ffc589':hit.reaction==='shatter'?'#d9fdff':color[hit.kind]??'#ffca62';
    const rank=impactRank(hit);
    const size=rank===3?1.45:accent?1.12:blade?.55:hit.amount>=9?.87:.55;
    const u=clamp(age/.54),gain=(1-u)**1.6*size;
    const unit=hit.atWrist?.117:1;
    if(hit.atWrist)to.copy(hit);
    else{to.copy(sockets.core);to.z+=breastplateDepth;}
    const shot=state.arts?.find(item=>item.key===hit.key);
    let slope=hit.kind==='fire'?-.65:hit.kind==='lightning'?-1.34:hit.reaction==='tideReturn'?.21:.54;
    if(shot?.orientation){
      k.set(1,0,0).applyQuaternion(orientation.copy(shot.orientation).normalize());
      if(k.x*k.x+k.y*k.y>.05)slope=Math.atan2(k.y,k.x);
    }
    split.draw(state,to,slope,ink,reduced);
    glint.begin(ink,accent?2.25:1.64);
    if(u<1){
      show(spark,to,gain*(reduced?.13:rank===3?.48:.36),ink);
      spark.scale.setScalar((rank===3?13+u*6:8+u*4)*unit);
      if(!blade)show(glimmer,to,gain*(reduced?.13:accent?.56:.21),'#fff9de');
      glimmer.scale.set(16*size*unit,.76*gain*unit,1);
      const radius=size*(2+10*Math.sqrt(u))*unit*(reduced?.61:1);
      const count=reduced?3:accent?9:blade?3:5;
      for(let i=0;i<count;i++){
        const angle=slope+(i%3===1?Math.PI:0)+.42*Math.sin(i*4.15+hit.at);
        const span=(.54+.65*Math.sin(61.74*i+hit.at)**2)*radius;
        k.set(Math.cos(angle),Math.sin(angle),.31+.19*Math.cos(i*3.42));
        a.copy(to).addScaledVector(k,span);
        a.y-=u*u*4*unit;
        b.copy(a).addScaledVector(k,-(.14+.31*Math.sin(i)**2)*span*(1-u));
        b.y+=u*u*.58*unit;
        glint.add(a,b,(.072+.071*Math.cos(i*11)**4)*gain*unit);
      }
    }
    damage.draw(state,hit,to,age,reduced);
  }
  function draw(state,sockets,reduced){
    n=0;ice.count=0;blades.clear();spark.visible=glimmer.visible=false;damage.hide();
    for(const lamp of lamps)lamp.visible=false;
    lines.begin('#defaff',2.45);blue.begin('#308bd1',1.94);fire.begin('#fe6423',1.76);
    steel.begin('#ff9545',2.92);opening.begin('#f7bf56',1.92);sign.begin('#8cd8ff');
    haze.begin('#327dff',.32);glint.begin('#ffe9a9');
    if(state&&sockets&&!state.finished){
      for(const shot of state.arts??[]){
        const fade=clamp(1-(shot.age-shot.duration)/(shot.type==='rift'?.35:shot.type==='lightning'?.31:.51));
        if(fade<=0)continue;
        // The simulation snapshots the actual ritual target, even after
        // it vanishes. A missing local target must never fall back to the boss.
        const local=shot.sparkKey!=null||shot.emberKey!=null;
        if(local&&!shot.to)continue;
        from.copy(shot.from);
        if(shot.to&&!shot.tideReturn)to.copy(shot.to);
        else{to.copy(sockets.core);to.z+=shot.tideReturn?breastplateDepth:1.76;}
        s.subVectors(to,from).normalize();
        if(!s.lengthSq())s.set(0,0,-1);
        side.crossVectors(s,up).normalize();
        if(!side.lengthSq())side.set(1,0,0);
        if(local||shot.tideReturn){
          riteShot(shot,reduced);
          continue;
        }
        const unit=shot.to?.107:1;
        if(shot.type==='frost')frost(shot.progress,shot.age,fade,reduced,unit);
        else if(shot.type==='lightning')lightning(shot.progress,shot.age,fade,reduced,shot.skill==='thunder',unit);
        else if(shot.type==='rift')rift(shot,shot.progress,fade,reduced);
        else slash(shot,shot.progress,reduced);
      }
      heartState(state,sockets,reduced);
      impact(state,sockets,reduced);
    }else reset();
    ice.visible=ice.count>0;if(ice.visible)ice.instanceMatrix.needsUpdate=true;
    blades.flush(reduced?0:state?.time??0);lines.end();blue.end();fire.end();glint.end();haze.end();
    steel.end();opening.end();sign.end();
  }
  function reset(){damage.reset();split.reset();}
  return {draw,reset,frame:damage.frame,dispose:damage.dispose};
}
