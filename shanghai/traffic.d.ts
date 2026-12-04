type Vehicle={position:{set(x:number,y:number,z:number):void},rotation:{y:number}};
export function traffic(make:(kind:string,size?:number)=>Vehicle):(time:number,actor?:{x:number,y:number,z:number})=>void;
