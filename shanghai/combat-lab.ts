import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import {Time,Update,type World} from '@forgeax/engine/ecs';
import {mountLandscape} from './landscape.js';
import portrait from './resident-portrait.webp';
import {createTransferredRuntime} from './transferred/runtime.ts';
import './cultivation.css';
import './journey-hud.css';
import './transferred/trial-hud.css';
import './combat-lab.css';

const scenes=[
  {id:'practice',title:'敌人试炼场',detail:'切换六种敌人，测试招式和命中反馈'},
  {id:'dungeon',title:'回收通道',detail:'多敌人和分波战斗'},
  {id:'memory-cave',title:'记忆洞窟',detail:'洞窟守卫与场景特效'},
  {id:'memory-cave-boss',title:'虚空岛 · 神念首领',detail:'沿岛前进，触发首领成形和招式'},
] as const;
type SceneId=(typeof scenes)[number]['id'];

export function mountCombatLab(world:World,assets:AssetRegistry,canvas:HTMLCanvasElement,requested:string|null){
  const doc=canvas.ownerDocument;
  const ui=doc.getElementById('game-ui')!;
  const releaseScreen=mountLandscape();
  const transfer=createTransferredRuntime(world,assets,canvas,{exitLabel:'返回场景选择',portrait,restartCaveOnEntry:true});
  const menu=doc.createElement('section');
  menu.id='combat-lab';
  menu.setAttribute('aria-labelledby','combat-lab-title');
  menu.innerHTML=`<div class="lab-menu">
    <h1 id="combat-lab-title">战斗调试场</h1>
    <div class="lab-scenes"></div>
    <p class="lab-error" role="status" hidden></p>
  </div>`;
  ui.append(menu);

  const choices=menu.querySelector('.lab-scenes')!;
  const status=menu.querySelector<HTMLParagraphElement>('.lab-error')!;
  const system='shanghai.combat-lab';
  let scene:SceneId=scenes.find(option=>option.id===requested)?.id??'practice';
  let startOnOpen=true,entering=false,disposed=false,error:string|null=null;
  menu.hidden=true;

  function showMenu(){
    menu.hidden=false;
    menu.querySelector<HTMLButtonElement>(`[data-lab-scene="${scene}"]`)?.focus({preventScroll:true});
  }
  async function enter(next:SceneId){
    if(disposed||entering||transfer.active)return;
    entering=true;
    scene=next;
    error=null;
    status.hidden=true;
    menu.hidden=true;
    try{
      if(!await transfer.enter(next)&&!disposed)showMenu();
    }catch(reason){
      if(disposed)return;
      error=reason instanceof Error?reason.message:String(reason);
      status.textContent='场景载入失败。可重新选择场景。'+error;
      status.hidden=false;
      showMenu();
    }finally{
      entering=false;
    }
  }
  for(const option of scenes){
    const button=doc.createElement('button');
    button.type='button';
    button.dataset.labScene=option.id;
    const title=doc.createElement('strong'),detail=doc.createElement('span');
    title.textContent=option.title;
    detail.textContent=option.detail;
    button.append(title,detail);
    button.onclick=()=>{
      if(entering)return;
      const url=new URL(location.href);
      url.searchParams.set('scene',option.id);
      history.replaceState(history.state,'',url);
      void enter(option.id);
    };
    choices.append(button);
  }
  const ascent=doc.createElement('a');
  ascent.href='?play=combat-lab&scene=ascent';
  ascent.innerHTML='<strong>虚空岛 · 镜湖问道</strong><span>御剑破乾坤二印，追入云海，借雷劫斩法相</span>';
  choices.append(ascent);
  const eclipse=doc.createElement('a');
  eclipse.href='?play=combat-lab&scene=eclipse';
  eclipse.innerHTML='<strong>虚空岛 · 蚀日天阙</strong><span>迎战无相镇守，瞬闪反击、破势与归墟</span>';
  choices.append(eclipse);
  const islandPreview=doc.createElement('a');
  islandPreview.href='?play=combat-lab&scene=island-preview';
  islandPreview.innerHTML='<strong>虚空岛 · 场景预览</strong><span>看断崖战台的动态导览，也可从洞口步行进场</span>';
  choices.append(islandPreview);

  const unsubscribe=transfer.onExit(showMenu);
  world.addSystem(Update,{name:system,queries:[],fn:()=>{
    if(startOnOpen){
      startOnOpen=false;
      void enter(scene);
    }
    transfer.tick(world.getResource(Time).delta);
  }}).unwrap();
  return {
    inspect(){
      const transferred=transfer.getState();
      return {mode:'combat-lab',scene,ready:transferred.active&&!transferred.loading,menu:!menu.hidden,error,transferred};
    },
    dispose(){
      disposed=true;
      world.removeSystem(Update,system).unwrap();
      unsubscribe();
      transfer.dispose();
      menu.remove();
      releaseScreen();
    },
  };
}
