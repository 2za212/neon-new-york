import {Matrix4,Vector3} from 'three';
import type {LegacyMaterial,LegacyNode} from './bridge.ts';
import {floats,lane,type GeometryLike,type AttributeLike} from './bridge-geometry.ts';

export type TransferredVertexFamily='identity'|'native-skin'|'bridge-owned'|'elemental-wave'|'sword-trail'|'cave-shaft'|'cave-mist'|
 'pressure-stream'|'pressure-deck'|'palm-shell'|'palm-sheet'|'readable-surge'|'thunder-spread'|'spirit-current'|'spirit-flame'|
 'spirit-ring'|'avatar-currents'|'avatar-veil'|'avatar-mist-banks'|'rite-corona'|'rite-splash'|'rite-hand-dust'|'rite-clasp-blast'|
 'rite-tide'|'rite-tide-spray'|'rite-ward-fragments'|'rite-lightning'|'rift-cinders'|'sky';
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const fract=(v:number)=>v-Math.floor(v),mod=(v:number,d:number)=>v-d*Math.floor(v/d);
const smooth=(a:number,b:number,v:number)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const attr=(array:Float32Array,itemSize:number):AttributeLike=>({array,itemSize,count:array.length/itemSize});

/** Matches authored vertex contracts, never the fragment's visual similarity. */
export function classifyTransferredVertex(material:LegacyMaterial):TransferredVertexFamily {
 const v=material.vertexShader??'';
 if(!material.isShaderMaterial)return 'identity';
 if(v.includes('<skinning_vertex>'))return 'native-skin';
 if(v.includes('floorPoint')&&v.includes('dimensions')||v.includes('attribute vec3 heading')||v.includes('attribute vec4 fieldData'))return 'bridge-owned';
 if(v.includes('remainingRange')&&v.includes('flightDirection'))return 'elemental-wave';
 if(v.includes('vFade=fade'))return 'sword-trail';
 if(v.includes('beamWidth')&&v.includes('mix(b,a,uv.y)'))return 'cave-shaft';
 if(v.includes('planeGap')&&v.includes('distances'))return 'cave-mist';
 if(v.includes('coreRadius')&&v.includes('skew'))return 'readable-surge';
 if(v.includes('float gain=(.104'))return 'pressure-stream';
 if(v.includes('v*(.19+1.16*s)'))return 'pressure-deck';
 if(v.includes('float breath=.62'))return 'palm-shell';
 if(v.includes('phase+.095'))return 'palm-sheet';
 if(v.includes('position+normal*spread'))return 'thunder-spread';
 if(v.includes('float u=position.x,side=position.y,k=position.z'))return 'spirit-current';
 if(v.includes('taper=1.-.69*h'))return 'spirit-flame';
 if(v.includes('radius=max(.001,r-d*max(.65,width*2.4))'))return 'spirit-ring';
 if(v.includes('sourceY=mix(-7.'))return 'avatar-currents';
 if(v.includes('sideSign')&&v.includes('radius=mix(5.'))return 'avatar-veil';
 if(v.includes('attribute vec4 origin;attribute vec3 cloud'))return 'avatar-mist-banks';
 if(v.includes('r=.11+.38*sin(y*3.14159)'))return 'rite-corona';
 if(v.includes('float za=2.*seed.y-1.'))return 'rite-splash';
 if(v.includes('noiseSeed')&&v.includes('breakup'))return 'rite-hand-dust';
 if(v.includes('outward=(1.-exp(-age*5.))'))return 'rite-clasp-blast';
 if(v.includes('vec3 wall(float a,float u)'))return v.includes('attribute vec4 seed')?'rite-tide-spray':'rite-tide';
 if(v.includes('scatter=smoothstep(.32,.95,p)'))return 'rite-ward-fragments';
 if(v.includes('widthSide')&&v.includes('crossLine'))return 'rite-lightning';
 if(v.includes('span=vec3(42.,19.,42.)'))return 'rift-cinders';
 if(v.includes('cameraPosition+vRay'))return 'sky';
 // These contracts only pass position/UV/normal/world varyings to a fragment.
 // Unknown actual position assignments fail instead of silently flattening an effect.
 const positionInputs=[...v.matchAll(/vec4\(\s*([A-Za-z_]\w*)\s*,\s*1(?:\.0*)?\s*\)/g)].map(m=>m[1]);
 const writes=/\b(?:position|p|pt|pos|local|flow|point|v)\s*(?:\.[xyzwrgba]{1,4})?\s*[+*\/-]=|\b(?:vec3|vec4)\s+(?:p|pt|pos|local|flow|point)\s*=\s*vec[234]\s*\(/.test(v);
 if(!writes&&positionInputs.every(input=>input==='position')&&v.includes('gl_Position'))return 'identity';
 // Common world/view aliases are matrix transforms, not geometry deformation.
 if(!writes&&/modelMatrix\s*\*\s*vec4\(position/.test(v)&&/gl_Position/.test(v))return 'identity';
 if(!writes&&/modelViewMatrix\s*\*\s*vec4\(position/.test(v)&&/gl_Position/.test(v))return 'identity';
 throw Error('native-vertex-contract-unresolved: '+(material.name??material.uuid??v.slice(0,100)));
}

/** CPU vertex equivalent. Inputs are immutable; output owns only changed lanes.
 * See transferred-deformation-contract.md for channels consumed by native WGSL. */
export function deformTransferredGeometry(material:LegacyMaterial,geometry:GeometryLike,node:LegacyNode,camera:LegacyNode,
 context:{instanceIndex?:number}={}):GeometryLike|undefined {
 const family=classifyTransferredVertex(material);
 if(node.userData?.nativeWorldSpace){
  const source=geometry.attributes.position;if(!source?.count)return;
  const inverse=new Matrix4().fromArray(Array.from(node.matrixWorld.elements)).invert(),position=floats(source,3),point=new Vector3();
  for(let i=0;i<source.count;i++){point.fromArray(position,i*3).applyMatrix4(inverse);point.toArray(position,i*3);}
  return {...geometry,attributes:{...geometry.attributes,position:attr(position,3)}};
 }
 if(['identity','native-skin','bridge-owned'].includes(family))return;
 const source=geometry.attributes.position;if(!source?.count)return;
 const U=material.uniforms??{},value=(key:string)=>U[key]?.value;
 const scalar=(key:string,fallback=0)=>Number(value(key)??fallback);
 const vector=(key:string,fallback:[number,number,number]=[0,0,0])=>{
  const v=value(key) as {x?:number;y?:number;z?:number}|undefined;return new Vector3(v?.x??fallback[0],v?.y??fallback[1],v?.z??fallback[2]);
 };
 const world=new Matrix4().fromArray(Array.from(node.matrixWorld.elements)),inverseWorld=world.clone().invert();
 const cameraWorld=new Matrix4().fromArray(Array.from(camera.matrixWorld.elements)),view=cameraWorld.clone().invert(),inverseView=cameraWorld;
 const modelView=view.clone().multiply(world),eye=new Vector3().setFromMatrixPosition(cameraWorld),origin=new Vector3().setFromMatrixPosition(world);
 const positions=floats(source,3),uv1=new Float32Array(source.count*2),colours=geometry.attributes.color?floats(geometry.attributes.color,4):new Float32Array(source.count*4).fill(1);
 let useUV1=false,useColours=false;
 const read=(key:string,index:number,l:number,fallback=0)=>geometry.attributes[key]?lane(geometry.attributes[key]!,index,l):fallback;
 const seedIndex=(i:number)=>geometry.attributes.seed?.count===source.count?i:context.instanceIndex??0;
 const p=new Vector3(),a=new Vector3(),b=new Vector3(),tmp=new Vector3(),out=new Vector3();
 const pointPixels=(i:number,size:number,light:number,secondary=0)=>{
  uv1[i*2]=Math.max(0,size);uv1[i*2+1]=0;colours.set([light,secondary,0,1],i*4);useUV1=useColours=true;
 };
 const depth=(local:Vector3)=>Math.max(.0001,-tmp.copy(local).applyMatrix4(modelView).z);
 const tide=(angle:number,u:number)=>{
  const t=scalar('t'),rise=scalar('rise'),fall=scalar('fall'),half=value('halfSize') as {x:number;y:number};
  const dx=Math.cos(angle),dz=Math.sin(angle),rim=.94+.029*Math.sin(3*angle)+.034*Math.sin(5*angle)+.016*Math.cos(9*angle);
  const ridges=.48*Math.sin(11*angle+t*.52)+.31*Math.cos(18*angle-t*.79)+.21*Math.sin(31*angle+t),lift=smooth(0,.96,rise);
  const twist=u*(1.62+2.02*lift+.19*ridges)+.035*Math.sin(19*angle+7*u-t)*u,growth=.025+.975*lift;
  const outward=(11.4+2*ridges)*growth*Math.sin(twist),reach=clamp(fall),tip=Math.pow(u,1.58);
  const ripple=.38*Math.sin(46*angle+u*5+t*.8)*u*growth;
  return new Vector3(dx*(half?.x??1)*rim*(1-reach*tip*1.026)+dx*outward*(1-reach*.88*u)+dx*ripple,
   (12.4+3.4*ridges)*growth*(1-Math.cos(twist))*(1-reach*tip*.982)-.23,
   dz*(half?.y??1)*rim*(1-reach*tip*1.026)+dz*outward*(1-reach*.88*u)+dz*ripple);
 };
 // A wave has one release frame and clipping basis for its entire ribbon.
 // Snapshot it per draw so a new swing or a moving caster still takes effect.
 const wave=family==='elemental-wave'?(()=>{
  const flight=vector('flightDirection',[0,0,1]),up=vector('gravityUp',[0,1,0]);
  return {flight,up,side:new Vector3().crossVectors(up,flight),
   rangeDirection:vector('rangeDirection',[0,0,1]),sideDirection:vector('sideDirection',[1,0,0]),
   clock:scalar('clock'),spread:scalar('spread'),traced:scalar('traced'),authored:scalar('authored'),
   strokeFraction:scalar('strokeFraction'),arcDepth:scalar('arcDepth'),casterFront:scalar('casterFront'),
   casterSide:scalar('casterSide'),rangeLeft:scalar('rangeLeft'),
   fire:Object.hasOwn((material as LegacyMaterial&{defines?:object}).defines??{},'FIRE')};
 })():undefined;
 for(let i=0;i<source.count;i++){
  p.set(lane(source,i,0),lane(source,i,1),lane(source,i,2));
  const x=p.x,y=p.y,z=p.z,u=read('uv',i,0),v=read('uv',i,1),j=seedIndex(i);
  const sx=read('seed',j,0),sy=read('seed',j,1),sz=read('seed',j,2),sw=read('seed',j,3);
  if(wave){
   const {flight,up,side,clock,spread,traced,authored,fire}=wave,stroke=authored>.5?u*wave.strokeFraction:u;
   const envelope=Math.sqrt(Math.max(0,Math.sin(Math.PI*u))),tail=traced>.5?Math.max(0,(v-.25)/.75):v,wake=smooth(.08,1,tail)*envelope*spread;
   if(traced<.5)p.z=mix(p.z,-wave.arcDepth*(2*u-1)**2-.30*envelope*v,spread);
   else if(authored<.5)p.addScaledVector(flight,-.30*envelope*tail*spread);
   let flow:number,crest:number;
   if(fire){
    flow=v*8-clock*15+7.5*stroke;const curl=Math.sin(flow+11*stroke),flame=.5+.5*Math.sin(38*stroke+1.5*Math.sin(13*stroke)+.68*curl);crest=flame*flame;
    if(authored>.5)p.addScaledVector(flight,-wake*(.11+.38*crest)).addScaledVector(up,wake*(.015+.095*crest));
    else p.addScaledVector(flight,-wake*(.18+crest*(.90+.15*Math.sin(flow)))).addScaledVector(up,-.09*envelope*Math.sin(3.14159*tail)*spread+wake*tail*(.04+crest*(.64+.15*curl)));
    p.addScaledVector(side,wake*(.027*Math.sin(flow)+.016*crest*curl));
   }else{
    flow=v*7.5-clock*12+5*stroke;const swell=.5+.5*Math.cos(22*stroke+1.7*Math.sin(9*stroke)+.56*Math.sin(flow));crest=swell*swell;
    if(authored>.5)p.addScaledVector(flight,-wake*(.08+.23*crest)).addScaledVector(up,wake*(.022*Math.sin(flow)-.045));
    else p.addScaledVector(flight,-wake*(.21+crest*.53+.08*Math.cos(flow+12*u))).addScaledVector(up,.07*envelope*Math.sin(3.14159*tail)*spread+wake*(.11*Math.sin(flow)-.16));
    p.addScaledVector(side,wake*.042*Math.sin(flow+8*u));
   }
   const forward=p.dot(wave.rangeDirection);
   uv1[i*2]=crest;uv1[i*2+1]=flow;useUV1=useColours=true;
   colours[i*4]=forward-wave.casterFront;colours[i*4+1]=p.dot(wave.sideDirection)-wave.casterSide;
   colours[i*4+2]=wave.rangeLeft-forward;colours[i*4+3]=1;
  }else if(family==='sword-trail'){
   p.applyMatrix4(inverseWorld);colours[i*4+3]=read('fade',i,0,1);useColours=true;
  }else if(family==='cave-shaft'){
   a.copy(vector('a'));b.copy(vector('b'));p.copy(b).lerp(a,v);
   out.crossVectors(tmp.copy(a).sub(b).normalize(),eye.clone().sub(p).normalize()).normalize();p.addScaledVector(out,(u-.5)*scalar('beamWidth')*mix(1,.34,v));
   uv1[i*2]=-tmp.copy(p).applyMatrix4(view).z;useUV1=true;p.applyMatrix4(inverseWorld);
  }else if(family==='cave-mist'){
   a.copy(p).applyMatrix4(world);b.setFromMatrixColumn(world,2).normalize();
   uv1.set([-tmp.copy(a).applyMatrix4(view).z,Math.abs(tmp.copy(eye).sub(origin).dot(b))],i*2);
   colours.set([a.y,1,1,1],i*4);useUV1=useColours=true;
  }else if(family==='readable-surge'){
   const wave=scalar('wave'),angle=-.43+u*5.13+scalar('skew'),rip=.975+.048*Math.sin(angle*4+wave*2)+.023*Math.sin(angle*9-wave*2);
   const radius=scalar('coreRadius',1)*rip*(.79+v*.42);p.set(radius*Math.cos(angle),radius*.76*Math.sin(angle),-.18*Math.sin(angle*2+.6)*radius-.17*(2*v-1)**2*radius);
  }else if(family==='pressure-stream'){
   const phase=scalar('phase'),s=u,k=v*2-1,gain=(.104+.72*Math.pow(s,.84))*(.91+.057*Math.sin(s*40-phase*20));
   const twist=scalar('ang')+.21*Math.sin(s*7+phase*12)-.28*s;
   p.set(k*gain*Math.cos(twist)+Math.sin(s*21-phase*30)*.048*s*Math.abs(k),
    k*gain*Math.sin(twist)-.18*s*s+.045*Math.sin(s*22)+Math.sin(s*18+phase*13)*.048*s*Math.abs(k),s);
  }else if(family==='pressure-deck'){const s=u,k=v*2-1;p.set(k*(.19+1.16*s),.031,s-.13*k*k*s);
  }else if(family==='palm-shell'){
   const phase=scalar('phase'),angle=v*6.2831853,s=u,breath=.62+.38*smooth(.04,.94,s),r=(.041+.67*Math.pow(s,1.36))*breath;
   const n=.94+.065*Math.sin(15.9*s+5*angle-phase*24)+.045*Math.cos(angle*9-s*23);p.set(r*Math.cos(angle)*n,r*.69*Math.sin(angle)*n-.22*s*s,s);
  }else if(family==='palm-sheet'){
   const t=Math.max(0,scalar('phase')+.095),s=u*2-1;p.set(s*(.96+2.70*t)*v,.023+Math.sin(3.14*v*.78)*(.22+.64*t)+Math.sin(s*14+v*2-t*11)*.048*v,.075+(.37+2.40*t)*v-.30*s*s*v);
  }else if(family==='thunder-spread'){
   p.add(a.set(read('normal',i,0),read('normal',i,1),read('normal',i,2)).multiplyScalar(scalar('spread')));
   colours.set([read('tint',i,0,1),read('tint',i,1,1),read('tint',i,2,1),read('strength',i,0,1)],i*4);useColours=true;
  }else if(family==='spirit-current'){
   const fill=scalar('fill'),angle=z*2.39996+Math.sin(z*3.1)*.7+(1-x)*(2.05+.55*Math.sin(z))+fill*.32;
   const r=.12+Math.pow(Math.max(0,1-x),.88)*(5.1+mod(z*2.7,4.2))*(.78+.22*fill),d=(.12+.24*Math.sin(3.14159*x)+.30*(1-x))*(.8+.48*fill)*y;
   p.set(Math.cos(angle)*(r+d),Math.sin(angle)*(r+d)*.63+.7*Math.sin(x*3.14159+z*.61),(r+d)*Math.sin(angle*.9+z)*.35);uv1[i*2]=z;useUV1=true;
  }else if(family==='spirit-flame'){
   const t=scalar('time'),h=y*.5+.5,theta=Math.atan2(z,x),taper=(1-.69*h)*(.92+.10*Math.sin(theta*3+h*8-t*5));
   p.set(x*taper+h*h*(.47*Math.sin(t*3+h*5)+.2*Math.cos(theta*2)),h*2.35-.72,z*taper+h*h*.30*Math.cos(t*2+h*5));uv1.set([h,theta],i*2);useUV1=true;
  }else if(family==='spirit-ring'){
   const t=scalar('t'),angle=u*6.283185,ridge=.72+.16*Math.sin(angle*13+t*3)+.11*Math.cos(angle*28-t*5),r=Math.max(.001,scalar('r')-v*Math.max(.65,scalar('width')*2.4));
   p.set(Math.cos(angle)*r,.07+Math.sin(Math.pow(1-v,2.4)*3.14159)*ridge,Math.sin(angle)*r);
  }else if(family==='avatar-currents'){
   const t=scalar('uTime'),arc=Math.floor(sw*8),phase=fract(sx+t*(.065+.043*sy)),angle=arc*6.2831853/8+phase*(1.5+sy*.48)+Math.sin(arc+t*.20)*.28;
   const radius=mix(26+8*sw,3.3,phase)+Math.sin(phase*7+arc)*1.5,above=arc>=5?1:0;
   const rise=mix(mix(-7+3*Math.sin(arc),30+12*sy,above),mix(8+8*sw,13+12*smooth(.38,.88,scalar('uForm')),above),phase),spread=1+3*Math.sin(phase*3.14159);
   p.set(Math.cos(angle)*radius+(sy-.5)*spread,rise+Math.sin(phase*7+arc)*2.2+(sz-.5)*spread,Math.sin(angle)*radius*.50+(sw-.5)*spread);
   const opacity=scalar('uFade',1)*Math.min(1,scalar('uForm')*9)*Math.sin(phase*3.14159)*mix(1,.73,smooth(.58,1,scalar('uForm')))*(.4+sy*.6);
   pointPixels(i,clamp((50+120*sz)/Math.max(2,depth(p)),1,8),opacity,sz+.25*scalar('uCharge'));
  }else if(family==='avatar-veil'){
   const layer=scalar('layer'),sign=scalar('sideSign'),phase=scalar('uTime')*.36+layer*2.4+sign*.9,curve=Math.sin(v*3.14159),rip=Math.sin(v*6.9-phase)*curve;
   const radius=mix(5+layer*5,9+layer*3,v)+curve*(8.3+3*layer)+rip*(1.1+scalar('uCharge')),across=(u-.5)*(.15+curve)*mix(9,3,layer);
   p.set(sign*(radius+across),-6.4+v*(22+2*layer)+rip*1.6,.8+layer*2+curve*3.7+Math.cos(v*6.2-phase)*1.2+across*.43);
  }else if(family==='avatar-mist-banks'){
   const k=context.instanceIndex??0,anchor=read('origin',k,3),seed=read('cloud',k,2),t=scalar('uTime')*.27+seed;
   a.set(read('origin',k,0),read('origin',k,1),read('origin',k,2)).add(vector('uAnchor'));
   if(anchor>.5)a.copy(vector(anchor>1.5?'uPalmR':'uPalmL'));
   a.add(b.set(1.2*Math.sin(t),.91*Math.sin(t*.71),.54*Math.cos(t))).applyMatrix4(view);
   a.x+=x*read('cloud',k,0)*1.25;a.y+=y*read('cloud',k,1)*1.25;p.copy(a).applyMatrix4(inverseView).applyMatrix4(inverseWorld);uv1[i*2]=seed;useUV1=true;
  }else if(family==='rite-corona'){
   const t=scalar('t'),angle=u*6.28318+4.7*v-t*2,r=.11+.38*Math.sin(v*3.14159)+.05*Math.sin(angle*3+t);p.set(Math.cos(angle)*r,v*1.58-.55,Math.sin(angle)*r);
  }else if(family==='rite-splash'){
   const progress=scalar('p'),za=2*sy-1,angle=6.28318*sx,rr=Math.sqrt(Math.max(0,1-za*za)),r=(1-Math.exp(-progress*5))*(1.8+sz*4);
   p.set(rr*Math.cos(angle)*r,za*r,rr*Math.sin(angle)*r);pointPixels(i,clamp(240/Math.max(1,depth(p)),1.5,13),1-smooth(.10,1,progress));
  }else if(family==='rite-hand-dust'){
   const breakup=scalar('breakup'),f=smooth(sw*.28,1,breakup);p.applyMatrix4(world).add(a.set((sy-.38)*19*scalar('noiseSeed'),4+sz*18,(sw-.5)*19).multiplyScalar(f)).applyMatrix4(inverseWorld);
   pointPixels(i,clamp((260+sz*470)/Math.max(2,depth(p)),1.2,19)*(1-f*.75),(.63+.37*Math.sin(sx*81+scalar('t')*4))*smooth(0,.19,breakup)*(1-smooth(.54,1,breakup)));
  }else if(family==='rite-clasp-blast'){
   const age=Math.max(0,scalar('p')-sw*.10),angle=6.283185*sx,r=(1-Math.exp(-age*5))*(9+31*sz);
   p.set(Math.cos(angle)*r,1.3+23*Math.sin(3.14159*Math.min(1,age*1.15))*(.17+.83*sy),(sw-.5)*scalar('depth')*.81+Math.sin(angle)*r);
   pointPixels(i,clamp((90+260*sy)/Math.max(1,depth(p)),1,16),smooth(0,.033,age)*(1-smooth(.33,.96,age)));
  }else if(family==='rite-tide'){p.copy(tide(u*6.283185,v));
  }else if(family==='rite-tide-spray'){
   const rise=scalar('rise'),fall=scalar('fall'),age=fract(scalar('t')*.55+sy),angle=sx*6.283185+age*.04,speed=(.5+rise)*age;
   p.copy(tide(angle,.97-sw*.055));p.x-=Math.cos(angle)*speed*(1.8+sw*4);p.z-=Math.sin(angle)*speed*(1.8+sw*4);
   p.y+=(1-fall)*rise*(3+2*sz)*Math.sin(3.14159*age)-age*age*1.6;
   pointPixels(i,clamp((75+sz*175)/Math.max(1,depth(p)),1,13),Math.sin(3.14159*age)*rise*(1-.75*fall));
  }else if(family==='rite-ward-fragments'){
   const progress=scalar('p'),angle=sx*6.28318,h=sy*1.53,scatter=smooth(.32,.95,progress),r=scalar('r')*(1+scatter*(.12+.33*sw));
   p.set(Math.cos(angle)*Math.cos(h)*r,Math.sin(h)*r+(1.2+sz)*scatter-3.8*scatter*scatter,Math.sin(angle)*Math.cos(h)*r);
   pointPixels(i,clamp((38+115*sz)/Math.max(1,depth(p)),1,11),smooth(.32,.49,progress)*(1-smooth(.65,1,progress)));
  }else if(family==='rite-lightning'){
   const bolt=read('bolt',i,0),t=scalar('t'),cycle=fract(t*(.54+.043*mod(bolt,4))+bolt*.618);
   const flick=smooth(0,.07,cycle)*(1-smooth(.15,.53,cycle)),echo=smooth(.23,.29,cycle)*(1-smooth(.29,.36,cycle));
   const light=scalar('strength')*mix(clamp(flick+echo*.56),.24+.29*Math.sin(bolt+t*.65)**2,scalar('calm'));
   p.applyMatrix4(modelView);a.set(read('other',i,0),read('other',i,1),read('other',i,2)).applyMatrix4(modelView);
   const ax=a.x*p.z/a.z-p.x,ay=a.y*p.z/a.z-p.y,nx=-ay+.00001,ny=ax+.00001,norm=Math.hypot(nx,ny)||1,width=read('widthSide',i,0)*(.32+.22*light);
   p.x+=nx/norm*width;p.y+=ny/norm*width;p.applyMatrix4(inverseView).applyMatrix4(inverseWorld);uv1.set([read('edgeSide',i,0),light],i*2);useUV1=true;
  }else if(family==='rift-cinders'){
   const rift=vector('uRift'),t=rift.x*(.36+.64*rift.z),s=sw,drift=[.28*t+1.23*Math.sin(t*.57+s*67),t*(.74+1.4*s),.78*Math.cos(t*.47+s*46)];
   const span=[42,19,42],center=new Vector3(eye.x+mod(sx*42+drift[0]!-eye.x+21,42)-21,eye.y+mod(sy*19+drift[1]!-eye.y+9.5,19)-9.5,eye.z+mod(sz*42+drift[2]!-eye.z+21,42)-21);
   const relative=center.clone().sub(eye),border=1-smooth(.76,1,Math.max(Math.abs(relative.x)/21,Math.abs(relative.y)/9.5,Math.abs(relative.z)/21));
   const size=border*smooth(.85,3.4,relative.length())*rift.y*smooth(.44,2,rift.x)*(.032+.13*s**4),angle=t*(.6+s)+s*37;
   p.set(x*size,y*.8*size,z*2.6*size);const xx=p.x*Math.cos(angle)-p.y*Math.sin(angle);p.y=p.x*Math.sin(angle)+p.y*Math.cos(angle);p.x=xx;
   const yy=p.y*Math.cos(angle*.7)-p.z*Math.sin(angle*.7);p.z=p.y*Math.sin(angle*.7)+p.z*Math.cos(angle*.7);p.y=yy;
   p.add(center).applyMatrix4(inverseWorld);const hot=(s>=.66?1:0)*(.32+.68*Math.max(read('normal',i,2),0));
   colours.set([mix(.15,1.90,hot),mix(.029,.165,hot),mix(.045,.065,hot),1],i*4);useColours=true;
  }else if(family==='sky'){
   p.transformDirection(world).multiplyScalar(Math.max(1,(camera.far??4000)*.8)).add(eye).applyMatrix4(inverseWorld);
  }
  positions.set([p.x,p.y,p.z],i*3);
 }
 const attributes:Record<string,AttributeLike>={...geometry.attributes,position:attr(positions,3)};
 if(useUV1)attributes.uv1=attr(uv1,2);if(useColours)attributes.color=attr(colours,4);
 if(node.isPoints){node.userData??={};node.userData.nativePointSize=1;node.userData.nativePointSizeUnits='pixels';}
 return {...geometry,attributes};
}
