import {expect,it,vi} from 'vitest';
import {marketStop,directMarket,preloadStreet,splitWalkable,streetKey,visibleSite} from '../first-access.ts';
import venues from '../walkable.json';
import bytes from '../city-district-bytes.json';
import {sevenStreet} from '../arcade.ts';
it('keeps a straight walk on the footpath through the bus bend',()=>{
 const {x,z,yaw}=marketStop;
 for(const step of [0,6.5,13,20]){
  const [xp,zp]=sevenStreet(14.95-step,5.35);
  expect(x-Math.sin(yaw)*step).toBeCloseTo(xp,2);
  expect(z-Math.cos(yaw)*step).toBeCloseTo(zp,2);
 }
});
it('starts the plain market entrance with only local walkable surfaces',()=>{
 const {x,z}=marketStop;
 expect(streetKey(x,z)).toBe('0_-1');
 expect(bytes['0_-1']).toBeGreaterThan(0);
 expect(directMarket('?walk=market','')).toBe(true);
 for(const [search,hash] of [['?walk=market&play=enemy-arena',''],['?walk=market','#views'],['?walk=1','']] as const)
  expect(directMarket(search,hash)).toBe(false);
 const {first,reserve}=splitWalkable(venues,true);
 expect(first.map(m=>m.name)).toEqual(['market']);
 expect(reserve.map(m=>m.name)).toEqual(expect.arrayContaining(['pier','landing','hall']));
 expect(reserve.filter(m=>m.name.startsWith('arena_'))).toHaveLength(56);
 expect(reserve.length).toBeGreaterThan(0);
 expect(new Set([...first,...reserve].map(m=>m.guid)).size).toBe(venues.length);
 expect(splitWalkable(venues,false).first).toEqual(venues);
});
it('reuses only one matching read, falling back after a failure or a quality change',async()=>{
 const read=vi.fn(async()=>47);
 const take=preloadStreet('normal',read);
 expect(await take('normal')).toBe(47);expect(await take('normal')).toBeUndefined();
 expect(read).toHaveBeenCalledOnce();
 const changed=preloadStreet('normal',read);
 expect(await changed('compact')).toBeUndefined();
 expect(await changed('normal')).toBeUndefined();
 const rejected=preloadStreet('full',async()=>{throw new Error('transient');});
 expect(await rejected('full')).toBeUndefined();
});
it('keeps the active route visible across doors and avoids chatter at the horizon',()=>{
 expect(visibleSite(12000,0,12008,3,false)).toBe(true);
 expect(visibleSite(12000,0,138,-186,true)).toBe(false);
 expect(visibleSite(113,-191,138,-186,false)).toBe(true);
 expect(visibleSite(0,0,300,0,true)).toBe(true);
 expect(visibleSite(0,0,300,0,false)).toBe(false);
 expect(visibleSite(0,0,336,0,true)).toBe(false);
});
