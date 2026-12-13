import {Time,type EntityHandle,type World} from '@forgeax/engine/ecs';
import {PointLight} from '@forgeax/engine/render';
import {Transform} from '@forgeax/engine/scene';
import {fixtureActivationMargin,nearbyCityLights,type CityLightFixture} from './city-light-fixtures.ts';

type Position=[number,number,number];
type Orientation=[number,number,number,number];
type Slot={id:EntityHandle;fixture:CityLightFixture|undefined;gain:number;candela:number};

const workLamps:CityLightFixture[]=[
 // Reuse the existing capped pool. Neither fixture consumes a slot out of range.
 {key:'qijieli-east',position:[178.71,1.96,-683.4],color:[1,.47,.15],intensity:25,range:6.25,motion:.056},
 {key:'qijieli-west',position:[171.61,1.96,-683.4],color:[1,.47,.15],intensity:25,range:6.25,motion:-.044},
 {key:'night-market-pink',position:[118.1,2.55,-187.8],color:[1,.24,.18],intensity:49,range:9.8,motion:.22},
 {key:'night-market-blue',position:[110.3,2.64,-189.2],color:[.13,.94,.78],intensity:37,range:9,motion:-.19},
 {key:'service-entrance',position:[55.95,2.39,-133.63],color:[1,.52,.19],intensity:27,range:7.1,motion:.09},
];
const workYards:Position[]=[[128,1,198],[-1100,1,249],[-1065,1,249],[-1065,1,214],[-1030,1,249],[163,8,198],[128,1,233],[20,1,340]];
for(const [x,y,z] of workYards)workLamps.push(
 {key:`yard-${x}-${z}-blue`,position:[x-6,y+4.5,z+2],color:[.70,.86,1],intensity:110,range:17,motion:0},
 {key:`yard-${x}-${z}-warm`,position:[x+6,y+4.5,z-4],color:[1,.77,.54],intensity:95,range:17,motion:0},
);

const fadeDuration=320;
const fixtureSpacingSquared=3.1**2;
const distanceSquared=(a:Position,b:Position)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
const workLampSet=new Set(workLamps);

function ease(gain:number){return gain*gain*(3-2*gain);}
function circuitPulse(phase:number){
 const crest=1-Math.abs((phase-Math.floor(phase))*2-1);
 return 2*ease(crest)-1;
}

export function createCityLocalLights(world:World){
 const slots:Slot[]=[];
 let limit=6,lastUpdate=-Infinity,reducedEffects=false;

 function clear(slot:Slot){
  if(!slot.fixture)return;
  world.removeComponent(slot.id,PointLight).unwrap();
  slot.fixture=undefined;slot.gain=0;slot.candela=0;
 }

 return {
  setReducedEffects(reduced:boolean){
   reducedEffects=reduced;
   limit=reduced?2:6;
   for(const slot of slots.slice(limit))clear(slot);
   lastUpdate=-Infinity;
  },
  park(){
   for(const slot of slots)clear(slot);
   lastUpdate=-Infinity;
  },
  update(camera:Position,rotation:Orientation,actor:Position|undefined,animate:boolean,airborne=false){
   const now=performance.now(),elapsed=now-lastUpdate;
   if(elapsed<(reducedEffects?120:80))return;
   lastUpdate=now;
   const [x,y,z,w]=rotation;
   const focus:Position=[
    camera[0]-11*2*(x*z+w*y),
    camera[1]+11*2*(w*x-y*z),
    camera[2]+11*(2*(x*x+y*y)-1)
   ];
   const receiver:Position=actor&&distanceSquared(camera,actor)<24**2?[actor[0],actor[1]+.9,actor[2]]:focus;
   const probes=[camera,focus,receiver];
   const farFocus:Position|undefined=airborne
    ?[2*focus[0]-camera[0],2*focus[1]-camera[1],2*focus[2]-camera[2]]:undefined;
   if(farFocus)probes.push(farFocus);
   const candidates=new Set<CityLightFixture>(workLamps);
   for(const point of probes){
    for(const fixture of nearbyCityLights(point[0],point[2]))candidates.add(fixture);
   }
   const retained=new Set(slots.map(slot=>slot.fixture));
   const ranked:{fixture:CityLightFixture;score:number}[]=[];
   for(const fixture of candidates){
    const {position,range}=fixture;
    const distance=Math.min(
     distanceSquared(position,receiver),
     distanceSquared(position,focus)*1.24,
     distanceSquared(position,camera)*1.35,
     farFocus?distanceSquared(position,farFocus)*1.42:Infinity
    );
    if(distance>(range+fixtureActivationMargin)**2)continue;
    const score=distance/(range*range)-(retained.has(fixture)?.15:0)-(workLampSet.has(fixture)?.16:0);
    ranked.push({fixture,score});
   }
   ranked.sort((a,b)=>a.score-b.score);
   const wanted=new Set<CityLightFixture>();
   for(const {fixture} of ranked){
    if(wanted.size===limit)break;
    let overlaps=false;
    for(const chosen of wanted){
     if(distanceSquared(chosen.position,fixture.position)>=fixtureSpacingSquared)continue;
     overlaps=true;
     break;
    }
    if(!overlaps)wanted.add(fixture);
   }
   const step=Math.min(1,elapsed/fadeDuration);
   // Keep the visible emitters and illumination on the same main circuit.
   const seconds=animate?world.getResource(Time).elapsed:undefined;
   const mainPulse=seconds===undefined?0:circuitPulse(seconds*.10+.08);
   const motionScale=reducedEffects?.42:1;
   const precision=reducedEffects?2:4;
   function output(fixture:CityLightFixture,gain:number){
    const [x,y,z]=fixture.position;
    const drift=seconds===undefined?0:circuitPulse(seconds*.063+x*.13+y*.17+z*.09);
    const pulse=mainPulse*.82+drift*.18;
    return Math.round(fixture.intensity*ease(gain)*(1+fixture.motion*pulse*motionScale)*precision)/precision;
   }
   for(const slot of slots){
    const fixture=slot.fixture;
    if(!fixture)continue;
    const keep=wanted.delete(fixture);
    slot.gain=Math.max(0,Math.min(1,slot.gain+(keep?step:-step)));
    if(slot.gain===0){clear(slot);continue;}
    const candela=output(fixture,slot.gain);
    if(candela!==slot.candela){
     world.set(slot.id,PointLight,{intensity:candela}).unwrap();
     slot.candela=candela;
    }
   }
   for(const fixture of wanted){
    let slot=slots.slice(0,limit).find(slot=>!slot.fixture);
    if(!slot){
     if(slots.length>=limit)break;
     slot={id:world.spawn({component:Transform,data:{}}).unwrap(),fixture:undefined,gain:0,candela:0};
     slots.push(slot);
    }
    slot.fixture=fixture;slot.gain=step;slot.candela=output(fixture,step);
    world.set(slot.id,Transform,{pos:fixture.position}).unwrap();
    world.addComponent(slot.id,{component:PointLight,data:{
     color:fixture.color,intensity:slot.candela,range:fixture.range
    }}).unwrap();
   }
  },
  stats(){
   const active=[];
   for(const {id,fixture} of slots){
    if(!fixture)continue;
    const {intensity:candela,range}=world.get(id,PointLight).unwrap();
    const [x,y,z]=fixture.position;
    active.push({key:fixture.key,x,y,z,candela,range});
   }
   return {limit,active};
  },
  dispose(){for(const {id} of slots)world.despawn(id).unwrap();slots.length=0;},
 };
}
