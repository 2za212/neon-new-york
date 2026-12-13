type Vehicle={position:{set(x:number,y:number,z:number):void},rotation:{y:number}};
type Make=(kind:string,size?:number,trail?:string)=>Vehicle;
type Tick=(time:number,actor?:{x:number,y:number,z:number})=>void;
export function traffic(make:Make):Tick;
export function roadTraffic(make:Make):Tick;
export function skyTraffic(make:Make):Tick;
export function trafficBlocks(x:number,z:number,y:number):boolean;
