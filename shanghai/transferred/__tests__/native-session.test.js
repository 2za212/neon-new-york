import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {createNativeActorLoader} from '../actors.ts';
import {createTransferredSession} from '../session.js';
import {nativeSourceFixture,testDocument,TestSurface} from './native-session-fixture.js';
import {transferredShaderKind} from '../materials.ts';
import {loadCaveSpiritEncounter} from '../legacy/enemy-system/cave-spirit-encounter.js';
import {createAttackVariant,attackSpecs} from '../legacy/combat-skills/attack-variations.js';
import {createLegacyVariant,timeLegacySkills} from '../legacy/combat-skills/legacy-skills.js';
import {prepareReturningBlade} from '../legacy/combat-skills/returning-blade.js';
import fs from 'node:fs';
import {createHash} from 'node:crypto';

vi.mock('@forgeax/engine/scene',async original=>({...(await original()),worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};}}));

it('runs transferred session with official source-decoded native actor payloads and no URL fallback',async()=>{
 const native=nativeSourceFixture(),dom=testDocument(),fetch=vi.spyOn(globalThis,'fetch');
 vi.stubGlobal('document',dom.document);vi.stubGlobal('Image',class{});
 vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
 const actors=createNativeActorLoader(native.world,native.assets),exits=[];
 const session=createTransferredSession({canvas:dom.canvas,actors,onExit:event=>exits.push(event)});
 const shaders=new Map();
 function captureShaders(scene,label){scene.traverse(node=>{for(const material of Array.isArray(node.material)?node.material:[node.material])if(material?.isShaderMaterial){
  const key=createHash('sha256').update(material.vertexShader+'\n'+material.fragmentShader).digest('hex').slice(0,12),row=shaders.get(key)??{
   key,kind:transferredShaderKind(material)??null,nodes:[],labels:[],uniformKeys:Object.keys(material.uniforms).sort(),vertex:material.vertexShader,fragment:material.fragmentShader,samples:[]};
  if(!row.nodes.includes(node.name))row.nodes.push(node.name);if(!row.labels.includes(label))row.labels.push(label);
  if(row.samples.length<8)row.samples.push({label,uniforms:Object.fromEntries(Object.entries(material.uniforms).map(([name,{value}])=>[name,value?.isTexture?{texture:true,nativeTextureHandle:value.userData.nativeTextureHandle}:value?.isColor?[value.r,value.g,value.b]:value?.toArray?.()??value]))});
  shaders.set(key,row);
 }});}
 const sync=()=>{session.scene?.updateMatrixWorld(true);session.scene?.traverse(node=>{if(node.userData.nativeActor)actors.syncActor(node);});};
 const advance=(frames,input={moveX:0,moveZ:0})=>{for(let frame=0;frame<frames;frame++)session.tick(1/60,{input,impulse:{lookX:0,lookY:0}});sync();};
 try{
  expect(await session.enter('practice')).toBe(true);sync();
  captureShaders(session.scene,'practice');
  expect(session.avatar.group.userData.avatar.source).toBe('Unreal Engine');
  expect(session.avatar.hasWeapon('rapier')).toBe(true);expect(session.getState().assets.failures).toEqual([]);
  expect(session.setWeapon('rapier')).toBe(true);const before=session.motor.position.clone();advance(24,{moveX:1,moveZ:0,sprint:true});
  expect(before.distanceTo(session.motor.position)).toBeGreaterThan(.1);expect(actors.diagnostics().instances).toBeGreaterThan(1);
  for(const role of ['slash-1','slash-2','slash-3','rapier-skill-1','rapier-skill-2','rapier-skill-3']){
   expect(session.avatar.playAction(role)).toBe(true);
   for(let frame=0;frame<35;frame++){session.avatar.update({dt:.05,grounded:true,heading:0,verticalSpeed:0,speed:0,velocityX:0,velocityZ:0});captureShaders(session.scene,role);}
   session.avatar.clearAction();
  }
  session.setPaused(true);const paused=session.motor.position.clone();advance(6,{moveX:1,moveZ:0,sprint:true});expect(session.motor.position.distanceTo(paused)).toBe(0);
  session.setPaused(false);session.leave();expect(session.scene).toBeNull();
  const completed={worldIdentity:'room',frameId:1,presentation:'pending'};
  dom.canvas.forgeaxFrameProgress={completed};
  expect(await session.enter('dungeon')).toBe(true);
  for(let i=0;i<130;i++){completed.frameId++;session.tick(.05);}
  expect(session.getState().loading).toBe(true);
  completed.presentation='ready';completed.frameId++;session.tick(.016);
  for(let i=0;i<5;i++)session.tick(.016);
  expect(session.getState().loading).toBe(true);
  for(let i=0;i<2;i++){completed.frameId++;session.tick(.016);}
  expect(session.getState().loading).toBe(false);
  delete dom.canvas.forgeaxFrameProgress;
  advance(2);
  captureShaders(session.scene,'dungeon');
  expect(session.getState().mode).toBe('dungeon');expect(session.getState().assets.failures).toEqual([]);
  expect(await session.retry()).toBe(true);session.leave();
  expect(await session.enter('memory-cave')).toBe(true);
  const toGate=(input,done,maxFrames)=>{for(let i=0;i<maxFrames&&!done();i++)session.tick(1/60,{input,impulse:{lookX:0,lookY:0}});expect(done()).toBe(true);};
  const fork=session.scene;
  toGate({moveX:0,moveZ:1,sprint:true},()=>session.motor.position.z<=-7,480);
  toGate({moveX:-1,moveZ:1,sprint:true},()=>session.arena.caveViewState.phase==='fog-in',300);
  const renderedSubject=[];
  session.avatar.group.traverse(node=>{if(node.isSkinnedMesh)renderedSubject.push([node,node.material]);});
  expect(renderedSubject.length).toBeGreaterThan(0);
  advance(50);expect(session.arena.caveViewState.fog).toBeGreaterThan(.35);
  expect(session.scene.getObjectByName('白雾过门')?.material.uniforms.gateMist.value).toBeCloseTo(session.arena.caveViewState.fog);
  expect(renderedSubject.every(([node])=>transferredShaderKind(node.material)==='mist-subject')).toBe(true);
  toGate({},()=>session.arena.caveViewState.phase==='fog-out',180);
  expect(session.scene).not.toBe(fork);expect(fork.getObjectByName('白雾过门')).toBeUndefined();
  expect(session.scene.getObjectByName('白雾过门')?.material.uniforms.gateMist.value).toBe(1);
  advance(140);expect(session.arena.caveViewState.phase).toBe('door');
  expect(session.scene.getObjectByName('白雾过门')).toBeUndefined();
  expect(renderedSubject.every(([node,material])=>node.material===material)).toBe(true);
  session.leave();
  expect(await session.enter('memory-cave-boss')).toBe(true);advance(125,{moveX:0,moveZ:1,sprint:true});
  await vi.waitFor(()=>expect(session.arena.spiritViewState).toBeTruthy(),{timeout:5000});advance(2);
  expect(session.getState().mode).toBe('memory-cave-boss');expect(session.arena.spiritViewState).toBeTruthy();
  captureShaders(session.scene,'memory-cave-boss');
  expect(session.getState().assets.failures).toEqual([]);
  const shaderFamilies=new Map(),relief=[];session.scene.traverse(node=>{for(const material of Array.isArray(node.material)?node.material:[node.material])if(material?.isShaderMaterial){shaderFamilies.set(material.uuid,{node:node.name,uniforms:Object.keys(material.uniforms).sort()});if(material.uniforms.uRelief)relief.push(material.uniforms.uRelief.value);}});
  expect(shaderFamilies.size).toBeGreaterThan(5);
  expect(relief.some(texture=>typeof texture?.userData.nativeTextureHandle==='number')).toBe(true);
  const required=['seal','sweep','orb','pillars','clasp','bloodTide'],covered=new Set();
  for(const openingSkill of [undefined,'clasp','bloodTide']){
   const scene=new T.Scene(),encounter=await loadCaveSpiritEncounter({scene,opponents:[],openingSkill,onContact(){}}),seen=new Set();
   try{for(let frame=0;frame<800;frame++){
    const state=encounter.update(.2,{x:0,y:0,z:10,invulnerable:true}).state;
    if(['windup','active'].includes(state.phase)&&state.progress>=.45){
     const stage=state.skill+'/'+state.phase;if(!seen.has(stage)){seen.add(stage);captureShaders(scene,stage);if(state.phase==='active')covered.add(state.skill);}
    }
    if((openingSkill&&seen.has(openingSkill+'/active'))||(!openingSkill&&required.slice(0,4).every(skill=>covered.has(skill))))break;
   }}finally{encounter.dispose();}
  }
  expect(required.filter(skill=>!covered.has(skill))).toEqual([]);
  const spellKinds=new Set([...shaders.values()].map(row=>row.kind));
  for(const kind of ['spirit-cloud','spirit-aura','spirit-veil','spirit-body','seal-hand','clasp-hand','ember-shield','returning-pearl','star-pillar','seed-corona','seed-beam','clasp-shock','clasp-impact','tide-wall','tide-sky','tide-flood','island-sky']){
   expect(spellKinds.has(kind),kind+' needs its own native surface').toBe(true);
  }
  const scene=new T.Scene(),target=new T.Group();target.add(new T.Group());target.position.z=-4;scene.add(target);
  const plan={from:new T.Vector3(),to:new T.Vector3(0,0,-4),forward:new T.Vector3(0,0,-1),side:new T.Vector3(1,0,0),target,beamEnd:new T.Vector3(0,0,-7)};
  const palm=new T.Vector3(0,1.1,-.3);
  for(const skill of Object.keys(attackSpecs)){
   const variant=createAttackVariant(skill,scene,plan);
   try{for(const time of [0,.4,.8,1.2,1.6,2.1]){variant.play(time,palm,true);captureShaders(scene,'martial/'+skill);}}finally{variant.dispose();}
  }
  const blade=await prepareReturningBlade(null);
  for(const skill of timeLegacySkills(session.avatar)){
   const variant=createLegacyVariant(scene,null,blade,{...plan,skill},target);
   try{for(const time of [0,.4,.8,1.2,1.6,2.1]){variant.play(time,palm,true,session.camera);captureShaders(scene,'martial/'+skill.id);}}finally{variant.dispose();}
  }
  if(process.env.TRANSFERRED_SHADER_AUDIT_FILE)fs.writeFileSync(process.env.TRANSFERRED_SHADER_AUDIT_FILE,JSON.stringify({covered:[...covered],families:[...shaders.values()]},null,2));
  expect([...shaders.values()].filter(row=>row.kind===null).map(row=>({key:row.key,labels:row.labels,uniformKeys:row.uniformKeys}))).toEqual([]);
  expect(native.requests.some(request=>request.kind==='texture')).toBe(true);expect(fetch).not.toHaveBeenCalled();
  const audio=await actors.loadAudio('./ue-rapier/effects/rapier-swings.wav');expect(new TextDecoder().decode(audio.slice(0,4))).toBe('RIFF');
  expect(exits).toHaveLength(3);
 }finally{session.dispose();actors.dispose();fetch.mockRestore();vi.unstubAllGlobals();}
 expect(native.records.size).toBe(0);expect(dom.document.body.children).toHaveLength(0);expect(dom.win.listeners.size).toBe(0);
},30000);

it('preserves an input initialization error and cleans a partially entered native session',async()=>{
 const native=nativeSourceFixture(),dom=testDocument();vi.stubGlobal('document',dom.document);
 vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
 const actors=createNativeActorLoader(native.world,native.assets),avatar={group:new T.Group(),getActionDuration:()=>1,hasWeapon:()=>true,setWeapon:()=>true,clearAction(){}};
 const session=createTransferredSession({canvas:dom.canvas,actors,avatar}),failure=Error('deliberate-input-init-failure');
 const replace=vi.spyOn(TestSurface.prototype,'replaceChildren').mockImplementationOnce(()=>{throw failure;});
 try{
  await expect(session.enter('practice')).rejects.toBe(failure);
  expect(session.active).toBe(false);expect(()=>session.dispose()).not.toThrow();actors.dispose();
  expect(dom.win.listeners.size).toBe(0);expect(dom.document.body.children).toHaveLength(0);expect(dom.document.head.children).toHaveLength(0);
 }finally{replace.mockRestore();session.dispose();actors.dispose();vi.unstubAllGlobals();}
},30000);
