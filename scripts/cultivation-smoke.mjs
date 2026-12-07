import residence from './residence-review.mjs';

export default async function(play){
 const read='shanghai.player';
 await residence(play,{continueTour:true,opening:true,checkIntro:true});
 const actor=(await play.state(read)).cultivation;
 if(actor.stage!==1||!actor.flags.spiritRoot)throw Error('天台觉醒未保存');
 return {wokeAtHome:true,walkedToTower:true,rodeLift:true,meditated:true,skyOmen:true,spiritRoot:true,stage:actor.stage};
}
