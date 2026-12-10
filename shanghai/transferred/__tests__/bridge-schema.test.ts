import {describe,it,expect} from 'vitest';
import * as T from 'three';
import {World} from '@forgeax/engine/ecs';
import {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {Camera,DirectionalLight,PointLight,SpotLight,Skylight,Fog,FogModeValue,MeshFilter,MeshRenderer,Instances,Points,Lines,Visibility,VisibilityStateValue,
 PointSizeUnitsValue,LineWidthUnitsValue,getActiveCamera,Materials} from '@forgeax/engine/render';
import type {AssetHandle} from '@forgeax/engine/types';
import {createNativeBridge,type LegacyNode} from '../bridge.ts';
import {deformTransferredGeometry} from '../deformations.ts';

const node=(value:T.Object3D)=>value as unknown as LegacyNode;
const camera=()=>{const value=new T.PerspectiveCamera(60,1.6,.05,500);value.position.set(0,3,9);value.lookAt(0,1,0);return value;};
const entities=<C,>(world:World,component:C)=>Array.from(world.query({read:[component as typeof Points]}).unwrap(),row=>row.entity);
function fixture(){const assets=new AssetRegistry(),world=new World({assets});return {assets,world};}
function cleanup(bridge:ReturnType<typeof createNativeBridge>,world:World,assets:AssetRegistry){
 bridge.dispose();bridge.dispose();expect(world.inspect().entityCount).toBe(0);assets.dispose();
}

describe('native bridge schema admission on real World and AssetRegistry',()=>{
 it('admits point lights with finite and KHR no-cutoff ranges without unsupported shadow fields',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),scene=new T.Scene();
  const finite=new T.PointLight('#aaddff',27,12),unlimited=new T.PointLight('#ffffff',3,0);finite.castShadow=true;
  scene.add(finite,unlimited);expect(()=>bridge.sync(node(scene),node(camera()))).not.toThrow();
  const ids=entities(world,PointLight);expect(ids).toHaveLength(2);
  expect(ids.map(id=>world.get(id,PointLight).unwrap().intensity).sort((a,b)=>a-b)).toEqual([3,27]);
  finite.intensity=7;unlimited.visible=false;expect(()=>bridge.sync(node(scene),node(camera()))).not.toThrow();
  expect(ids.map(id=>world.get(id,PointLight).unwrap().intensity).sort((a,b)=>a-b)).toEqual([0,7]);
  bridge.suspend();expect(ids.every(id=>world.get(id,PointLight).unwrap().intensity===0)).toBe(true);cleanup(bridge,world,assets);
 });
 it('admits directional, spot, hemisphere and ambient schemas and updates their public fields',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),scene=new T.Scene();
  const directional=new T.DirectionalLight('#ffffff',2),spot=new T.SpotLight('#dcefff',8,0,Math.PI/4,.4),hemi=new T.HemisphereLight('#bbeecc','#334422',1.4),ambient=new T.AmbientLight('#ffffff',.5);
  directional.position.set(3,6,2);directional.castShadow=true;spot.position.set(-2,5,0);spot.castShadow=true;
  scene.add(directional,spot,hemi,ambient);expect(()=>bridge.sync(node(scene),node(camera()))).not.toThrow();
  const dirs=entities(world,DirectionalLight),spots=entities(world,SpotLight),skies=entities(world,Skylight);
  expect(dirs).toHaveLength(1);expect(spots).toHaveLength(1);expect(skies).toHaveLength(1);
  const sky=world.get(skies[0]!,Skylight).unwrap();expect(sky.intensity).toBeCloseTo(1.9/Math.PI);
  expect(sky.color[0]).toBeCloseTo((hemi.color.r*1.4+ambient.color.r*.5)/1.9);
  expect(sky.groundColor[0]).toBeCloseTo((hemi.groundColor.r*1.4+ambient.color.r*.5)/1.9);
  expect(world.get(spots[0]!,SpotLight).unwrap().castShadow).toBe(true);expect(world.get(spots[0]!,SpotLight).unwrap().outerConeDeg).toBeCloseTo(45);
  expect(world.get(spots[0]!,SpotLight).unwrap().innerConeDeg).toBeCloseTo(27);
  expect(()=>bridge.sync(node(scene),node(camera()))).not.toThrow();cleanup(bridge,world,assets);
 });
 it('admits Camera/Fog/Instances/Points/Lines and preserves managed instance updates and topology',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),scene=new T.Scene(),lens=camera();
  const shared=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,1,0,2,0,0,3,1,0],3));
  scene.add(new T.Points(shared,new T.PointsMaterial({size:5,sizeAttenuation:false})),new T.LineSegments(shared,new T.LineBasicMaterial({linewidth:2})));
  const instances=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:'#224466'}),3);instances.count=2;
  instances.setMatrixAt(0,new T.Matrix4().makeTranslation(2,0,1));instances.setMatrixAt(1,new T.Matrix4().makeTranslation(-2,0,1));scene.add(instances);
  scene.fog=new T.Fog('#233344',15,80);expect(()=>bridge.sync(node(scene),node(lens))).not.toThrow();
  const point=entities(world,Points)[0]!,line=entities(world,Lines)[0]!,fog=entities(world,Fog)[0]!;
  expect(world.get(point,Points).unwrap().size).toBe(5);expect(world.get(point,Points).unwrap().sizeUnits).toBe(PointSizeUnitsValue.pixels);
  expect(world.get(line,Lines).unwrap().widthUnits).toBe(LineWidthUnitsValue.pixels);
  const pointMesh=assets.read(world.get(point,MeshFilter).unwrap().assetHandle).unwrap();
  const lineMesh=assets.read(world.get(line,MeshFilter).unwrap().assetHandle).unwrap();
  expect(pointMesh.submeshes[0]!.topology).toBe('point-list');expect(lineMesh.submeshes[0]!.topology).toBe('line-list');
  expect(world.get(fog,Fog).unwrap().mode).toBe(FogModeValue.linear);expect(world.get(bridge.cameraEntity,Camera).unwrap().fov).toBeCloseTo(Math.PI/3);
  expect(getActiveCamera(world)?.entity).toBe(bridge.cameraEntity);
  instances.count=1;scene.fog=new T.FogExp2('#334455',.02);expect(()=>bridge.sync(node(scene),node(lens))).not.toThrow();
  const batch=entities(world,Instances).find(id=>world.get(id,MeshRenderer).unwrap().materials.length===1&&world.get(id,Instances).unwrap().transforms.length===16&&id!==point&&id!==line);
  expect(batch).toBeDefined();expect(world.get(fog,Fog).unwrap().mode).toBe(FogModeValue.exp2);
  const ortho=new T.OrthographicCamera(-3,3,2,-2,.1,300);expect(()=>bridge.sync(node(scene),node(ortho))).not.toThrow();cleanup(bridge,world,assets);
 });
 it('admits baked field and stroke vertex data through real native mesh assets',()=>{
  const {world,assets}=fixture(),scene=new T.Scene(),created:AssetHandle<'material'>[]=[];
  const bridge=createNativeBridge(world,assets,{customDeformGeometry:deformTransferredGeometry,resolveShaderMaterial:()=>{
   const handle=assets.create(Materials.unlit('#ffffff',{renderState:{cullMode:'none'}})).unwrap();created.push(handle);return {handle,owned:true};
  }});
  const fieldGeometry=new T.CircleGeometry(1,12).rotateX(-Math.PI/2);fieldGeometry.setAttribute('fieldData',new T.InstancedBufferAttribute(new Float32Array([0,1,.3,1.4,1,2,.4,5.2]),4));
  const fields=new T.InstancedMesh(fieldGeometry,new T.ShaderMaterial({vertexShader:'attribute vec4 fieldData;'}),2);fields.setMatrixAt(0,new T.Matrix4());fields.setMatrixAt(1,new T.Matrix4().makeScale(5.2,1,5.2));scene.add(fields);
  const stroke=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,0,0,0,1,0,0,1,0],3));stroke.setIndex([0,1,2,2,1,3]);
  stroke.setAttribute('heading',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));stroke.setAttribute('stroke',new T.Float32BufferAttribute([-1,.2,1,.2,-1,.2,1,.2],2));
  stroke.setAttribute('strength',new T.Float32BufferAttribute([.3,.3,.8,.8],1));scene.add(new T.Mesh(stroke,new T.ShaderMaterial({vertexShader:'attribute vec3 heading; attribute vec2 stroke;'})));
  expect(()=>bridge.sync(node(scene),node(camera()))).not.toThrow();expect(entities(world,MeshFilter)).toHaveLength(3);
  let fieldCount=0;
  for(const entity of entities(world,MeshFilter)){
   const content=assets.read(world.get(entity,MeshFilter).unwrap().assetHandle).unwrap();if(content.attributes.uv1 instanceof Float32Array)fieldCount++;expect(content.attributes.color).toBeInstanceOf(Float32Array);
  }
  expect(fieldCount).toBe(2);
  bridge.suspend();expect(entities(world,Visibility).every(entity=>world.get(entity,Visibility).unwrap().state===VisibilityStateValue.hidden)).toBe(true);
  cleanup(bridge,world,assets);expect(created.length).toBe(2);
 });
 it('resizes managed Instances and changes camera projection without poisoning the real World',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),scene=new T.Scene();
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),4);mesh.count=3;
  for(let i=0;i<3;i++)mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(i,0,0));scene.add(mesh);
  scene.fog=new T.Fog('#112233',8,40);bridge.sync(node(scene),node(camera()));
  const entity=entities(world,Instances)[0]!,fog=entities(world,Fog)[0]!;expect(world.get(entity,Instances).unwrap().transforms.length).toBe(48);
  mesh.count=1;scene.fog=new T.FogExp2('#334455',.03);expect(()=>bridge.sync(node(scene),node(camera()))).not.toThrow();
  expect(world.get(entity,Instances).unwrap().transforms.length).toBe(16);expect(world.get(fog,Fog).unwrap().mode).toBe(FogModeValue.exp2);
  const ortho=new T.OrthographicCamera(-3,3,2,-2,.1,300);expect(()=>bridge.sync(node(scene),node(ortho))).not.toThrow();
  expect(world.get(bridge.cameraEntity,Camera).unwrap().near).toBeCloseTo(.1);expect(world.get(bridge.cameraEntity,Camera).unwrap().far).toBe(300);
  mesh.visible=false;expect(()=>bridge.sync(node(scene),node(ortho))).not.toThrow();expect(entities(world,Instances)).toHaveLength(0);cleanup(bridge,world,assets);
 });
 it('packs instance tint into the geometry-owned vertex layout before native asset admission',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),scene=new T.Scene(),geometry=new T.OctahedronGeometry(1,0);
  const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({transparent:true}),2);mesh.setMatrixAt(0,new T.Matrix4());mesh.setMatrixAt(1,new T.Matrix4().makeTranslation(2,0,0));
  mesh.setColorAt(0,new T.Color(.2,.5,.9));mesh.setColorAt(1,new T.Color(.9,.3,.1));scene.add(mesh);
  expect(()=>bridge.sync(node(scene),node(camera()))).not.toThrow();
  for(const entity of entities(world,MeshFilter)){
   const content=assets.read(world.get(entity,MeshFilter).unwrap().assetHandle).unwrap();expect(content.attributes.color).toBeInstanceOf(Float32Array);
  }
  expect(geometry.attributes.color).toBeUndefined();mesh.setColorAt(0,new T.Color(.4,.6,.8));mesh.instanceColor!.needsUpdate=true;
  expect(()=>bridge.sync(node(scene),node(camera()))).not.toThrow();cleanup(bridge,world,assets);
 });
 it('admits actual legacy water and fire wave emissions across dynamic frames and authored sword profiles',async()=>{
  const modulePath='../legacy/nyc-elemental-waves.js';const {createElementalWaveVisuals}=await import(modulePath);
  const {world,assets}=fixture(),scene=new T.Scene(),waves=createElementalWaveVisuals(scene);
  const bridge=createNativeBridge(world,assets,{customDeformGeometry:deformTransferredGeometry,resolveShaderMaterial:()=>({handle:assets.create(Materials.unlit('#ffffff')).unwrap(),owned:true})});
  const profile={authoredTrail:true,tips:[new T.Vector3(-1,1,.1),new T.Vector3(0,2,.2),new T.Vector3(1,1,.1)],bases:[new T.Vector3(-.5,.8,-.5),new T.Vector3(0,1,-.5),new T.Vector3(.5,.8,-.5)],
   center:new T.Vector3(0,1,0),scale:1,up:new T.Vector3(0,1,0),localAim:new T.Vector3(0,0,1),localSide:new T.Vector3(1,0,0),rangeFromOrigin:12,reveal:1,phase:1,
   clearance:{aim:new T.Vector3(0,0,1),side:new T.Vector3(1,0,0),front:1,centerSide:0,halfWidth:.3}};
  const water=waves.spawn({element:'water',position:new T.Vector3(4,1,2),heading:.3,width:2.1,bladeLength:1.2,profile});
  const fire=waves.spawn({element:'fire',position:new T.Vector3(-3,1,-2),heading:-.4,width:2.4,bladeLength:1.2});
  const lens=camera();
  for(let frame=0;frame<36;frame++){
   const dt=1/60,t=frame*dt;waves.update(dt);waves.move(water,new T.Vector3(4,1,2+t*9),t,new T.Quaternion(),new T.Vector3(0,0,1),t*9);
   waves.move(fire,new T.Vector3(-3,1,-2+t*8),t);expect(()=>bridge.sync(node(scene),node(lens)),'frame '+frame+' at '+t.toFixed(3)+'s').not.toThrow();
   expect(entities(world,Instances).length).toBeGreaterThan(0);
  }
  waves.release(water);waves.release(fire);bridge.sync(node(scene),node(lens));expect(entities(world,MeshFilter)).toHaveLength(0);
  waves.dispose();cleanup(bridge,world,assets);
 });
 it('combines ambient and hemisphere colours into one selector and removes it when hidden, empty or suspended',()=>{
  const {world,assets}=fixture(),bridge=createNativeBridge(world,assets),scene=new T.Scene(),group=new T.Group();
  const hemi=new T.HemisphereLight(),ambient=new T.AmbientLight();hemi.intensity=2;ambient.intensity=1;
  hemi.color.setRGB(.2,.4,.6);hemi.groundColor.setRGB(.1,.3,.5);ambient.color.setRGB(.8,.6,.4);group.add(hemi,ambient);scene.add(group);
  const lens=camera();bridge.sync(node(scene),node(lens));let skies=entities(world,Skylight);expect(skies).toHaveLength(1);
  const first=skies[0]!,combined=world.get(first,Skylight).unwrap();expect(combined.intensity).toBeCloseTo(3/Math.PI);
  [.4,1.4/3,1.6/3].forEach((value,index)=>expect(combined.color[index]).toBeCloseTo(value));
  [1/3,.4,1.4/3].forEach((value,index)=>expect(combined.groundColor[index]).toBeCloseTo(value));expect(bridge.diagnostics().ambientSources).toBe(2);
  ambient.visible=false;bridge.sync(node(scene),node(lens));expect(entities(world,Skylight)).toEqual([first]);
  expect(world.get(first,Skylight).unwrap().intensity).toBeCloseTo(2/Math.PI);expect(world.get(first,Skylight).unwrap().color[0]).toBeCloseTo(.2);
  group.visible=false;bridge.sync(node(scene),node(lens));expect(entities(world,Skylight)).toHaveLength(0);expect(world.get(first,Skylight).ok).toBe(false);
  group.visible=true;bridge.sync(node(scene),node(lens));expect(entities(world,Skylight)).toHaveLength(1);
  hemi.intensity=0;bridge.sync(node(scene),node(lens));expect(entities(world,Skylight)).toHaveLength(0);
  hemi.intensity=2;ambient.visible=true;bridge.sync(node(scene),node(lens));expect(entities(world,Skylight)).toHaveLength(1);
  bridge.sync(node(new T.Scene()),node(lens));expect(entities(world,Skylight)).toHaveLength(0);
  bridge.sync(node(scene),node(lens));bridge.suspend();expect(entities(world,Skylight)).toHaveLength(0);expect(bridge.diagnostics().ambientSources).toBe(0);
  bridge.setActive(true);bridge.sync(node(scene),node(lens));expect(entities(world,Skylight)).toHaveLength(1);cleanup(bridge,world,assets);expect(entities(world,Skylight)).toHaveLength(0);
 });
});
