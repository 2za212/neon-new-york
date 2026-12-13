import {createTransferredRuntime} from './transferred/runtime.ts';
import type {Plugin} from '@forgeax/engine/plugin';import type {} from '@forgeax/engine/app';
import {installShanghai} from './session.ts';import {nativeRender} from './native-render.ts';
import {startGame} from './play.js';
import {createGraphicsProfile} from './graphics-profile.ts';
import {directMarket} from './first-access.ts';
import {completedCityMeshReads,startCityMeshReader} from './city-mesh-reader.ts';
export const city:Plugin.Object={name:'shanghai-native/world',inject:['world','assets','gameHost'],async apply(ctx){await ctx.effect(async function*(){
 const graphics=createGraphicsProfile(document.getElementById('app'));
 const sim=installShanghai(ctx.world),stopCityMeshReader=startCityMeshReader(ctx.assets!);
 const opening=directMarket(location.search,location.hash);
 const render=await nativeRender(ctx.world,ctx.assets!,!graphics.fullPresentation,opening,graphics.pacedStreaming).catch(error=>{stopCityMeshReader();throw error;});
 render.setGraphicsProfile(graphics.pacedStreaming,graphics.fullPresentation);
 const canvas=ctx.gameHost?.canvas;if(!(canvas instanceof HTMLCanvasElement))throw Error('上海场景需要原生画布');
 const transferred=createTransferredRuntime(ctx.world,ctx.assets!,canvas,{projectPosition:render.projectPosition,setResidentReplaced:render.setResidentReplaced});
 const game=startGame(sim,render,{graphics,transferred});
 const remove=ctx.gameHost?.gameProjection?.registerRead({id:'shanghai.player',title:'上海',description:'原生角色、地段和塔顶战斗',read:()=>({...sim.inspect(),...game.inspect(),nativePose:render.poseSample(),nativeClips:render.clipNames.length,joints:render.jointCount,tiles:render.tileCount,cityDetails:render.detailStats,
  transferred:transferred.getState(),cameraPosition:render.cameraPosition??null,localLights:render.localLightStats,
  cityMeshWorkerReads:completedCityMeshReads(ctx.assets!),startup:render.startup,
  graphics:{mode:graphics.mode,mobile:graphics.mobile,reduced:graphics.reduced,fullPresentation:graphics.fullPresentation,renderLimit:graphics.renderLimit}})});
 yield ()=>{if(typeof remove==='function')remove();game.dispose();transferred.dispose();render.dispose();stopCityMeshReader();sim.dispose();graphics.dispose();};});}};
export const frontend:Plugin.Object={name:'shanghai-native/input',inject:['gameHost'],apply(ctx){ctx.gameHost?.setPointerLockAllowed?.(false);}};
