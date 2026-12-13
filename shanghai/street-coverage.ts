// The streamed map uses a 256 m grid. Distance to the edge, not to the
// centroid, puts the tile under both feet first, including at intersections.
export type CityCell={x:number;z:number;key:string};
export function edgeGap(cell:CityCell,x:number,z:number){
 return Math.hypot(Math.max(0,Math.abs(cell.x-x)-128),Math.max(0,Math.abs(cell.z-z)-128));
}
export function immediateCells<T extends CityCell>(ordered:readonly {tile:T;distance:number}[],x:number,z:number,pad=36){
 const result:{tile:T;distance:number}[]=[];
 let closest:{tile:T;distance:number}|undefined;
 for(const item of ordered){
  if(!Number.isFinite(item.distance))continue;
  closest??=item;
  if(item.distance<182+pad&&edgeGap(item.tile,x,z)<=pad)result.push(item);
 }
 if(!result.length&&closest)result.push(closest);
 return result;
}
export function hasStreetFloor(cells:ReadonlyMap<string,CityCell>,x:number,z:number,usable:(key:string)=>boolean){
 if(!Number.isFinite(x)||!Number.isFinite(z))return false;
 let located=false;
 for(let i=Math.floor((x-12)/256);i<=Math.floor((x+12)/256);i++)
  for(let j=Math.floor((z-12)/256);j<=Math.floor((z+12)/256);j++){
   const key=i+'_'+j;
   if(!cells.has(key))continue;
   if(!usable(key))return false;
   located=true;
  }
 if(located)return true;
 // River and boundary cells can intentionally have no dry-land mesh.
 let closest='',gap=Infinity;
 for(const cell of cells.values()){
  const d=edgeGap(cell,x,z);
  if(d<gap){gap=d;closest=cell.key;}
 }
 return gap<=256&&usable(closest);
}
