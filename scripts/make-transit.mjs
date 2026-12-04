import fs from 'node:fs';
import {createStreetPlan,pathMeter} from '../../沿路街坊.mjs';
import {districtPoint,nearBank,farBank} from '../../江湾坐标.mjs';
const parent=f=>fs.readFileSync('../'+f,'utf8').replaceAll('\r\n','\n');
const street=parent('沿路车流.js'),river=parent('江面与夜空.js');
const between=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const plan=createStreetPlan(),road=plan.roads.find(r=>r.name==='浦东滨港路');
const stops=[-310,-37,211,500].map(x=>{let p=road.meter.at(0);for(let i=0;i<road.meter.length;i+=1.7){const next=road.meter.at(i);if(Math.abs(next.x-x)<Math.abs(p.x-x))p=next;}return p;});
const routeSource=between(street,'  const byName','  const templates');
const prepare=new Function('plan','stops','pathMeter','districtPoint',routeSource+'return systems.map(s=>({...s,path:undefined,route:(s.path||byName.get(s.name).meter),bank:s.bank??(byName.get(s.name).bank==="far"?.262:-.083)}))');
const systems=prepare(plan,stops,pathMeter,districtPoint).map(({route,...s})=>({...s,length:route.length,points:Array.from({length:Math.ceil(route.length/2)+1},(_,i)=>{let p=route.at(Math.min(i*2,route.length));return [+p.x.toFixed(3),+p.z.toFixed(3)];})}));
fs.writeFileSync('shanghai/routes.json',JSON.stringify(systems));
const banks=Array.from({length:1351},(_,i)=>{let x=2*i-1350;return [+nearBank(x).toFixed(3),+farBank(x).toFixed(3)]});fs.writeFileSync('shanghai/banks.json',JSON.stringify(banks));
const flight=between(river,'  const start=[0,674','function elevatedMetro').trimEnd();
const ferry=between(river,'    const t=time*.0034','    const dx=Math.cos(angle)');
const carStep=between(street,'      const t=trips[index]','      const half=[3.4');
const out=`import roads from './routes.json';import banks from './banks.json';
function bank(x,side){const s=Math.max(0,Math.min(banks.length-1,(x+1350)/2)),i=Math.floor(s),f=s-i;return banks[i][side]*(1-f)+banks[Math.min(i+1,banks.length-1)][side]*f;}
const fairway=(x,lane)=>bank(x,0)*(1-lane)+bank(x,1)*lane,bankSlope=(fn,x)=>(fn(x+1)-fn(x-1))/2;
function air(mesh,phase,freight){`+flight+`
function ferry(mesh,x,lane,phase){return time=>{`+ferry+`};}
export function traffic(make){
 const flights=Array.from({length:9},(_,i)=>air(make(i===2||i===8?'cargo':'shuttle'),i+1,i===2||i===8));
 const afloat=[ferry(make('ferry'),-115,.29,.19),ferry(make('ferry',.64),64,.66,2.45)];const metro=make('metro');
 const trips=[];for(const sys of roads){const path={length:sys.length,at(s){const a=Math.max(0,Math.min(sys.points.length-2,Math.floor(s/2))),p=sys.points[a],q=sys.points[a+1],distance=Math.hypot(q[0]-p[0],q[1]-p[1])||1,f=Math.min(1,Math.max(0,(s-a*2)/Math.min(2,sys.length-2*a)));return {x:p[0]+(q[0]-p[0])*f,z:p[1]+(q[1]-p[1])*f,dx:(q[0]-p[0])/distance,dz:(q[1]-p[1])/distance};}};
 sys.manifest.forEach((type,k)=>{const lane=sys.use==='cargo'?1.58:1.65,slot=sys.focus&&k<4?sys.focus+[-44,14,-20,64][k]:path.length*(k+.42)/sys.manifest.length;trips.push({model:make(['bus','taxi','van','coach'][type]),type,k,sys,path,bank:sys.bank,berths:sys.stops||(sys.use==='cargo'?[path.length*.28,path.length*.78]:[]),lane,period:2*(path.length+Math.PI*lane),run:k%2?2*path.length+Math.PI*lane-slot:slot,speed:sys.base+k%3*.36,velocity:sys.base,hold:0,lastStop:-1});});}
 let previous=0;return function tick(time,actor){const dt=Math.min(1.25,Math.max(0,time-previous));previous=time;for(let index=0;index<trips.length;index++){`+carStep+`}
 for(const step of flights)step(time);for(const step of afloat)step(time);const x=Math.sin(time*.019+1.72)*525;metro.position.set(x,12.63,bank(x,1)+63);metro.rotation.y=-Math.atan((bank(x+2,1)-bank(x-2,1))/4);
 };}
`;fs.writeFileSync('shanghai/traffic.js',out);

