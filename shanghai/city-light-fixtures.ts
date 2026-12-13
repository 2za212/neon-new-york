import packedFixtures from './city-light-fixtures.json';
import {fixtureFamilies,fixtureMotionUnit,localCitySpill} from './city-light-style.ts';

export type CityLightFixture={
 key:string;
 position:[number,number,number];
 color:[number,number,number];
 /** Light range in metres. */
 range:number;
 /** Point-light intensity in candela. */
 intensity:number;
 /** Signed gain coupled to the visible night circuit. */
 motion:number;
};

const cellSize=32;
export const fixtureActivationMargin=5;
const noLights:readonly CityLightFixture[]=[];
const fixturesByCell=new Map<number,CityLightFixture[]>();
let indexed=false;

const cellKey=(x:number,z:number)=>Math.floor(x/cellSize)*65536+Math.floor(z/cellSize);

function indexFixture(fixture:CityLightFixture){
 const [x,,z]=fixture.position;
 const reach=fixture.range+fixtureActivationMargin;
 for(let cx=Math.floor((x-reach)/cellSize);cx<=Math.floor((x+reach)/cellSize);cx++){
  for(let cz=Math.floor((z-reach)/cellSize);cz<=Math.floor((z+reach)/cellSize);cz++){
   const key=cx*65536+cz;
   const cell=fixturesByCell.get(key);
   if(cell)cell.push(fixture);
   else fixturesByCell.set(key,[fixture]);
  }
 }
}

function indexCityFixtures(){
 const familiesById=new Map(Object.values(fixtureFamilies).map(family=>[family.id,family]));
 for(const [x,y,z,tag,profile] of packedFixtures){
  const family=familiesById.get(tag>>4)!;
  const elevated=(tag&2)!==0;
  const tint=family.colors[(tag>>2)&3]!;
  const damp=elevated?.21:.13;
  const loadingCanopy=profile===1;
  indexFixture({
   key:'facade/'+x+'/'+y+'/'+z,
   position:[x/4,y/4,z/4],
   color:[tint[0]+(1-tint[0])*damp,tint[1]+(1-tint[1])*damp,tint[2]+(1-tint[2])*damp],
   range:loadingCanopy?9.2:(elevated?8.45:8.4)+family.power*1.6,
   // Upper panes have smaller fixtures than the street canopies below them.
   intensity:loadingCanopy?40:(elevated?12:31)+family.power*(elevated?15:32),
   motion:family.motion*fixtureMotionUnit*((tag&1)?-1:1),
  });
 }
 // The first three shared street mounts are registered as authored lamps in the pool.
 const specialMounts=[
  [3,'residential-alley-cyan',2.48,60,9.8],
  [4,'residential-corner-amber',2.55,58,8.2],
  [5,'landing-deck-teal',2.5,103,13],
  [6,'quay-amber',2.7,82,11.1],
  [7,'quay-blue',2.95,77,10.4],
 ] as const;
 for(const [index,key,y,intensity,range] of specialMounts){
  const [x,z,,,,,color,,motion]=localCitySpill[index]!;
  indexFixture({key,position:[x,y,z],color:[...color],range,intensity,motion});
 }
 indexed=true;
}

/** Nearby mount candidates. The light pool applies exact 3D distance and view selection. */
export function nearbyCityLights(x:number,z:number):readonly CityLightFixture[]{
 if(!indexed)indexCityFixtures();
 return fixturesByCell.get(cellKey(x,z))??noLights;
}
