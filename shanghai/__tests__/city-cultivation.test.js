import {describe,it,expect} from 'vitest';
import {streetHeight as height} from '../city-ground.js';
import walls from '../street-walls.json';
import {CITY_SITES,CITY_RECIPES,resolveStops} from '../city-cultivation.js';
import {createBattle} from '../cultivation-battle.js';
import {createStore,evolve,fresh} from '../cultivation-state.js';
import {goldenQuest,requireExpedition} from '../golden-route.js';
const bits=Buffer.from(walls.bits,'base64');
function wall(x,z){const i=Math.round((x-walls.x)/walls.step),j=Math.round((z-walls.z)/walls.step);return i>=0&&j>=0&&i<walls.width&&j<walls.height&&!!(bits[j*walls.width/8+(i>>3)]&(1<<(i&7)));}
describe('全城修行',()=>{
 it('每个工位在实景步行网格上都有连续的到站路段',()=>{
  const stops=resolveStops(height,wall);expect(Object.keys(stops)).toHaveLength(CITY_SITES.length);
  for(const s of Object.values(stops)){expect(s.arrival.every(Number.isFinite),s.label).toBe(true);expect(Math.hypot(s.x-s.arrival[0],s.z-s.arrival[2])).toBeCloseTo(4);}
 });
 it('陈岑协战保留同一只首领的血量，并派出可受击的队友',()=>{
  const d={...fresh(),stage:3,hp:180,mp:55};
  const solo=createBattle(d,'boss'),partner=createBattle(d,'boss',{coop:true});
  expect(solo.enemies[0].hp).toBe(1800);expect(partner.enemies[0].hp).toBe(solo.enemies[0].hp);
  expect(solo.ally).toBeNull();expect(partner.ally.hp).toBeGreaterThan(0);
 });
 it('跨预览地址导入旧角色，拒绝残缺文件，保留替换前备份',()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},store=createStore(storage,'role');
  store.apply({type:'film'});const old=map.get('role');
  expect(()=>store.importSave('{"stage":4}')).toThrow();expect(map.get('role')).toBe(old);
  const role=fresh();role.stage=4;role.city={site:'lab',known:{eastport:true},mode:'activity'};
  store.importSave(JSON.stringify(role));expect(map.get('role.backup')).toBe(old);
  expect(createStore(storage,'role').data.city.known.eastport).toBe(true);
 });
 it('现场取证、制备、刷新与消耗后的任务接续',()=>{
  for(const stage of [3,6,9]){
    let d={...fresh(),stage,contract:'sponsor',credits:1800,flags:{chapter:true,goldenBrief:true},wins:['g-river','g-grid','g-viaduct','g-clinic',...(stage===9?['g-crystal']:[])]};
    const apply=(type,id,more={})=>{d=evolve(d,{type,id,...more});};
    const visit=id=>{const {x,z}=CITY_SITES.find(s=>s.id===id);apply('cityMove',id,{x,z});apply('cityVisit',id,{x,z});};
    for(const r of CITY_RECIPES.filter(r=>r.stage===stage)){visit(r.at);expect(()=>apply('cityMake',r.id)).toThrow();visit(r.from);apply('cityProof',r.id);
     visit(r.at);apply('cityMake',r.id);expect(d.items[r.id]).toBe(1);expect(()=>apply('cityMake',r.id)).toThrow();d=JSON.parse(JSON.stringify(d));}
    if(stage===3){expect(d.samples).toHaveLength(3);expect(d.wins).not.toContain('boss');continue;}
    const boss=stage===6?'g-crystal':'g-golden';expect(requireExpedition(d,boss)).toBeTruthy();
    expect(goldenQuest(d)).toBe(stage===6?20:27);d.wins.push(boss);d.items[stage===6?'crystalCore':'danEmbryo']=1;d.xp=stage===6?900:2100;
    apply('advanceRealm');expect(goldenQuest(d)).toBe(stage===6?23:29);
  }
 });
});