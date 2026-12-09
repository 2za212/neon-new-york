import type {Piece} from './static-props.ts';

type Finish={body:string;inset:string;strips:number};
type EntranceStop={id:string;x:number;z:number;yaw:number};

const stone={body:'#726a61',inset:'#b29773',strips:1};
const civic={body:'#607772',inset:'#b9c8a2',strips:2};
const market={body:'#7e6267',inset:'#d7a885',strips:2};
const cold={body:'#426c68',inset:'#91bead',strips:2};
const freight={body:'#58646a',inset:'#c59658',strips:3};
const utility={body:'#575f77',inset:'#95a2bd',strips:2};
const river={body:'#506d72',inset:'#8ebfc1',strips:3};

const finishes:Readonly<Record<string,Finish>>={school:civic,terrace:stone,lab:utility,dojo:stone,
 cargo:freight,island:freight,eastport:freight,westport:freight,fish:market,
 cold,northcold:cold,repair:freight,radio:utility,station:utility,fire:freight,
 viaduct:utility,tide:river,sea:river,tower:utility,nav:river,telecom:utility,
 crew:stone,workers:stone,inland:stone,westfreight:freight,eastfreight:freight,
 westpier:river,eastpier:river};

// The route solver supplies the accessible side of each surveyed entrance.
// Keep the finish inside that approach and conform each small piece to the floor.
export function entranceFinishes(stops:Readonly<Record<string,EntranceStop>>,
 height:(x:number,z:number)=>number|null,wall:(x:number,z:number)=>boolean):Piece[]{
 const pieces:Piece[]=[];
 for(const site of Object.values(stops)){
  const finish=finishes[site.id];
  if(!finish)continue;
  const {x,z,yaw}=site;
  const along=[Math.sin(yaw),Math.cos(yaw)],side=[along[1],-along[0]];
  const rotation:Piece['rotation']=[0,Math.sin(yaw/2),0,Math.cos(yaw/2)];
  function point(across:number,forward:number):[number,number]{
   return [x+side[0]*across+along[0]*forward,z+side[1]*across+along[1]*forward];
  }
  function strip(across:number,forward:number,width:number,length:number,color:string){
   const [mx,mz]=point(across,forward),y=height(mx,mz);
   if(y===null)return;
   for(const a of [-width*.5,width*.5])for(const b of [-length*.5,length*.5]){
    const [px,pz]=point(across+a,forward+b),ground=height(px,pz);
    if(wall(px,pz)||ground===null||Math.abs(ground-y)>.058)return;
   }
   pieces.push({kind:'box',position:[mx,y+.014,mz],rotation,scale:[width,.016,length],color});
  }
  const span=finish===freight||finish===river ? .92 : .72;
  for(const edge of [-span,span]){
   strip(edge,.95,.14,1.44,finish.body);
   for(let i=0;i<finish.strips;i++)strip(edge,.48+.37*i,.105,.17,finish.inset);
  }
  strip(0,.28,span*1.70,.26,finish.body);
 }
 return pieces;
}

const roomFinishes:Readonly<Record<string,readonly [string,string]>>={
 school:['#a39073','#d1bf9b'],dojo:['#936e60','#ca9f81'],lab:['#627d80','#a3c8ba'],
 cargo:['#87694c','#c6a16e'],island:['#597c70','#94bdab'],station:['#6e665d','#d1a976'],
 viaduct:['#637b81','#95bac1'],clinic:['#678277','#a6cea8'],tower:['#715d7f','#b29bc7'],
 sky:['#636b8c','#b9a6c1'],facility:['#697887','#bba482'],core:['#765f76','#c2a3b7'],
};

// Flush-painted threshold and aisle ends on the existing arena floors.
export function arenaFinishes(theme:string){
 const finish=roomFinishes[theme];
 if(!finish)return [];
 const [panel,edge]=finish;
 const parts=[{x:0,z:6.66,w:2.10,d:.31,color:panel},{x:0,z:6.85,w:2.17,d:.044,color:edge}];
 for(const x of [-1.14,1.14]){
  parts.push({x,z:5.46,w:.082,d:1.72,color:panel});
  parts.push({x,z:4.52,w:.16,d:.29,color:edge},{x,z:6.34,w:.16,d:.29,color:edge});
 }
 return parts;
}
