// The fast-travel entrance and its asset request use the same position.
// Parallel to the curb, 5.35 m from the centre line. The bus route
// bends 1.55 m towards this sidewalk just beyond the crossing.
export const marketStop={x:137.8660,z:-185.4552,yaw:Math.PI*.45} as const;
export function directMarket(search:string,hash:string){
 const q=new URLSearchParams(search);
 return q.get('walk')==='market'&&!hash&&!q.has('play')&&!q.has('start')&&!q.has('view');
}
export function streetKey(x:number,z:number){
 return Math.floor(x/256)+'_'+Math.floor(z/256);
}
export function splitWalkable<T extends {name:string;origin:readonly number[]}>(entries:readonly T[],outdoors:boolean){
 const first:T[]=[],reserve:T[]=[];
 for(const item of entries){
  const outside=outdoors&&(item.name.startsWith('arena_')||
   !visibleSite(item.origin[0]!,item.origin[2]!,marketStop.x,marketStop.z,true));
  (outside?reserve:first).push(item);
 }
 return {first,reserve};
}
// During a covered street entry let nearby streets, the skyline and the local
// ensemble render before admitting optional distant district replacements.
// Always prepare the landing tile, the immediate floor and every close wall.
export function entryBlock(land:boolean,distance:number,ahead:number,elevated:boolean){
 return land||distance<320||elevated&&distance<445&&ahead+142>distance*.48;
}
// This is a single-use lookup, not a second mesh cache. Failed reads and LOD
// changes both take the normal load route; never install a superseded mesh.
export function preloadStreet<T>(key:string,read:()=>Promise<T>){
 let pending:Promise<T|undefined>|undefined=read().catch(()=>undefined);
 return (requested:string)=>{
  const active=pending;
  pending=undefined;
  if(requested===key)return active;
 };
}
export function visibleSite(x:number,z:number,eyeX:number,eyeZ:number,previous:boolean){
 const radius=previous?332:280;
 return (eyeX-x)**2+(eyeZ-z)**2<=radius*radius;
}
