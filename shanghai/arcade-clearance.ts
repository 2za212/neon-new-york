import sites from './arcade-sites.json';
import {gardenObstacle} from './lane-gardens.ts';
// These are overhead obstacles, never additional walkable roofs.
const map=new Map<number,number[][]>();
const cell=(n:number)=>Math.floor(n/8);
for(const group of Object.values(sites)){
 for(const lamp of group){
  const [x,z]=lamp as [number,number];
  for(let a=cell(x-6);a<=cell(x+6);a++)for(let b=cell(z-6);b<=cell(z+6);b++){
   const key=a+b*1024;
   const items=map.get(key);
   if(items)items.push(lamp);else map.set(key,[lamp]);
  }
 }
}
export function overheadDisplay(x:number,z:number){
 const dx=x-123.937,dz=z+193.078;
 let top=gardenObstacle(x,z);
 if(Math.abs(dx)<62&&Math.abs(dz)<43){
  const u=dx*.98768834+dz*.15643447,v=dz*.98768834-dx*.15643447;
  if(Math.abs(u+35.62)<2.9&&Math.abs(v)<24.4)top=10.78;
  if(Math.abs(v)>9.47&&Math.abs(v)<12.9){
   if((v>0?[-13.2,25,-44]:[9.6,-24]).some(n=>Math.abs(n-u)<4.51))top=12.29;
   else if(u> -53&&u<35)top=4.36;
  }
 }
 const items=map.get(cell(x)+1024*cell(z));
 if(items)for(let j=0;j<items.length;j++){
  const e=items[j]!,X=x-e[0]!,Z=z-e[1]!,f=X*e[2]!+Z*e[3]!,g=Z*e[2]!-X*e[3]!;
  if(!e[9]&&e[5]!>1.31&&(e[6]!>4.5||e[7]===32)&&Math.abs(f)<.8&&Math.abs(g)<e[5]!*1.36+.28)top=Math.max(top,e[4]!);
  if(f< -Math.max(1.46,e[11]!,e[12]!)||f>e[10]!+(e[9]!?.57:e[5]!)+.38||Math.abs(g)>(e[9]!?.5*e[5]!+.36:.56))continue;
  top=Math.max(top,e[4]!+e[6]!);
 }
 return top;
}
