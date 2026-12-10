import type {World,EntityHandle} from '@forgeax/engine/ecs';
import {MeshRenderer,Visibility,VisibilityStateValue,DirectionalLight,PointLight,SpotLight,Skylight,Fog,SkyboxBackground} from '@forgeax/engine/render';
function snapshot<T extends object>(value:T):T{
 const copy={...value};for(const key of Object.keys(copy) as (keyof T)[]){const lane=copy[key];
  if(lane&&typeof lane==='object'&&'length' in lane&&typeof lane.length==='number')copy[key]=Array.from(lane as ArrayLike<unknown>) as T[keyof T];}
 return copy;
}

/** Park only entities already owned by the city, before the encounter is drawn. */
export function createHostRenderScope(world:World){
 let active=false;
 const visibility=new Map<EntityHandle,number|undefined>(),restore:(()=>void)[]=[];
 function setActive(value:boolean){
  if(active===value)return;active=value;
  if(!value){
   for(const undo of restore.splice(0).reverse())undo();
   for(const [entity,state] of visibility){
    if(!world.get(entity,MeshRenderer).ok)continue;
    if(state===undefined)world.removeComponent(entity,Visibility).unwrap();
    else world.set(entity,Visibility,{state}).unwrap();
   }
   visibility.clear();return;
  }
  // Finish iteration before structural changes (adding Visibility/removing sky).
  const meshes=Array.from(world.query({read:[MeshRenderer]}).unwrap(),row=>row.entity);
  for(const entity of meshes){const prior=world.get(entity,Visibility);visibility.set(entity,prior.ok?prior.value.state:undefined);
   if(prior.ok)world.set(entity,Visibility,{state:VisibilityStateValue.hidden}).unwrap();
   else world.addComponent(entity,{component:Visibility,data:{state:VisibilityStateValue.hidden}}).unwrap();}
  for(const component of [PointLight,SpotLight]){
   // Punctual lights admit multiple owners and can be parked by intensity.
   const light=component as typeof PointLight;
   const rows=Array.from(world.query({read:[component]}).unwrap(),row=>row.entity);
   for(const entity of rows){const data=world.get(entity,light).unwrap(),intensity=data.intensity;
    world.set(entity,light,{intensity:0}).unwrap();
    restore.push(()=>{if(world.get(entity,light).ok)world.set(entity,light,{intensity}).unwrap();});}
  }
  const directionals=Array.from(world.query({read:[DirectionalLight]}).unwrap(),row=>row.entity);
  for(const entity of directionals){const data=snapshot(world.get(entity,DirectionalLight).unwrap());
   // The forward renderer selects one directional owner before its intensity.
   world.removeComponent(entity,DirectionalLight).unwrap();restore.push(()=>{if(world.componentsOf(entity).ok)world.addComponent(entity,{component:DirectionalLight,data}).unwrap();});}
  const skylights=Array.from(world.query({read:[Skylight]}).unwrap(),row=>row.entity);
  for(const entity of skylights){const value=world.get(entity,Skylight).unwrap(),data={...value,color:Array.from(value.color),groundColor:Array.from(value.groundColor),rotation:Array.from(value.rotation)};
   // Skylight selects the first owner, so a zero intensity owner still masks
   // the encounter's hemisphere light.
   world.removeComponent(entity,Skylight).unwrap();restore.push(()=>{if(world.componentsOf(entity).ok)world.addComponent(entity,{component:Skylight,data}).unwrap();});}
  const fogs=Array.from(world.query({read:[Fog]}).unwrap(),row=>row.entity);
  for(const entity of fogs){const value=world.get(entity,Fog).unwrap(),data={...value,color:Array.from(value.color)};
   // The renderer admits one Fog owner even when an owner's opacity is zero.
   world.removeComponent(entity,Fog).unwrap();restore.push(()=>{if(world.componentsOf(entity).ok)world.addComponent(entity,{component:Fog,data}).unwrap();});}
  const skies=Array.from(world.query({read:[SkyboxBackground]}).unwrap(),row=>{const value=world.get(row.entity,SkyboxBackground).unwrap();return {entity:row.entity,data:{...value,rotation:Array.from(value.rotation)}};});
  for(const {entity,data} of skies){world.removeComponent(entity,SkyboxBackground).unwrap();restore.push(()=>{if(world.componentsOf(entity).ok)world.addComponent(entity,{component:SkyboxBackground,data}).unwrap();});}
 }
 return {setActive,get active(){return active;},dispose:()=>setActive(false)};
}
