import type {World,EntityHandle} from '@forgeax/engine/ecs';
import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {Camera,BLOOM_DISABLED,BLOOM_ENABLED,ANTIALIAS_FXAA,MeshFilter,MeshRenderer,ShadowParticipation,Materials,Visibility,VisibilityStateValue,DirectionalLight,DirectionalShadowFilterValue,Skylight,TONEMAP_ACES_FILMIC,perspective,CanvasTexture} from '@forgeax/engine/render';
import {Transform} from '@forgeax/engine/scene';
import {createPrimitiveMesh} from '@forgeax/engine/geometry';

type Vec3=[number,number,number];
type Quat=[number,number,number,number];
import {groupPieces,groupedBoxMesh,type Piece} from './static-props.ts';
import {moonDirection} from './sky-weather.ts';
export function createApartmentView(world:World,assets:AssetRegistry){
  const ids:EntityHandle[]=[];
  const cube=assets.create(createPrimitiveMesh('cube').unwrap()).unwrap();
  const panel=assets.create(createPrimitiveMesh('quad').unwrap()).unwrap();
  const materials=new Map<string,ReturnType<typeof material>>();
  const textures:CanvasTexture[]=[];
  const groupedMeshes:typeof cube[]=[];
  const indoor:EntityHandle[]=[], outdoor:EntityHandle[]=[];
  function material(p:Piece){
    if(p.image){const t=new CanvasTexture(p.image,{flipY:false});textures.push(t);return assets.create(Materials.unlit('#ffffff',{baseColorTexture:{source:t.source}})).unwrap();}
    return assets.create(Materials.standard({baseColor:p.color,roughness:.81,metallic:0,specular:0,...(p.glow?{emissive:p.color,emissiveIntensity:.65}:{})})).unwrap();
  }
  const camera=world.spawn({component:Transform,data:{pos:[0,0,3]}},{component:Camera,data:{...perspective({fov:Math.PI/3,aspect:1.6,near:.055,far:4000}),tonemap:TONEMAP_ACES_FILMIC,exposure:1.03,clearColor:[.014,.031,.047,1]}}).unwrap();
  ids.push(camera);
  ids.push(world.spawn({component:DirectionalLight,data:{
    direction:[4/Math.sqrt(105),-8/Math.sqrt(105),5/Math.sqrt(105)],color:[1,.73,.45],intensity:1.38,castShadow:false,cascadeCount:1,shadowDistance:56,mapSize:2048,
    normalBias:.036,shadowFilter:DirectionalShadowFilterValue.pcf1
  }}).unwrap());
  ids.push(world.spawn({component:Skylight,data:{
    color:[1,.79,.59],groundColor:[.356,.376,.37],intensity:1.70/Math.PI
  }}).unwrap());
  let reducedEffects=false,cityShadows=false,ready=false,aspect=0,meshCount=0,exposure=0,lastFov=0,lastNear=0;
  let eye:Vec3|undefined,rotation:Quat|undefined;
  return {
    install(pieces:Piece[],street:Piece[]){
      if(ready)return;
      for(const [collection,owners] of [[pieces,indoor],[street,outdoor]] as const)for(const group of groupPieces(collection)){
        const p=group[0]!;
        const key=p.image?'sign/'+ids.length:p.color+String(p.glow);
        let mat=materials.get(key);if(!mat){mat=material(p);materials.set(key,mat);}
        let geom=p.kind==='box'?cube:panel;
        if(group.length>1){geom=assets.create(groupedBoxMesh(group)).unwrap();groupedMeshes.push(geom);}
        const transform=group.length>1?{pos:p.position}:{pos:p.position,quat:p.rotation,scale:p.scale};
        const entity=world.spawn({component:Transform,data:transform},{component:Visibility,data:{state:VisibilityStateValue.visible}},
          {component:MeshFilter,data:{assetHandle:geom}},{component:MeshRenderer,data:{materials:[mat]}}).unwrap();owners.push(entity);ids.push(entity);
        if(owners===indoor)world.addComponent(entity,{component:ShadowParticipation,data:{cast:false,receive:false}}).unwrap();
      }
      meshCount=pieces.length;ready=true;
    },
    park(){
      eye=rotation=undefined;
      world.set(camera,Transform,{pos:[0,0,-40],quat:[0,0,0,1]}).unwrap();
    },
    camera(p:Vec3,q:Quat,a:number,brightness:number,fov=Math.PI/3,near=.055){
      // Open up the vertical field in a narrow window without stretching
      // the avatar or changing the orbit or collision distance.
      if(a<1.57&&a>0)fov=2*Math.atan(Math.tan(fov*.5)*Math.min(1.32,Math.sqrt(1.57/a)));
      if(!eye||p[0]!==eye[0]||p[1]!==eye[1]||p[2]!==eye[2]||
         !rotation||q[0]!==rotation[0]||q[1]!==rotation[1]||q[2]!==rotation[2]||q[3]!==rotation[3]){
        world.set(camera,Transform,{pos:p,quat:q}).unwrap();
        eye=[...p];rotation=[...q];
      }
      if(aspect!==a||brightness!==exposure||lastFov!==fov||lastNear!==near){world.set(camera,Camera,{...perspective({fov,aspect:a,near,far:4000}),tonemap:TONEMAP_ACES_FILMIC,exposure:brightness}).unwrap();aspect=a;exposure=brightness;lastFov=fov;lastNear=near;}
    },
    setReducedEffects(enabled:boolean){
      reducedEffects=enabled;
      world.set(ids[1]!,DirectionalLight,{castShadow:cityShadows&&!enabled}).unwrap();
      world.set(camera,Camera,{bloom:enabled?BLOOM_DISABLED:BLOOM_ENABLED}).unwrap();
    },
    lighting(home:boolean,tower=false){
 // Keep the same light layout across the stairwell and the street. The
 // apartment shell never casts a sun shadow through its ceiling. It can
 // receive the resident's contact shadow without a new shader permutation.
 cityShadows=!tower;
 world.set(ids[1]!,DirectionalLight,{castShadow:cityShadows&&!reducedEffects}).unwrap();
 for(const [entities,visible] of [[indoor,home],[outdoor,!home]] as const){
   for(const id of entities)world.set(id,Visibility,{state:visible?VisibilityStateValue.visible:VisibilityStateValue.hidden}).unwrap();
 }
 world.set(camera,Camera,{
   bloom:reducedEffects?BLOOM_DISABLED:BLOOM_ENABLED,bloomThreshold:home?.73:tower?.73:.48,
   bloomSmoothWidth:home||tower?.26:.22,bloomIntensity:home?.21:tower?.27:.57,bloomRadius:home?.38:tower?.40:.54,
   antialias:ANTIALIAS_FXAA
 }).unwrap();
 if(tower){world.set(ids[1]!,DirectionalLight,{direction:[.505,-.808,-.303],color:[1,.584,.301],intensity:2}).unwrap();
 world.set(ids[2]!,Skylight,{color:[.558,.776,.88],groundColor:[.178,.138,.209],intensity:2.3/Math.PI}).unwrap();return;}
 world.set(ids[1]!,DirectionalLight,home?{direction:[.39,-.78,.488],color:[1,.73,.45],intensity:1.38}:{direction:[-moonDirection[0],-moonDirection[1],-moonDirection[2]],color:[.45,.66,.87],intensity:1.33}).unwrap();
 world.set(ids[2]!,Skylight,home?{color:[1,.79,.59],groundColor:[.356,.376,.37],intensity:1.70/Math.PI}:{color:[.31,.45,.70],groundColor:[.24,.19,.29],intensity:1.25/Math.PI}).unwrap();
},
get meshes(){return meshCount;},
    dispose(){
      for(const id of ids.reverse())world.despawn(id).unwrap();
      for(const mesh of groupedMeshes)assets.release(mesh).unwrap();
      for(const m of materials.values())assets.release(m).unwrap();assets.release(cube).unwrap();assets.release(panel).unwrap();
      for(const t of textures)t.dispose();
    }
  };
}
