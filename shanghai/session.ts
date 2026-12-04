import { defineComponent, Time, Update, type World } from '@forgeax/engine/ecs';

export const Resident = defineComponent('ShanghaiResident', {
  area: {type:'u8',default:0}, x:{type:'f32'}, y:{type:'f32'}, z:{type:'f32'},
  skillMask:{type:'u8'}, casts:{type:'u32'}, health:{type:'u16',default:100}, victories:{type:'u32',default:0},
});
export const Opponent = defineComponent('PearlPatrol', {health:{type:'u16',default:96}});
const skillIds=['rift','flare','fist','gravity','palm','sword','thunder'];
const zones=['','home','street','sky'] as const;
export type Zone = typeof zones[number];
export function installShanghai(world:World){
  const leases=[world.components.register(Resident).unwrap(),world.components.register(Opponent).unwrap()];
  const player=world.spawn({component:Resident,data:{}}).unwrap();
  const patrol=world.spawn({component:Opponent,data:{}}).unwrap();
  let draw:((dt:number,seconds:number)=>void)|undefined,frames=0;
  const readPlayer=()=>world.get(player,Resident).unwrap();
  const readPatrol=()=>world.get(patrol,Opponent).unwrap().health;
  const system='shanghai.city-and-actors';
  world.addSystem(Update,{name:system,queries:[],fn:()=>{
    const clock=world.getResource(Time);frames++;draw?.(clock.delta,clock.elapsed);
  }}).unwrap();
  return {
    attach(fn:typeof draw){draw=fn;},
    advanceForReview(dt:number){world.update(dt).unwrap();},
    get zone(){return zones[readPlayer().area];},
    travel(next:Zone){const index=zones.indexOf(next);if(index<0)throw Error('未知区域');world.set(player,Resident,{area:index}).unwrap();},
    position(x:number,y:number,z:number){world.set(player,Resident,{x,y,z}).unwrap();},
    readPosition(target:{set(x:number,y:number,z:number):unknown}){const p=readPlayer();target.set(p.x,p.y,p.z);},
    cast(id:string){const slot=skillIds.indexOf(id);if(slot<0)throw Error('未知技能 '+id);const p=readPlayer();world.set(player,Resident,{skillMask:p.skillMask|(1<<slot),casts:p.casts+1}).unwrap();},
    get playerHP(){return readPlayer().health;},get npcHP(){return readPatrol();},
    reset(playerMax:number,enemyMax:number){world.set(player,Resident,{health:playerMax}).unwrap();world.set(patrol,Opponent,{health:enemyMax}).unwrap();},
    hurtPlayer(damage:number){world.set(player,Resident,{health:Math.max(0,readPlayer().health-damage)}).unwrap();},
    hitEnemy(damage:number){
      const before=readPatrol(),health=Math.max(0,before-damage);
      world.set(patrol,Opponent,{health}).unwrap();
      if(before>0&&health===0)world.set(player,Resident,{victories:readPlayer().victories+1}).unwrap();
    },
    inspect(){const p=readPlayer();return {casts:p.casts,skillMask:p.skillMask,area:zones[p.area],position:[p.x,p.y,p.z],playerHP:p.health,npcHP:readPatrol(),victories:p.victories,frames};},
    dispose(){draw=undefined;world.removeSystem(Update,system).unwrap();world.despawn(patrol).unwrap();world.despawn(player).unwrap();for(const lease of leases.reverse())lease.dispose();}
  };
}
