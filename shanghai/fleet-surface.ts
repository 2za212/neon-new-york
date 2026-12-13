import {createMeshBuilder} from '@forgeax/engine/geometry';
type CityGeometry = Awaited<ReturnType<typeof import('./streamed-city-mesh.ts').readStreamedCityMesh>>;

// A shared published mesh can be used by props as well. Only the four moving
// variants get a private copy of the coordinates and a metric surface atlas.
export function roadMesh(geometry:CityGeometry,kind:string):CityGeometry {
 const id = ['taxi','bus','coach','van'].indexOf(kind.replace(/^.*moving-/,'').toLowerCase())+1;
 if (!id) return geometry;
 const a=geometry.attributes;
 if (!(a.position instanceof Float32Array && a.uv1 instanceof Float32Array && a.normal instanceof Float32Array)) return geometry;
 const position=a.position.slice(), uv1=a.uv1.slice(), uv=new Float32Array(uv1.length);
 const windscreen=[0,1.63,2.68,2.06,2.22][id]!;
 for(let j=0,k=0;j<position.length;j+=3,k+=2) {
  let x=position[j]!, y=position[j+1]!;
  const z=position[j+2]!, mark=Math.round(-10*uv1[k]!), mm=Math.round(y*1000);
  let tag=221;
  // The original lamps are inside the bumper. Seat the lenses in its face.
  if(mark===29){tag=223;x+=.096;}
  else if(mark===22){tag=224;x+=.035;}
  else if(mark===15||mark===18) tag=225;
  else if(mark===7) tag=222;
  else if(mm===95||mm===605) {tag=226;if(mm===95)y=-.058;}
  else if(mm===180||mm===460) tag=227;
  else if(mm===790||mm===870) tag=228;
  else if(mm===155||mm===745) tag=229;
  else if(x>windscreen && [983,1430,1064,1877,1080,1966].includes(mm)) tag=230;
  else if(mm===1040||mm===1560||mm===2160||mm===2280) {
   if(mm===1040)y=1.012;
   if(x>0)x+=id===2?.06:.103;
  }
  position[j]=x;position[j+1]=y;
  // Project in model space so the checker band and window treatment turn
  // with the vehicle. Both front and rear plates have the same local origin.
  uv[k]=Math.abs(a.normal[j]!)>.5?z:x;
  uv[k+1]=Math.abs(a.normal[j+1]!)>.5?z:y;
  // Fractional part records bumper orientation for plates and rear glazing.
  uv1[k]=tag;uv1[k+1]=id+(tag===221?a.normal[j]!*.125:0);
 }
 // Rebuild both packed vertex stream and bounds from the edited channels.
 // Reusing the old interleaved stream would invalidate the runtime mesh.
 // Eight vertices form a low contact patch inside the wheels. It follows
 // the same transforms and LOD as the cab, without a new entity per car.
 const l=[0,2.12,3.39,2.64,2.80][id]!,w=[0,.94,1.08,.99,1.02][id]!;
 const corner=[[-1,-.74],[-1,.74],[-.86,1],[.86,1],[1,.74],[1,-.74],[.86,-1],[-.86,-1]];
 const start=position.length/3,indices=geometry.indices?Array.from(geometry.indices):Array.from({length:start},(_,i)=>i);
 const p=Array.from(position),normals=Array.from(a.normal),q=Array.from(uv),t=Array.from(uv1);
 for(let j=0;j<8;j++){
  const [u,v]=corner[j] as [number,number];
  p.push(u*l,.061,v*w);normals.push(0,1,0);q.push(u,v);t.push(231,id);
  if(j>=2)indices.push(start,start+j-1,start+j);
 }
 return createMeshBuilder({attributes:{position:new Float32Array(p),normal:new Float32Array(normals),
  uv:new Float32Array(q),uv1:new Float32Array(t)},indices,
  submeshes:[{indexOffset:0,indexCount:indices.length,materialSlot:0,topology:'triangle-list'}],
  materialSlots:[{slotName:'road'}]}).build().unwrap();
}
