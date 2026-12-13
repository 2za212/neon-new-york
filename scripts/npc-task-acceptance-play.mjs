import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {evolve,fresh,SAVE_KEY} from '../shanghai/cultivation-state.js';
import {SITES} from '../shanghai/city-cultivation.js';

const read='shanghai.player',taskId='school-task-placeholder',taskTitle='七街中学 · 夜巡委托';

export default async function(play){
 const {page}=play,school=SITES.school;
 const button=name=>page.getByRole('button',{name,exact:true});
 const state=()=>play.state(read);
 const slot='npc-offer-'+randomUUID(),key=SAVE_KEY+'.'+slot;
 let save=evolve(fresh(),{type:'leaveHome'});
 save=evolve(save,{type:'cityMove',id:school.id,x:school.x,y:0,z:school.z+4});
 await page.evaluate(({key,slot,save})=>{
  const url=new URL(location.href);url.searchParams.set('play','cultivation');url.searchParams.set('cultivation-slot',slot);
  history.replaceState(null,'',url);localStorage.setItem(key,JSON.stringify(save));
 },{key,slot,save});
 const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 const journal=page.getByRole('dialog',{name:'任务',exact:true});
 const dialogue=page.getByRole('dialog',{name:/周岚/});
 const waitStreet=()=>play.waitFor(s=>s.ready&&s.city?.nearest==='school'&&!s.cultivation.active,{read,timeoutMs:120000});

 async function emptyJournal(){
  await button('任务').click();
  await journal.getByText('暂无任务',{exact:true}).waitFor();
  assert.equal(await journal.getByText(taskTitle,{exact:true}).count(),0);
  await journal.getByRole('button',{name:'关闭',exact:true}).click();
 }
 await play.reload();await waitStreet();
 await play.step('到场前任务栏为空，远处不能交谈',async()=>{
  assert.equal(await button('与周岚交谈').isVisible(),false);
  await emptyJournal();
  const {position:before}=await state();
  await page.keyboard.down('KeyW');
  try{
   for(let i=0;i<16&&!(await button('与周岚交谈').isVisible());i++)await play.advance(.12,{read});
  }finally{await page.keyboard.up('KeyW');}
  await button('与周岚交谈').waitFor({timeout:12000});
  assert.ok((await state()).position[2]<before[2]-1);
 });
 await play.step('对话和离开都不会自动接取',async()=>{
  await button('与周岚交谈').click();
  await dialogue.getByText(taskTitle,{exact:true}).waitFor();
  await play.screenshot('npc-task-offer');
  assert.equal((await saved()).acceptedNpcTasks,undefined);
  await dialogue.getByRole('button',{name:'结束交谈',exact:true}).click();
  await emptyJournal();
  await button('与周岚交谈').click();
 });
 await play.step('点击接受后写入任务栏，刷新保留',async()=>{
  await dialogue.getByRole('button',{name:'接受',exact:true}).click();
  await dialogue.getByText('已接取',{exact:true}).waitFor();
  assert.equal(await dialogue.getByRole('button',{name:'接受',exact:true}).count(),0);
  assert.deepEqual((await saved()).acceptedNpcTasks,{[taskId]:true});
  await dialogue.getByRole('button',{name:'查看任务',exact:true}).click();
  await journal.getByText(taskTitle,{exact:true}).waitFor();
  await play.screenshot('accepted-npc-task');
  assert.equal(await journal.getByText('暂无任务',{exact:true}).count(),0);
  await play.reload();await waitStreet();
  await button('任务').click();
  assert.equal(await journal.getByText(taskTitle,{exact:true}).count(),1);
  await journal.getByRole('button',{name:'关闭',exact:true}).click();
  await button('与周岚交谈').click();
  await dialogue.getByText('已接取',{exact:true}).waitFor();
  assert.equal(await dialogue.getByRole('button',{name:'接受',exact:true}).count(),0);
  await dialogue.getByRole('button',{name:'结束交谈',exact:true}).click();
 });
 return {manualAcceptance:true,retainedOnReload:true,noDuplicate:true,taskId};
}
