import {expect,it} from 'vitest';
import {evolve,fresh,stats} from '../cultivation-state.js';
import {quickItem,unreadCount} from '../field-guide-rules.js';

function awakened(extra={}){
 const d=fresh();Object.assign(d,{stage:1,credits:220,learned:['sword'],flags:{awake:true,duel:true,field:true},
  items:{health:2,mana:1,scrap:5},city:{mode:'street',site:'repair',contact:'repair',target:'repair',x:-49,z:75},...extra});
 return d;
}

it('remembers a tracked location without moving and rejects undiscovered rifts',()=>{
 const d=awakened();
 const next=evolve(d,{type:'trackPlace',id:'lab'});
 expect(next.city).toEqual(d.city);
 expect(next.trackedPlace).toBe('lab');
 expect(()=>evolve(d,{type:'trackPlace',id:'rift-stair'})).toThrow('尚未探明');
 expect(evolve({...d,discoveredRifts:{'rift-stair':true}},{type:'trackPlace',id:'rift-stair'}).trackedPlace).toBe('rift-stair');
});

it('preserves legacy quick keys and persists custom and empty slots safely',()=>{
 const d=awakened();
 expect([0,1,2].map(i=>quickItem(d,i))).toEqual(['health','mana',null]);
 let next=evolve(d,{type:'setQuickItem',id:'mana',slot:3});
 next=evolve(next,{type:'setQuickItem',id:null,slot:1});
 expect([0,1,2,3,4].map(i=>quickItem(next,i))).toEqual(['health',null,null,'mana',null]);
 expect(()=>evolve(next,{type:'setQuickItem',id:'scrap',slot:2})).toThrow();
 expect(()=>evolve({...next,active:{id:'rift-stair'}},{type:'setQuickItem',id:'health',slot:2})).toThrow();
});

it('charges real costs for study, crafting and exchange',()=>{
 let d=awakened({mastery:{sword:44}});
 d=evolve(d,{type:'studyTechnique',id:'sword'});
 expect(d.mastery.sword).toBe(52);
 d=evolve(d,{type:'improveTechnique',id:'sword',insight:'power'});
 expect(d.insights.sword).toBe('power');
 d=evolve(d,{type:'workshopCraft',id:'wardCharm'});
 expect(d.items.scrap).toBe(3);
 expect(d.credits).toBe(115);
 const def=stats(d).def;
 d=evolve(d,{type:'equipArtifact',id:'wardCharm'});
 expect(stats(d).def).toBe(def+3);
 expect(()=>evolve(d,{type:'workshopCraft',id:'wardCharm'})).toThrow();
 expect(()=>evolve({...d,city:{mode:'street',site:'school'}},{type:'tradeSupply',id:'health'})).toThrow();
 const bought=evolve(d,{type:'tradeSupply',id:'health'});
 expect(bought.items.health).toBe(d.items.health+1);
 expect(bought.credits).toBe(d.credits-30);
});

it('settles an office assignment, updates contribution and marks real notices read',()=>{
 let d=awakened({city:{mode:'street',site:'dojo',contact:'dojo'}});
 d=evolve(d,{type:'registerOffice',id:'dojo'});
 d=evolve(d,{type:'accept',id:'dojo'});
 d.flags['jobwin:dojo']=true;
 d=evolve(d,{type:'job',id:'dojo'});
 expect(d.officePoints.dojo).toBe(1);
 expect(unreadCount(d)).toBe(2);
 d=evolve(d,{type:'readBulletin'});
 expect(unreadCount(d)).toBe(0);
 expect(d.bulletin).toHaveLength(2);
 d=evolve(d,{type:'waitForShift'});
 expect(d.hours).toBe(16);
 expect(d.bulletin.at(-1).title).toBe('城市换班');
});
