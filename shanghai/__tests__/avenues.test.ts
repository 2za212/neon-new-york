import {expect,it} from 'vitest';
import {fittingRange,flightHandoff,keepApproach} from '../flight-stream.ts';
import {entryBlock} from '../first-access.ts';
import {awning,windowLight} from '../front-light.ts';
import streets from '../sidewalk-life.json';
import signs from '../arcade-sites.json';
import fronts from '../occupied-fronts.json';

it('always admits a landing, the local floor and the visible elevated approach',()=>{
 expect(entryBlock(true,900,-900,false)).toBe(true);
 expect(entryBlock(false,310,-310,false)).toBe(true);
 expect(entryBlock(false,430,430,true)).toBe(true);
 expect(entryBlock(false,430,-430,true)).toBe(false);
 expect(entryBlock(false,460,460,false)).toBe(false);
});
it('keeps the flight turn cheap and delays optional uploads on braking',()=>{
 const queue=flightHandoff();
 queue.brake(100);
 expect(queue.eligible(108)).toBe(false);
 expect(queue.eligible(109)).toBe(true);
 queue.note(110);
 expect(queue.eligible(113)).toBe(false);
 expect(queue.eligible(114)).toBe(true);
 queue.reset();expect(queue.eligible(1)).toBe(true);
 expect(fittingRange(true,false,0,61,0)).toBe(false);
 expect(fittingRange(true,true,0,61,0)).toBe(true);
 expect(fittingRange(false,true,37,36,0)).toBe(false);
});
it('uses only spare bytes for the nearest return path',()=>{
 const unit=1024*1024;
 const retiring=[12,11,10,3,3,3,3,3,3,3,.5].map((n,i)=>({
  tile:{x:i*80,z:0,key:String(i)},source:{bytes:n*unit}
 })).reverse();
 expect([...keepApproach(retiring,0,0,0)]).toEqual([]);
 expect([...keepApproach(retiring,0,0,14*unit)]).toEqual(['0','10']);
 expect([...keepApproach(retiring,0,0,60*unit)]).toEqual(['0','1','3','4','5','6','10']);
});
it('keeps all folded canopies clear of lettering and pedestrians',()=>{
 let count=0;
 for(const r of Object.values(fronts))for(let i=0;i<r.length;i+=9){
  const kind=r[i+7]!,seed=r[i+8]!,w=r[i+5]!,h=r[i+4]!+r[i+6]!;
  if(awning(kind,seed,w,h)<0)continue;
  if(windowLight(kind,seed,w,h).label>=0||h-.152<2.4)throw Error('blocked frontage');
  count++;
 }
 expect(count).toBeGreaterThan(1400);
});
it('extends connected neighbourhood paths beyond the showcase blocks',()=>{
 expect(streets.routes.length).toBeGreaterThan(100);
 expect(streets.locals.length).toBeGreaterThan(300);
 for(const r of streets.routes){
  let length=0;
  r.points.slice(1).forEach((p,i)=>{
   const q=r.points[i]!,d=Math.hypot(p[0]!-q[0]!,p[2]!-q[2]!);
   if(d>.52||Math.abs(p[1]!-q[1]!)>.2)throw Error('disconnected pavement');
   length+=d;
  });
  expect(Math.abs(length-r.length)).toBeLessThan(.08);
 }
});

it('keeps the west workshop shop name clear without increasing its obstacle height',()=>{
 const board=signs['-3_2'].find(s=>Math.abs(s[0]!+530.7579)<.001)!;
 expect(board[4]!-.139).toBeGreaterThan(4.57);
 expect(board[4]!+board[6]!).toBeCloseTo(10.18);
});
