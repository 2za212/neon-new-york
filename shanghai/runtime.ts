import type {Plugin} from '@forgeax/engine/plugin';import type {} from '@forgeax/engine/app';
import {createTransferredRuntime} from './transferred/runtime.ts';
export const city:Plugin.Object={name:'shanghai-native/world',inject:['world','assets','gameHost'],async apply(ctx){await ctx.effect(async function*(){
 const canvas=ctx.gameHost?.canvas;if(!(canvas instanceof HTMLCanvasElement))throw Error('上海角色与副本需要当前原生画布');
 const query=new URLSearchParams(location.search);
 if(query.get('play')==='combat-lab'){
  const scene=query.get('scene');
  const lab=scene==='ascent'
   ?(await import('./ascent/ascent.ts')).mountAscent(ctx.world,ctx.assets!,canvas)
   :scene==='eclipse'
   ?(await import('./eclipse/battle.ts')).mountEclipse(ctx.world,ctx.assets!,canvas)
   :scene==='island-preview'
   ?(await import('./island-preview.ts')).mountIslandPreview(ctx.world,ctx.assets!,canvas)
   :(await import('./combat-lab.ts')).mountCombatLab(ctx.world,ctx.assets!,canvas,scene);
  const remove=ctx.gameHost?.gameProjection?.registerRead({id:'shanghai.player',title:'战斗调试场',description:'独立战斗场景与特效状态',read:lab.inspect});
  yield ()=>{if(typeof remove==='function')remove();lab.dispose();};
  return;
 }
 const [{installShanghai},{nativeRender},{startGame},{createGraphicsProfile},{directMarket},{completedCityMeshReads,startCityMeshReader}]=await Promise.all([
  import('./session.ts'),import('./native-render.ts'),import('./play.js'),
  import('./graphics-profile.ts'),import('./first-access.ts'),import('./city-mesh-reader.ts'),
 ]);
 const graphics=createGraphicsProfile(document.getElementById('app'));
 const sim=installShanghai(ctx.world),stopCityMeshReader=startCityMeshReader(ctx.assets!);
 const opening=directMarket(location.search,location.hash);
 const render=await nativeRender(ctx.world,ctx.assets!,!graphics.fullPresentation,opening,graphics.pacedStreaming).catch(error=>{stopCityMeshReader();throw error;});
 render.setGraphicsProfile(graphics.pacedStreaming,graphics.fullPresentation);
 const transferred=createTransferredRuntime(ctx.world,ctx.assets!,canvas,{projectPosition:render.projectPosition,setResidentReplaced:render.setResidentReplaced});
 const game=startGame(sim,render,{graphics,transferred});
 const remove=ctx.gameHost?.gameProjection?.registerRead({id:'shanghai.player',title:'上海',description:'原生角色、地段和塔顶战斗',read:()=>({...sim.inspect(),...game.inspect(),nativePose:render.poseSample(),nativeClips:render.clipNames.length,joints:render.jointCount,tiles:render.tileCount,cityDetails:render.detailStats,
  transferred:transferred.getState(),cameraPosition:render.cameraPosition??null,localLights:render.localLightStats,
  cityMeshWorkerReads:completedCityMeshReads(ctx.assets!),startup:render.startup,
  graphics:{mode:graphics.mode,mobile:graphics.mobile,reduced:graphics.reduced,fullPresentation:graphics.fullPresentation,renderLimit:graphics.renderLimit}})});
 yield ()=>{if(typeof remove==='function')remove();game.dispose();transferred.dispose();render.dispose();stopCityMeshReader();sim.dispose();graphics.dispose();};});}};
export const frontend:Plugin.Object={name:'shanghai-native/input',inject:['gameHost'],apply(ctx){ctx.gameHost?.setPointerLockAllowed?.(false);}};
