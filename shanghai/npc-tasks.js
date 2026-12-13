export const npcTalkReach=2.6,npcTalkHeight=1.25;

export const npcTasks=[
 {id:'school-task-placeholder',site:'school',title:'七街中学 · 夜巡委托'}
];

export const listAcceptedNpcTasks=data=>npcTasks.filter(task=>data.acceptedNpcTasks?.[task.id]===true);

export function withinNpcReach(player,npc){
 return Math.abs(player.y-npc.y)<npcTalkHeight&&Math.hypot(player.x-npc.x,player.z-npc.z)<=npcTalkReach;
}
