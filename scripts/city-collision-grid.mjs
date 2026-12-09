import {readFileSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {tsImport} from 'tsx/esm/api';
import {createMotor} from '../shanghai/motor.js';
import {Vector3} from '../shanghai/spatial.js';
import {districtKeys,roadChecks,roadFoot} from './city-collision-paths.mjs';

const {cityBounds,cityColumn,cityPassage,citySupport,isRiverWater,waterLevel}=
 await tsImport('../shanghai/city-surfaces.js',import.meta.url);
const {streetHeight}=await tsImport('../shanghai/city-ground.js',import.meta.url);
const routes=JSON.parse(readFileSync(new URL('../shanghai/routes.json',import.meta.url),'utf8'));
const directory=new URL('../artifacts/city-collision/',import.meta.url);
await mkdir(directory,{recursive:true});

const sampleStep=8,tiles=[],failures=[];
for(const key of districtKeys){
 const [column,row]=key.split('_').map(Number);
 const count={tile:key,samples:0,street:0,water:0,raised:0,unmeasured:0,belowGrade:0};
 for(let z=row*256+sampleStep/2;z<(row+1)*256;z+=sampleStep)
 for(let x=column*256+sampleStep/2;x<(column+1)*256;x+=sampleStep){
  if(x<cityBounds.minX||x>cityBounds.maxX||z<cityBounds.minZ||z>cityBounds.maxZ)continue;
  count.samples++;
  const surface=citySupport(x,z),pavement=streetHeight(x,z);
  if(surface===null)count.unmeasured++;
  else if(surface>=2.75)count.raised++;
  else if(isRiverWater(x,z)&&surface<=waterLevel+.12)count.water++;
  else count.street++;
  if(pavement!==null&&!isRiverWater(x,z)&&citySupport(x,z,pavement-1)<pavement-.001){
   failures.push({tile:key,x,z,reason:'已测绘的干地不可把脚底放到路面以下'});
   count.belowGrade++;
  }
 }
 tiles.push(count);
}

const routesScanned=routes.map(route=>{
 let directlySupported=0,nearWalkable=0;
 for(const [x,z] of route.points){
  if(roadFoot(x,z)){directlySupported++;continue;}
  if([[-3,0],[3,0],[0,-3],[0,3],[-6,0],[6,0],[0,-6],[0,6]].some(([dx,dz])=>roadFoot(x+dx,z+dz)))nearWalkable++;
 }
 return {name:route.name,points:route.points.length,directlySupported,nearWalkable};
});

const world={bounds:cityBounds,ground:(x,z,limit)=>citySupport(x,z,limit)??-20,
 isPlayable:(x,z,radius,y)=>cityPassage(x,z,y)};
const curbTests=roadChecks.map(check=>{
 const player=createMotor(world,new Vector3(...check.start),1.35);
 let steps=0,under=false;
 const visited=[];
 for(const target of [check.end,check.start]){
  for(let i=0;i<140;i++){
   const p=player.position,dx=target[0]-p.x,dz=target[2]-p.z;
   if(Math.hypot(dx,dz)<.16)break;
   player.update(1/60,{moveX:0,moveZ:1},Math.atan2(-dx,-dz));
   const floor=citySupport(p.x,p.z,p.y+.06);
   if(floor===null||p.y<floor-.10)under=true;
   steps++;
  }
  visited.push(player.position.distanceTo(new Vector3(...target))<.20);
 }
 const passed=visited.every(Boolean)&&!under;
 if(!passed)failures.push({id:check.id,reason:'路沿往返碰撞模拟未通过'});
 return {id:check.id,source:check.source,steps,plannedRise:check.rise,passed};
});

const values={sampleStep,tiles,routesScanned,curbTests,failures};
await writeFile(new URL('terrain-grid.json',directory),JSON.stringify(values,null,2));
console.log(JSON.stringify({
 districts:tiles.length,samples:tiles.reduce((sum,tile)=>sum+tile.samples,0),
 streetDistricts:tiles.filter(tile=>tile.street>0).length,
 routePoints:routesScanned.reduce((sum,route)=>sum+route.points,0),
 curbChecks:curbTests.length,issues:failures.length
}));
if(failures.length)process.exitCode=1;
