import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import type {AssetHandle} from '@forgeax/engine/types';
import {AdditiveBlending} from 'three';
import {transferredMaterialBases,transferredMaterialId} from './material-contract.ts';
import type {LegacyMaterial,LegacyNode,ShaderContext,NativeMaterialBinding} from './bridge.ts';

type Kind='field'|'telegraph'|'stroke'|'wave'|'sword'|'overlay'|'fog'|'shaft'|'sky'|'lava'|'seal'|'scorch'|'particle'|'portal'|'film'|'tube'|'spectral'|'glow'|'hand'|'blood'|'beacon'|'spirit-body'|'spirit-aura'|'ward'|'pearl-trail'|'lightning'|'flame'|'current'|'spirit-ring'|'crack'|'wet-impact'|'foot-cut'|'palm-wet'|'sword-wet'|'flash'|'mist-subject'|'spirit-cloud'|'spirit-veil'|'seal-hand'|'clasp-hand'|'ember-shield'|'returning-pearl'|'star-pillar'|'seed-corona'|'seed-beam'|'clasp-shock'|'clasp-impact'|'tide-wall'|'tide-sky'|'tide-flood'|'island-sky'|'island-stone'|'island-jade'|'spirit-imprint'|'spirit-edge'|'seal-storm'|'observatory';
const modes:Record<Kind,number>={field:1,telegraph:2,stroke:3,wave:4,sword:5,overlay:6,fog:7,shaft:8,sky:9,lava:10,seal:11,scorch:12,particle:13,portal:14,film:15,tube:16,spectral:17,glow:18,hand:19,blood:20,beacon:21,'spirit-body':22,'spirit-aura':23,ward:24,'pearl-trail':25,lightning:26,flame:27,current:28,'spirit-ring':29,crack:30,'wet-impact':31,'foot-cut':32,'palm-wet':33,'sword-wet':34,flash:35,'mist-subject':36,'spirit-cloud':37,'spirit-veil':38,'seal-hand':39,'clasp-hand':40,'ember-shield':41,'returning-pearl':42,'star-pillar':43,'seed-corona':44,'seed-beam':45,'clasp-shock':46,'clasp-impact':47,'tide-wall':48,'tide-sky':49,'tide-flood':50,'island-sky':51,'island-stone':52,'island-jade':53,'spirit-imprint':54,'spirit-edge':55,'seal-storm':56,observatory:57};
const has=(u:Record<string,unknown>,...keys:string[])=>keys.every(k=>Object.hasOwn(u,k));
/** Recognise authored material contracts, never attempt to execute their GLSL. */
export function transferredShaderKind(material:LegacyMaterial,geometryMode='standard'):Kind|undefined{
 const u=material.uniforms??{},v=material.vertexShader??'',f=material.fragmentShader??'';
 const authored=material.userData?.effectFamily;
 if(typeof authored==='string'&&Object.hasOwn(modes,authored))return authored as Kind;
 if(has(u,'gateMist'))return 'overlay';
 if(has(u,'mistSubject'))return 'mist-subject';
 if(has(u,'age')&&Object.keys(u).length===1&&f.includes('float branch=exp(-139.'))return 'crack';
 if(has(u,'age','center','power','ripple'))return 'wet-impact';
 if(has(u,'axis','foot','heat','intensity'))return 'foot-cut';
 if(has(u,'aim','endPoint','pulse','start'))return 'palm-wet';
 if(has(u,'amplitude','contact','forward','lateral','source','strike'))return 'sword-wet';
 if(has(u,'flash')&&Object.keys(u).length===1)return 'flash';
 if(has(u,'uRain','uGridBounds')||v.includes('vRay'))return 'sky';
 if(has(u,'uRelief','uForm'))return 'spirit-body';
 if(has(u,'uTime','uForm','uFade'))return v.includes('gl_PointSize')?'particle':'spirit-aura';
 if(has(u,'age','guarded'))return 'ward';
 if(!Object.keys(u).length&&f.includes('filament=.5+.5*cos(st.x*37.'))return 'pearl-trail';
 if(has(u,'calm','strength','t')&&v.includes('crossLine'))return 'lightning';
 if(v.includes('taper=1.-.69*h'))return 'flame';
 if(v.includes('float u=position.x,side=position.y,k=position.z'))return 'current';
 if(v.includes('radius=max(.001,r-d*max(.65,width*2.4))'))return 'spirit-ring';
 if(has(u,'rise','fall','halfSize')&&!v.includes('gl_PointSize')||has(u,'fill','strength')||f.includes('vec3(.021,.001,.010)'))return 'blood';
 if(geometryMode==='field'||v.includes('fieldData'))return 'field';
 if(geometryMode==='telegraph'||has(u,'dimensions','glyph'))return 'telegraph';
 if(geometryMode==='stroke'||v.includes('attribute vec3 heading')&&v.includes('attribute vec2 stroke'))return 'stroke';
 if(v.includes('attribute vec3 tint')&&has(u,'skirt','spread'))return 'stroke';
 if(has(u,'deep','body','edge','flightDirection'))return 'wave';
 if(has(u,'map','wave')||f.includes('varying float vFade'))return 'sword';
 if(has(u,'maskMap','fogAmount'))return 'overlay';
 if(has(u,'caveTint','density','veil'))return 'fog';
 if(has(u,'a','b','beamWidth'))return 'shaft';
 if(f.includes('varying vec3 dir')||v.includes('vDirection')||f.includes('cloudLayer')||has(u,'horizon','zenith'))return 'sky';
 if(f.includes('varying vec3 wp')&&has(u,'time'))return 'lava';
 if(has(u,'fill','locked','seal'))return 'seal';
 if(has(u,'age','life')&&f.includes('charcoal'))return 'scorch';
 if(v.includes('gl_PointSize'))return 'particle';
 if(has(u,'power','time')&&f.includes('varying vec2 st'))return 'portal';
 if(has(u,'backdrop')||has(u,'front','surge')||f.includes('uniform sampler2D backdrop'))return 'film';
 if(f.includes('float view=abs(dot')||f.includes('float rim=pow(1.-view')||has(u,'energy','kind','edge'))return 'tube';
 if(f.includes('varying vec3 vTint')||has(u,'upperCut','tint')||has(u,'bodyHeight')||f.includes('localHeight')||f.includes('splitY'))return 'spectral';
 if(f.includes('creases')||f.includes('veins')&&f.includes('p.z')||has(u,'alpha','t'))return 'hand';
 if(f.includes('blood')||f.includes('crimson')||has(u,'tide','time'))return 'blood';
 if(f.includes('float band=exp(-abs(d-.90)')||f.includes('float beam=.12+.56'))return 'beacon';
 // Known procedural families share surface/flow parameters while their mesh
 // silhouette is retained by the CPU producer and the deformation adapter.
 if(has(u,'color','edge')||has(u,'tint','strength')||has(u,'color','tip')||has(u,'time','fill')||has(u,'t','opacity','charge'))return 'tube';
 if(has(u,'phase')||has(u,'time')||has(u,'clock')||has(u,'t')||has(u,'strength')||has(u,'energy')||has(u,'punch'))return 'glow';
 return undefined;
}
const number=(m:LegacyMaterial,k:string,fallback=0)=>{const x=m.uniforms?.[k]?.value;return typeof x==='number'&&Number.isFinite(x)?x:fallback;};
function colour(m:LegacyMaterial,keys:string[],fallback:number[]):number[]{
 for(const k of keys){const x=m.uniforms?.[k]?.value as any;if(x&&typeof x.r==='number')return [x.r,x.g,x.b,1];if(x&&typeof x.x==='number')return [x.x,x.y,x.z,1];if(Array.isArray(x)&&x.length>=3)return [x[0],x[1],x[2],1];}
 return [...fallback];
}
function vector(m:LegacyMaterial,k:string,fallback=[0,0,0,0]):number[]{const x=m.uniforms?.[k]?.value as any;return x&&typeof x.x==='number'?[x.x,x.y,x.z??0,x.w??0]:[...fallback];}
export async function createTransferredMaterials(assets:AssetRegistry){
 const bases=new Map<string,AssetHandle<'material'>>();
 try{for(const name of transferredMaterialBases)bases.set(name,(await assets.load(transferredMaterialId(name),'material')).unwrap());}
 catch(reason){for(const handle of bases.values())assets.release(handle).unwrap();throw reason;}
 const bindings=new Map<string,{binding:NativeMaterialBinding;stamp:string;kind:Kind;context:ShaderContext;users:number}>();
 const counts=new Map<Kind,number>();let disposed=false;
 function values(m:LegacyMaterial,kind:Kind,context:ShaderContext):Record<string,unknown>{
  const t=number(m,'time',number(m,'clock',number(m,'t',number(m,'uTime',0))));
  const opacity=number(m,'opacity',number(m,'alpha',number(m,'strength',number(m,'energy',number(m,'uFade',1)))))*(m.opacity??1);
  const tint=colour(m,['lightTint','tint','color','body','caveTint'],kind==='spectral'||kind==='hand'?[.12,.72,.46,1]:[.31,.88,.79,1]);
  const other=colour(m,['deep','low','bottom','baseColor'],kind==='sky'?[.009,.013,.026,1]:[.025,.16,.19,1]);
  const highlight=colour(m,['edge','tip','high','top'],[.86,1.,.85,1]);
  const phase=number(m,'age',number(m,'phase',number(m,'p',0)));
  const u=m.uniforms??{},map=(u.map?.value??u.maskMap?.value??u.uRelief?.value) as any,detail=u.wave?.value as any;
  const result:Record<string,unknown>={mode:modes[kind],tint,other,highlight,
   p0:[t,phase,opacity,(m as any).defines?.FIRE!==undefined?1:0],
   p1:kind==='telegraph'?vector(m,'dimensions',[1,1,0,Math.PI]):[number(m,'life',6),number(m,'beamWidth',1),0,0],
   p2:[number(m,'progress'),number(m,'isActive'),number(m,'glyph'),number(m,'shape')],
   p3:[number(m,'fill'),number(m,'pale',number(m,'locked')),number(m,'veil',number(m,'seal')),number(m,'seed')],
   waveA:[number(m,'authored'),number(m,'strokeFraction',1),number(m,'spread'),number(m,'arcDepth')],
   waveB:[number(m,'rangeLeft',1),number(m,'casterFront',-1),number(m,'casterSide'),number(m,'casterHalfWidth')],
   anchorA:vector(m,'a',vector(m,'start')),anchorB:vector(m,'b',vector(m,'endPoint',[0,0,1,0])),
   uvTransform:[map?.offset?.x??0,map?.offset?.y??0,map?.repeat?.x??1,map?.repeat?.y??1],
  };
  if(kind==='overlay')(result.p0 as number[])[2]=number(m,'gateMist',number(m,'fogAmount'))*(m.opacity??1);
  if(kind==='mist-subject')result.p1=[number(m,'mistSubject'),number(m,'roughness',1),number(m,'metallic'),0];
  if(kind==='clasp-hand')result.p1=[number(m,'charge'),0,0,0];
  if(kind==='ward')result.p1=[number(m,'guarded'),0,0,0];
  if(kind==='fog')(result.p0 as number[])[2]=number(m,'density',1)*(m.opacity??1);
  if(kind==='sword')(result.p0 as number[])[3]=(m.fragmentShader??'').includes('vFade')?1:0;
  if(kind==='stroke'&&has(u,'skirt','spread')){(result.p0 as number[])[3]=1;result.p3=[number(m,'skirt'),0,0,0];}
  if(kind==='spirit-body'||kind==='spirit-aura'||kind==='spirit-veil'||kind==='spirit-cloud'){
   result.p0=[t,number(m,'uForm'),opacity,number(m,'uFlash')];
   if(kind==='spirit-body'){
    result.p2=[number(m,'uHeartLight',1),number(m,'uGaze',1),number(m,'uBinding'),number(m,'uRupture')];
    // Two oriented cuff planes in world space. This pass takes its colour
    // from the relief texture and uses the spare tint slot for the left cuff.
    result.tint=vector(m,'uCuffL');result.p3=vector(m,'uCuffR');
   }
   result.p1=[number(m,'uCharge'),number(m,'uMeters',46.5),number(m,'frontLayer'),number(m,'layer')];
   result.anchorA=vector(m,'uAnchor');result.anchorB=vector(m,'uHeart');result.waveA=vector(m,'uEyeL');result.waveB=vector(m,'uEyeR');
  }
  if(kind==='particle')result.tint=has(u,'halfSize')?[1.,.21,.14,1]:has(u,'guarded')||has(u,'r','p')?[1.,.74,.22,1]:[.18,.88,.53,1];
  if(kind==='spirit-ring')result.p1=[number(m,'r'),number(m,'width',.6),number(m,'strength',1),0];
  if(['crack','wet-impact','foot-cut','palm-wet','sword-wet','flash'].includes(kind)){
   result.p1=[number(m,'age'),number(m,'power'),number(m,'ripple'),number(m,'heat')];
   result.p2=[number(m,'intensity'),number(m,'pulse'),number(m,'amplitude'),number(m,'contact')];result.p3=[number(m,'flash'),0,0,0];
   result.anchorA=vector(m,'center',vector(m,'foot',vector(m,'start',vector(m,'source'))));result.anchorB=vector(m,'strike',vector(m,'endPoint'));
   result.waveA=vector(m,'forward',vector(m,'axis',vector(m,'aim',[0,0,1,0])));result.waveB=vector(m,'lateral',[1,0,0,0]);
  }
  if(map&&typeof map==='object')result.mainTexture=context.resolveTexture(map);
  if(detail&&typeof detail==='object')result.detailTexture=context.resolveTexture(detail);
  return result;
 }
 function update(entry:{binding:NativeMaterialBinding;stamp:string;kind:Kind;context:ShaderContext},m:LegacyMaterial){
  const v=values(m,entry.kind,entry.context);const stamp=JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x);
  if(stamp!==entry.stamp){assets.update(entry.binding.handle,{values:v} as any).unwrap();entry.stamp=stamp;}
 }
 function resolveShaderMaterial(m:LegacyMaterial,node:LegacyNode,context:ShaderContext):NativeMaterialBinding|undefined{
  if(disposed)throw new Error('Transferred material scope has been disposed.');
  const kind=transferredShaderKind(m,context.geometryMode);if(!kind)return undefined;
  const skinned=!!node.isSkinnedMesh;
  const key=(m.uuid??m.name??JSON.stringify([m.vertexShader,m.fragmentShader]))+(skinned?'/skinned':'/mesh');
  let entry=bindings.get(key);
  if(!entry){
   // All three layers of an imprint use the transparent, depth-tested mist pass.
   const solid=kind==='island-stone'||kind==='island-jade'||kind==='observatory';
   const basis=solid?'island-stone':kind==='overlay'?'mist-screen':kind==='mist-subject'?(skinned?'mist-skin':'mist-rigid'):
    skinned?'skinned-alpha':kind==='sky'||kind==='island-sky'?'background':m.blending===AdditiveBlending?'additive':'alpha';
   const source=bases.get(basis)!;
   const handle=assets.copy(source).unwrap();
   entry={binding:{handle,owned:false},stamp:'',kind,context,users:0};
   const keep=entry;entry.binding.update=(material)=>update(keep,material);
   bindings.set(key,entry);counts.set(kind,(counts.get(kind)??0)+1);
  }else entry.context=context;
  update(entry,m);entry.users++;let released=false;const retained=entry;
  return {...entry.binding,dispose(){if(released)return;released=true;retained.users--;if(retained.users===0&&!disposed){assets.release(retained.binding.handle).unwrap();bindings.delete(key);counts.set(kind,Math.max(0,(counts.get(kind)??1)-1));}}};
 }
 return {resolveShaderMaterial,inspect:()=>({bindings:bindings.size,families:Object.fromEntries(counts)}),
  dispose(){if(disposed)return;disposed=true;for(const x of bindings.values())assets.release(x.binding.handle).unwrap();for(const x of bases.values())assets.release(x).unwrap();bindings.clear();bases.clear();}};
}
