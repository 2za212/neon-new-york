export const dungeonName = '副本一 · 回收通道';
export const powerStations = [
  {name:'西侧泵房',mark:'Ⅰ',x:-14,z:-13},
  {name:'东侧继电房',mark:'Ⅱ',x:14,z:-22},
];

// Resolve crowd overlap on the floor after pursuit. Windups stay pinned to their warning.
export function separateDungeonEnemies(agents, move, radii, dt){
  const movable=agent=>['Chase','Idle','Returning'].includes(agent.state);
  for(let i=0;i<agents.length;i++){
    const a=agents[i];if(a.hp<=0)continue;
    for(let j=i+1;j<agents.length;j++){
      const b=agents[j];if(b.hp<=0)continue;
      const dx=a.position.x-b.position.x,dz=a.position.z-b.position.z;
      const distance=Math.hypot(dx,dz),overlap=radii[a.definition.id]+radii[b.definition.id]-distance;
      if(overlap<=0)continue;
      const ma=movable(a),mb=movable(b);if(!ma&&!mb)continue;
      const offset=overlap*Math.min(1,dt*12)/(ma&&mb?2:1);
      const x=distance>1e-5?dx/distance:1,z=distance>1e-5?dz/distance:0;
      if(ma)move(a.position,x*offset,z*offset,a);
      if(mb)move(b.position,-x*offset,-z*offset,b);
    }
  }
}

const enemy = (id, x, z) => ({id, position: {x, y: 0, z}});
// Alternating sides keeps even a five-rat opening spread across the entrance.
const opening = [[-2,7],[2,6.5],[-4.1,5.4],[4.3,5],[0,5],
  [-3,8],[3.3,8],[.8,7.8],[-5.5,7],[5.7,6.7]];
const sorting = [enemy('Patrol',-3.5,-19),enemy('Patrol',3.8,-18),
  enemy('CyberRat',-2.1,-15),enemy('CyberRat',.5,-16.5),enemy('CyberRat',2.8,-15.4)];
const elite = [enemy('Overseer',0,-41)];
const escort = [enemy('CyberRat',-4.2,-38.8),enemy('CyberRat',4.4,-39.2),enemy('Patrol',2.6,-44)];
export const dungeonSectors = [
  {name:'卸货口',triggerZ:9,spawns:opening.map(([x,z])=>enemy('CyberRat',x,z))},
  {name:'分拣线',triggerZ:-9,spawns:sorting},
  {name:'压机房',triggerZ:-31,spawns:[...elite,...escort]},
];

// Emits each batch once. The host suspends this clock during pause and asset loading.
export function createDungeonRun(random = Math.random) {
  const rats = 5 + Math.min(5, Math.floor(random() * 6));
  const total = rats + sorting.length + elite.length + escort.length;
  let sector = 0, phase = 'ready', deployed = 0, elapsed = 0, escortDelay = 0;
  let defeatedBeforeLoad=0, power=0, lastStation=-1;
  function deploy(batch,alive=0) {
    defeatedBeforeLoad=deployed-alive;
    deployed += batch.length;
    return {type:'spawn', batch};
  }
  function start() {
    if (phase !== 'ready') return;
    phase = 'battle';
    return deploy(dungeonSectors[0].spawns.slice(0,rats));
  }
  function update(dt, position, alive, hp) {
    if (['ready','won','lost','error'].includes(phase)) return;
    elapsed += dt;
    if (hp <= 0) {
      phase = 'lost';
      return {type:'defeat'};
    }
    if (phase === 'puzzle') {
      const station=powerStations.findIndex(s=>Math.abs(position?.x-s.x)<=1.12&&Math.abs(position?.z-s.z)<=1.12&&
        Math.abs(position.y??0)<.4);
      if(station===lastStation)return;
      lastStation=station;
      if(station<0||station<power)return;
      if(station>power)return {type:'wrong-station'};
      power++;
      if(power<powerStations.length)return {type:'power-station',power};
      phase='advance';
      return {type:'open-gate'};
    }
    if (phase === 'advance') {
      const z=typeof position==='number'?position:position.z;
      if (z > dungeonSectors[sector+1].triggerZ) return;
      sector++;
      phase = 'battle';
      if (sector === 2) escortDelay = 2.4;
      return deploy(sector === 1 ? sorting : elite,alive);
    }
    if (escortDelay > 0) {
      escortDelay = Math.max(0, escortDelay - dt);
      if (escortDelay === 0) return deploy(escort,alive);
      return;
    }
    if (alive > 0) return;
    if(sector===1){phase='puzzle';return {type:'power-offline'};}
    phase = sector === 2 ? 'won' : 'advance';
    return {type:phase === 'won' ? 'victory' : 'open-gate'};
  }
  function snapshot(alive) {
    return {sector, phase, total, defeated:phase==='error'?defeatedBeforeLoad:deployed-alive, elapsed, rats,power};
  }
  return {start,update,snapshot,get finished(){return phase==='won'||phase==='lost'||phase==='error';},fail(){phase='error';}};
}
