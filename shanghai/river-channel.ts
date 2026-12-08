import banks from './banks.json';

export const waterLevel=-1.02;
export const waterRest=waterLevel-.80;
const profileStart=-1350,profileStep=2;
const mid=([a,b]:[number,number])=>(a+b)*.5;

export function riverBanks(x:number):[number,number]{
 const row=Math.max(0,Math.min(banks.length-1,(x-profileStart)/profileStep)),i=Math.floor(row);
 const a=banks[i]! as [number,number],b=banks[Math.min(i+1,banks.length-1)]! as [number,number],t=row-i;
 return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}

export function riverDepth(x:number,z:number){
 const [near,far]=riverBanks(x);
 return Math.min(z-near,far-z);
}

export function riverCurrent(x:number,z:number){
 const deep=Math.max(0,Math.min(1,riverDepth(x,z)/27));
 const slope=(mid(riverBanks(x+2))-mid(riverBanks(x-2)))/4;
 const speed=(.43+1.15*deep)/Math.hypot(1,slope);
 return {x:speed,z:speed*slope};
}
