import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {World} from '@forgeax/engine/ecs';
import {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {samplerContribution} from '@forgeax/engine/render';
import {createNativeActorLoader} from '../actors.ts';
import {createNativeBridge} from '../bridge.ts';
import {deformTransferredGeometry} from '../deformations.ts';
import {createTransferredSession} from '../session.js';
import {nativeSourceFixture,testDocument} from './native-session-fixture.js';
import {createAttackVariant,attackSpecs} from '../legacy/combat-skills/attack-variations.js';
import {createLegacyVariant,timeLegacySkills} from '../legacy/combat-skills/legacy-skills.js';
import {prepareReturningBlade} from '../legacy/combat-skills/returning-blade.js';
import {enemyTypes} from '../legacy/enemy-system/definitions.js';
import {createTransferredMaterials} from '../materials.ts';
import {transferredMaterialId} from '../material-contract.ts';
import materialPack from '../materials.pack.ts';
import {AssetGuid} from '@forgeax/engine/pack/guid';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};}}));

it.each(['enemies','skills','casts'])('renders all %s through the native mesh bridge',async category=>{
 const assets=new AssetRegistry(),world=new World({assets});
 const source=nativeSourceFixture({textureOwner:assets}),dom=testDocument();
 assets.installDecoder(samplerContribution.kind,samplerContribution.decoder);
 vi.stubGlobal('document',dom.document);vi.stubGlobal('Image',class{});
 vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
 const actors=createNativeActorLoader(source.world,source.assets);
 const session=createTransferredSession({canvas:dom.canvas,actors});
 const rows=(await materialPack.build({packageId:materialPack.packageId})).unwrap();
 const white=assets.create(rows['texture/white']).unwrap(),bases=new Map();
 for(const [name,row] of Object.entries(rows))if(name.startsWith('material/')){
  const key=AssetGuid.format(transferredMaterialId(name.slice('material/'.length)));
  bases.set(key,assets.create({...row,values:{...row.values,mainTexture:{texture:white},detailTexture:{texture:white}}}));
 }
 vi.spyOn(assets,'load').mockImplementation(async guid=>bases.get(typeof guid==='string'?guid:AssetGuid.format(guid)));
 const materials=await createTransferredMaterials(assets);
 const bridge=createNativeBridge(world,assets,{actors,customDeformGeometry:deformTransferredGeometry,
  resolveShaderMaterial:materials.resolveShaderMaterial});
 actors.setMaterialResolver(bridge.resolveMaterial);
 try{
  await session.enter('practice');
  if(category==='enemies'){
   for(const id of enemyTypes){
    await session.arena.select(id);session.tick(.04);
    expect(()=>bridge.sync(session.scene,session.camera),id).not.toThrow();
   }
   return;
  }
  if(category==='casts'){
   const input={moveX:0,moveZ:0};
   session.arena.setAIEnabled(false);
   for(const id of ['rift','flare','fist','gravity','palm','sword','thunder',1,2,3]){
    await session.arena.select('CyberRat');
    session.motor.position.set(0,0,-1);session.tick(.04,{input,impulse:{}});
    if(typeof id==='number')session.setWeapon('rapier');
    session.tick(.04,{input,impulse:typeof id==='string'?{mystic:{id}}:{skill:id}});
    expect(session.combat.getState().role,id).toBe(typeof id==='string'?id:'rapier-skill-'+id);
    for(let frame=0;frame<80;frame++){
     session.tick(.04,{input,impulse:{}});
     expect(()=>bridge.sync(session.scene,session.camera),id+' frame '+frame).not.toThrow();
    }
   }
   return;
  }
  const scene=new T.Scene(),target=new T.Group();
  target.add(new T.Group());target.position.z=-4;scene.add(target);
  const plan={from:new T.Vector3(),to:new T.Vector3(0,0,-4),forward:new T.Vector3(0,0,-1),side:new T.Vector3(1,0,0),target,secondaryTarget:null,beamEnd:new T.Vector3(0,0,-7)};
  const palm=new T.Vector3(0,1.1,-.3),blade=await prepareReturningBlade(null);
  for(const [id,spec] of [...Object.entries(attackSpecs),...timeLegacySkills(session.avatar).map(spec=>[spec.id,spec])]){
   const attack=attackSpecs[id]?createAttackVariant(id,scene,plan):createLegacyVariant(scene,null,blade,{...plan,skill:spec},target);
   try{
    const costs=[],samples=Array.from({length:18},(_,i)=>spec.contact-.12+i/36);
    let batches=0,geometry=0;
    for(const t of samples){
     attack.play(t,palm,true,session.camera);
     const start=performance.now();
     expect(()=>bridge.sync(scene,session.camera),id+' @ '+t).not.toThrow();
     costs.push(performance.now()-start);
     const stats=bridge.diagnostics();
     batches=Math.max(batches,stats.batches);geometry=Math.max(geometry,stats.geometryAssets);
    }
    if(process.env.TRANSFERRED_PROFILE)console.info(id,{medianMs:costs.sort((a,b)=>a-b)[9].toFixed(2),batches,geometry});
   }finally{attack.dispose();}
   expect(scene.children.map(child=>child.name)).toHaveLength(1);
  }
 }finally{bridge.dispose();session.dispose();actors.dispose();materials.dispose();assets.dispose();vi.unstubAllGlobals();}
},60000);
