import {expect,it} from 'vitest';
import {flightDetailBudget,flightReturnTiles,flightTraffic,highDetailRange,splitFlightTrim} from '../flight-stream.ts';
import sizes from '../city-district-bytes.json';
import lods from '../city-geometry-lods.json';

const MiB=1024*1024;
it('preserves all approaches and avoids waking hidden street blocks during a high orbit',()=>{
 for(const visible of [true,false])for(const heavy of [true,false]){
  expect(highDetailRange(320,-320,visible,heavy)).toBe(true);
  expect(highDetailRange(470,-460,visible,heavy)).toBe(false);
 }
 expect(highDetailRange(372,368,true,true)).toBe(true);
 expect(highDetailRange(372,368,false,true)).toBe(false);
 expect(highDetailRange(451,420,false,false)).toBe(true);
 expect(highDetailRange(568,530,true,false)).toBe(true);
 expect(highDetailRange(568,530,false,false)).toBe(false);
});

it('delays nonessential flight reads and uploads after a late frame and admits work under sustained load',()=>{
 const budget=flightDetailBudget();
 budget.presented(50,89);
 expect(budget.recovering(53)).toBe(true);
 expect(budget.canUpload(54,0)).toBe(true);
 budget.presented(55,784);
 expect(budget.start(60,310,51,240,0,false,0,false)).toBe(false);
 expect(budget.canUpload(63,0)).toBe(false);
 expect(budget.canUpload(64,0)).toBe(true);
 let admitted=0;
 for(let f=70;f<120;f++){
  budget.presented(f,84);
  if(budget.canUpload(f,0))admitted++;
 }
 expect(admitted).toBeGreaterThanOrEqual(3);
 expect(admitted).toBeLessThan(8);
});

it('retains real traffic in front of the flight camera without admitting hidden or airborne trips',()=>{
 const seats=flightTraffic(2);
 const model={road:true};
 const vehicles=[{model,pos:[0,0,112]},{model,pos:[0,0,-100]},{model,pos:[4,0,14]},
  {model:{road:false},pos:[0,0,1]},{model,pos:[0,-1000,2]},{model,pos:[0,0,400]}];
 seats.select(vehicles,0,0,0,1);
 const shown=()=>vehicles.map((_,i)=>i).filter(seats.contains);
 expect(shown()).toEqual([0,2]);
 seats.select(vehicles,0,0,0,-1);
 expect(shown()).toEqual([1,2]);
 seats.select(vehicles,1000,40,0,-1);
 expect(shown()).toEqual([]);
 const moving=[{model,pos:[355,0,0],slot:{}},{model,pos:[355,0,0]}];
 seats.select(moving,0,0,0,1);
 expect(shown()).toEqual([0]);
});

it('can split a large protected road across presentations but never an exposed landing surface',()=>{
 expect(splitFlightTrim(MiB,true,true)).toBe(true);
 expect(splitFlightTrim(MiB,true,false)).toBe(false);
 expect(splitFlightTrim(MiB,false,false)).toBe(true);
 expect(splitFlightTrim(128000,false,true)).toBe(false);
});
const tile=(key:string,x:number,z:number,bytes:number)=>({tile:{key,x,z},source:{bytes}});
const west=tile('-1_-1',-128,-128,lods.districts['-1_-1'].bytes);
const east=tile('0_-1',128,-128,sizes['0_-1']);

it('retains both dense central blocks across the river turn only while there is spare room',()=>{
 const path=[west,east];
 // Camera at the end of the turn and the end of the measured braking run.
 for(const [x,z] of [[-31.3,-765.28],[-72.71,-543.0]]){
  const keep=flightReturnTiles(path,x!,z!,82*MiB);
  expect([...keep]).toEqual(['-1_-1','0_-1']);
 }
 expect(flightReturnTiles(path,0,-500,9*MiB).size).toBe(0);
 expect([...flightReturnTiles(path,-40,-500,23*MiB)]).toEqual(['-1_-1']);
 expect(flightReturnTiles(path,0,-1200,300*MiB).size).toBe(0);
});

it('keeps no more than two return districts or 48 MiB, preserving room for the landing',()=>{
 const tiles=[east,west,tile('huge',0,2,49*MiB),tile('light',0,4,3*MiB),
  tile('near',0,55,26*MiB),tile('other',0,62,24*MiB)];
 for(let i=0;i<=80;i++){
  const keep=flightReturnTiles(tiles,0,0,i*MiB);
  expect(keep.size).toBeLessThanOrEqual(2);
  expect(keep.has('light')).toBe(false);
  const bytes=tiles.reduce((sum,t)=>sum+(keep.has(t.tile.key)?t.source.bytes:0),0);
  expect(bytes).toBeLessThanOrEqual(Math.min(48,i)*MiB);
 }
 expect([...flightReturnTiles(tiles,0,0,80*MiB)]).toEqual(['near','0_-1']);
});

it('uses the quiet tail of braking for the next read without overlapping an upload or pending road',()=>{
 const budget=flightDetailBudget();
 expect(budget.start(15,200,14,190,0,true,25,false)).toBe(false);
 expect(budget.start(15,200,14,190,0,true,3,true)).toBe(false);
 expect(budget.start(15,200,14,190,1,true,3,false)).toBe(false);
 expect(budget.start(15,180,14,190,0,true,3,false)).toBe(false);
 expect(budget.start(13,200,14,190,0,true,3,false)).toBe(false);
 expect(budget.start(15,200,14,190,0,true,3,false)).toBe(true);
 expect(budget.canUpload(16,1)).toBe(false);
 budget.decoded(17);
 expect(budget.canUpload(18,0)).toBe(false);
 expect(budget.start(18,250,14,190,0,false,0,false)).toBe(false);
 expect(budget.canUpload(19,0)).toBe(true);
 expect(budget.start(19,250,14,190,0,false,0,false)).toBe(true);
});
