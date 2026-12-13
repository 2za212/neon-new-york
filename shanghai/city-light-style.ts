import type {SkyRGB} from './sky-weather.ts';

// Row numbers are shared with the room uses in city-night.wgsl.
export const fixtureFamilies = {
 residence:      {id:1,power:.44,motion:2,colors:[[1,.43,.16],[.71,.76,1],[1,.68,.33]]},
 shikumen:       {id:2,power:.57,motion:2,colors:[[1,.27,.065],[1,.58,.24],[.96,.40,.16]]},
 arcade:         {id:3,power:1.20,motion:8,colors:[[.86,.19,.35],[.11,.65,.77],[.52,.21,.84],[1,.48,.16]]},
 market:         {id:4,power:1.72,motion:11,colors:[[1,.035,.29],[.44,.33,.94],[.70,.12,1],[.83,.32,.57]]},
 food:           {id:5,power:1.59,motion:9,colors:[[1,.033,.115],[1,.143,.036],[1,.42,.08]]},
 workshop:       {id:6,power:1.18,motion:4,colors:[[.32,.69,.88],[1,.48,.12],[.90,.64,.25]]},
 warehouse:      {id:7,power:1.27,motion:3,colors:[[1,.43,.052],[.43,.73,1],[1,.65,.22]]},
 cold:           {id:8,power:1.37,motion:4,colors:[[.065,.80,.56],[.14,.69,.84],[.32,.88,.72]]},
 communications: {id:9,power:1.57,motion:12,colors:[[.20,.72,1],[.48,.28,1],[.24,.43,1]]},
 civic:          {id:10,power:.87,motion:3,colors:[[.42,.68,.88],[.77,.87,1],[1,.66,.26]]},
} satisfies Record<string,{id:number,power:number,motion:number,colors:SkyRGB[]}>;
export type FixtureUse = keyof typeof fixtureFamilies;
export const fixtureSides = [[0,-1],[1,0],[0,1],[-1,0]] as const;
export const fixtureMotionUnit=.034;

export function fixtureSeed(id:string):number {
 let seed=2166136261;
 for(const letter of id)seed=Math.imul(seed^letter.charCodeAt(0),16777619);
 return seed>>>0;
}

export function fixturePaletteIndex(kind:FixtureUse,use:string,seed:number){
 return kind==='market'&&use.includes('唱片店')
  ?2*((seed>>>9)%2)
  :(seed>>>9)%fixtureFamilies[kind].colors.length;
}

// Lamp mounts and shopfronts measured in the authored street scenes.
export const localCitySpill:readonly [number,number,number,number,number,number,SkyRGB,number,number][]=[
 [118.1,-187.8,0,1,5.4,8.3,[1,.10,.08],1.60,.40],
 [110.3,-189.2,0,1,4.4,6.8,[.13,.78,.86],1.32,-.33],
 [55.95,-133.63,0,1,4.7,6.8,[1,.33,.10],1.15,.18],
 [175.6,-683.3,0,-1,6.4,8.0,[.11,.68,.92],.72,-.11],
 [163.0,-690.1,-.7,-.7,4.4,6.5,[1,.48,.16],.85,.09],
 [107.93,164.15,0,1,14.0,15.0,[.10,.71,.74],1.20,-.24],
 [-72.0,100.5,0,1,6.7,10.2,[1,.38,.11],.82,.12],
 [-65.3,61.8,0,-1,7.6,9.6,[.25,.74,.99],.92,-.14],
];
