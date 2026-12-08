import residence from './residence-review.mjs';

export default async function(play){
 const read='shanghai.player';
 await residence(play,{continueTour:true,opening:true,checkIntro:true});
 const actor=(await play.state(read)).cultivation;
 if(actor.stage!==1||!actor.flags.spiritRoot||actor.mp!==30)throw Error('开局炼气境界未写入');
 return {wokeAtHome:true,exitedOnFoot:true,spiritRoot:true,stage:actor.stage};
}
