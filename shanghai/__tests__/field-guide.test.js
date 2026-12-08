import {expect,it} from 'vitest';
import {createStore,evolve,fresh,SAVE_KEY,stats} from '../cultivation-state.js';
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

it('retires active tasks on load and import while keeping the player and free exploration',()=>{
 const legacy=awakened({trackedPlace:'school',contract:'sponsor',office:'dojo',xp:15,
  active:{id:'job-dojo',instance:'legacy'},discoveredRifts:{'rift-stair':true},
  bulletin:[{title:'委托结算',inbox:true},{title:'灵根觉醒',inbox:true}]});
 Object.assign(legacy.flags,{accepted:'dojo','jobwin:dojo':true});
 const original=JSON.stringify(legacy),entries=new Map([[SAVE_KEY,original]]);
 const storage={getItem:key=>entries.get(key),setItem:(key,value)=>entries.set(key,value)};
 const load=()=>createStore(storage,SAVE_KEY,{suspendTasks:true}),store=load();
 const assertRetired=d=>{
  expect(d.flags.accepted).toBeUndefined();
  expect(d.flags['jobwin:dojo']).toBeUndefined();
  expect(d.active).toBeNull();
  expect(d.contract).toBeNull();
  expect(d.trackedPlace).toBeUndefined();
  expect(d.bulletin.map(row=>row.title)).toEqual(['灵根觉醒']);
  expect([d.stage,d.xp,d.credits,d.items]).toEqual([legacy.stage,legacy.xp,legacy.credits,legacy.items]);
 };
 assertRetired(store.data);
 expect(()=>store.apply({type:'accept',id:'dojo'})).toThrow('当前没有开放的任务');
 expect(()=>store.apply({type:'enter',id:'field'})).toThrow('当前没有开放的任务');
 store.apply({type:'trackPlace',id:'rift-stair'});
 expect(load().data.trackedPlace).toBe('rift-stair');
 store.importSave(original);
 assertRetired(store.data);
 expect(store.apply({type:'meditate',hours:'cap'}).xp).toBe(100);
});

it('records a new NPC task only after a nearby visit and explicit acceptance',()=>{
 const id='school-task-placeholder';
 const d=awakened({acceptedNpcTasks:undefined,city:{mode:'street',target:'school',x:115.35,y:0,z:-200.8}});
 const accept={type:'acceptNpcTask',id};
 const visit={type:'cityVisit',id:'school',x:115.35,y:0,z:-204.8};
 expect(()=>evolve(d,accept)).toThrow('请先走到');
 expect(()=>evolve(d,visit)).toThrow('请走到现场');
 const close=evolve(d,{type:'cityMove',id:'school',x:115.35,y:0,z:-202.8});
 expect(()=>evolve(close,accept)).toThrow('请先走到');
 const dialogue=evolve(close,visit);
 expect(dialogue.acceptedNpcTasks).toBeUndefined();
 expect(()=>evolve({...dialogue,city:{...dialogue.city,y:8}},accept)).toThrow('请先走到');
 const moved=evolve(dialogue,{type:'cityMove',id:'school',x:115.35,y:0,z:-200.8});
 expect(()=>evolve(moved,accept)).toThrow('请先走到');
 const records=new Map([[SAVE_KEY,JSON.stringify(dialogue)]]);
 const storage={getItem:key=>records.get(key),setItem:(key,value)=>records.set(key,value)};
 const load=()=>createStore(storage,SAVE_KEY,{suspendTasks:true});
 const store=load();
 expect(()=>store.apply({...accept,id:'unknown'})).toThrow('该任务未开放');
 const accepted=store.apply(accept);
 expect(accepted.acceptedNpcTasks).toEqual({[id]:true});
 expect([accepted.xp,accepted.credits,accepted.items]).toEqual([d.xp,d.credits,d.items]);
 expect(load().data.acceptedNpcTasks).toEqual({[id]:true});
 expect(()=>store.apply(accept)).toThrow('已经接取');
 expect(store.data.acceptedNpcTasks).toEqual({[id]:true});
});
