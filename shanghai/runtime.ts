import type {Plugin} from '@forgeax/engine/plugin';import type {} from '@forgeax/engine/app';
import {installShanghai} from './session.ts';import {nativeRender} from './native-render.ts';
import {startGame} from './play.js';
export const city:Plugin.Object={name:'shanghai-native/world',inject:['world','assets','gameHost'],async apply(ctx){await ctx.effect(async function*(){const sim=installShanghai(ctx.world),render=await nativeRender(ctx.world,ctx.assets!);
 const game=startGame(sim,render);
 const remove=ctx.gameHost?.gameProjection?.registerRead({id:'shanghai.player',title:'上海',description:'原生角色、地段和塔顶战斗',read:()=>({...sim.inspect(),...game.inspect(),nativePose:render.poseSample(),nativeClips:render.clipNames.length,joints:render.jointCount,tiles:render.tileCount,cityDetails:render.detailStats})});
 yield ()=>{if(typeof remove==='function')remove();game.dispose();render.dispose();sim.dispose();};});}};
export const frontend:Plugin.Object={name:'shanghai-native/input',inject:['gameHost'],apply(ctx){ctx.gameHost?.setPointerLockAllowed?.(false);}};
