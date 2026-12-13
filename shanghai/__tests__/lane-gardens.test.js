import {it,expect} from 'vitest';
import {gardens,gardenObstacle} from '../lane-gardens.ts';
import {cityColumn,cityPassage,flightColumn} from '../city-surfaces.js';
import {streetHeight} from '../city-ground.js';
import {roofLights} from '../roof-lights.ts';
import walkers from '../walkers.json';
import locals from '../street-locals.json';

it('keeps every garden out of pedestrian tracks with a solid base and a flyable canopy',()=>{
 let count=0;
 for(const [key,rows] of Object.entries(gardens)){
  for(const row of rows){
   const [x,y,z,a,seed]=row;
   const height=streetHeight(x,z);
   if(Math.floor(x/256)+'_'+Math.floor(z/256)!==key||!Number.isFinite(a))throw Error('Wrong street '+key);
   if(cityColumn(x,z)>1||Math.abs((height??y)-y)>.18)throw Error('Bad pit '+row);
   if(!gardenObstacle(x,z,true)||cityPassage(x,z,height??y))throw Error('Passable trunk '+row);
   if(flightColumn(x,z)<y+5.2+.24*(seed%6)-.001)throw Error('Missing crown '+row);
   count++;
  }
 }
 expect(count).toBeGreaterThan(500);
 for(const track of walkers)for(const point of track.points){
  if(gardenObstacle(point[0],point[2],true))throw Error('Blocked walker');
 }
 for(const p of locals)if(gardenObstacle(Number(p[0]),Number(p[2]),true))throw Error('Blocked local');
});
it('keeps the upper foliage and trunk aligned across streaming layers',()=>{
 for(const [key,rows] of Object.entries(gardens)){
  function peaks(skyline){
   const {position:p,uv1:u}=roofLights(key,skyline).attributes;
   const corners=[];
   for(let i=0;i<u.length;i+=2)if(u[i]===200)corners.push(p[i*1.5],p[i*1.5+1],p[i*1.5+2]);
   return corners;
  }
  const full=peaks(false);
  expect(full.length).toBe(rows.length*72);
  expect(peaks(true)).toEqual(full);
 }
},30000);
