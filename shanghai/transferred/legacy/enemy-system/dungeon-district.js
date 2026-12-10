import * as T from 'three';
import {createArchitectureBatch} from '../nyc-geometry.js';
import {createSignTexture} from '../nyc-materials.js';
import {voxelBay,finishVoxelBays} from '../nyc-fulton-modules.js';
import {powerStations} from './dungeon.js';

const palette={
  asphalt:'#384047',paver:'#74716c',brick:'#925642',brickBrown:'#765147',stone:'#a89c8c',
  curbStone:'#ada08a',metal:'#54666c',rubber:'#27343c',glass:'#345563',warmWindow:'#deb880',
  coolWindow:'#9bc1bf',yellow:'#dcab5d',white:'#d6cbb5',cyan:'#7ce5d5',lamp:'#f8c881',
  trim:'#bcb09c',freightTimber:'#956d54',castEnamel:'#577779',green:'#426960',
};

// Headless collision tests can build the same city geometry without a canvas.
let fallback;
function testMaterials(){
  return fallback??=Object.fromEntries(Object.entries(palette).map(([key,color])=>{
    const m=new T.MeshStandardMaterial({color,vertexColors:true});
    m.name=key;m.userData.frontImage=true;return [key,m];
  }));
}

export const districtBounds={minX:-21,maxX:21,minZ:-66,maxZ:21};
const streets=[
  {from:-6,to:21,half:11.25},
  {from:-27,to:-6,half:18},
  {from:-31,to:-27,half:11.25},
  {from:-66,to:-31,half:21},
];

export function buildDungeonDistrict(scene,cityMaterials,collider,walkSurfaces){
  const mats=cityMaterials??testMaterials();
  const batch=createArchitectureBatch(scene,mats,48),B=batch.box,L=batch.beam;
  function block(name,mat,x,y,z,w,h,d,tint){
    B(mat,x,y,z,w,h,d,tint);collider(name,x,y,z,w,h,d);
  }
  function sign(title,sub,x,y,z,width,height,angle=0,color='#9edbcf'){
    B('rubber',x,y,z,width+.15,height+.16,.18,0xffffff,angle);
    if(typeof document==='undefined')return;
    const texture=createSignTexture(title,sub,color,false,width/height);
    const mat=new T.MeshBasicMaterial({map:texture});
    const panel=new T.Mesh(new T.PlaneGeometry(width,height),mat);
    panel.name=title;panel.rotation.y=angle;panel.position.set(x+.10*Math.sin(angle),y,z+.10*Math.cos(angle));scene.add(panel);
  }
  // The playable outline actually widens and narrows with the loading docks.
  // The solid mass behind each frontage joins the flanking gate bulkheads.
  B('asphalt',0,-.32,-22.5,44,.64,89);
  for(const band of streets){
    for(const side of [-1,1]){
      const depth=band.to-band.from,center=(band.from+band.to)/2,x=side*band.half;
      const w=26-band.half;
      block('仓房外墙','brickBrown',x+side*w/2,2.8,center,w,5.6,depth,0xcac0b6);
      B('paver',x-side*1.45,.026,center,2.9,.052,depth-.08,0xdcd4c1);
      B('curbStone',x-side*2.92,.065,center,.13,.13,depth-.16);
      for(let z=band.from+2;z<band.to-1;z+=4.8){
        B('metal',x-side*.12,2.75,z,.24,5.5,.35);
        B('trim',x-side*.10,.47,z,.32,.93,.55);
      }
    }
  }
  block('南侧入口楼基','brickBrown',0,3.2,23,52,6.4,4);
  block('广场北侧厂房','brick',0,4.8,-69,52,9.6,6);

  // Street-facing warehouse bays use the recessed sash and castings of the Fulton district.
  function facade(side,edge,z,len,height,variant){
    const face=side*edge,angle=side<0?Math.PI/2:-Math.PI/2;
    const X=(inward)=>face-side*inward;
    B(variant%2?'brick':'brickBrown',X(-3.35),height/2,z,6.7,height,len,variant%2?0xcdad97:0xb3c4c4);
    B('trim',X(-3.08),height,z,6.95,.31,len+.28);
    B('metal',X(-3.20),height+.30,z,6.64,.29,len+.13);
    const bays=Math.max(2,Math.floor(len/3.6)),pitch=len/bays;
    for(let i=0;i<bays;i++){
      const v=z-len/2+pitch*(i+.5);
      for(let y=4.45;y+2<height;y+=3.1){
        voxelBay(scene,variant%2?'foundry':'dock',[X(.08),y,v],angle,2.8,2.73,.65);
        B((i+variant+Math.floor(y))%3===0?'warmWindow':'coolWindow',X(.07),y+1.31,v,.10,1.90,1.65);
        B('metal',X(.21),y+1.35,v,.12,.065,1.65);
        B('metal',X(.21),y+1.38,v,.12,1.94,.067);
      }
      if(i%3===1){
        B('metal',X(.09),2.08,v,.18,3.65,pitch*.84);
        for(let j=0;j<8;j++)B('castEnamel',X(.22),.60+j*.39,v,.12,.20,pitch*.79,0x9fb3b0);
        B('lamp',X(.28),4.02,v,.16,.11,1.25);
      }else{
        B('glass',X(.09),2.35,v,.16,2.8,pitch*.79);
        B('metal',X(.24),2.49,v,.18,.12,pitch*.82);
        B('metal',X(.24),2.34,v,.18,2.85,.10);
        B('stone',X(.25),.95,v,.32,.20,pitch*.87);
      }
    }
    // Roof water tanks and staggered risers keep the sky line irregular.
    const tankZ=z-len*.25;
    for(const dz of [-.94,.94])for(const dx of [-.85,.85])
      B('metal',X(-3.4)+dx,height+.95,tankZ+dz,.16,1.8,.16);
    for(let i=0;i<3;i++){
      B('freightTimber',X(-3.4),height+2.7,tankZ,2.8,2.15,1.47,0xd0aa86,i*Math.PI/3);
      for(const h of [1.85,3.24])B('metal',X(-3.4),height+h,tankZ,2.84,.13,1.51,0xffffff,i*Math.PI/3);
      B('metal',X(-3.4),height+3.85,tankZ,2.54,.30,1.30,0xb2a193,i*Math.PI/3);
    }
    B('metal',X(.34),height/2,z+len*.44,.27,height-.25,.27,0xb9a085);
  }
  for(const [side,edge,z,len,height,i] of [
    [-1,11.25,12,16,10.4,0],[1,11.25,11,18,14.2,1],[-1,11.25,-1,9,13.6,3],[1,11.25,-2,7.5,8.4,2],
    [-1,18,-16.4,19.5,11,1],[1,18,-16.5,20,13.4,2],
    [-1,21,-40,17,15.8,2],[-1,21,-58,18,10.4,3],[1,21,-40,18,9.5,1],[1,21,-58,18,15.2,0],
  ])facade(side,edge,z,len,height,i);
  // Rear street silhouettes are visible through the gantries and from the two alleys.
  for(let i=0;i<12;i++){
    const x=-49+i*8.4,z=-80-(i%3)*4,h=9+(i*7%17);
    B(i%2?'brickBrown':'stone',x,h/2,z,7.5,h,8,0x93a2aa);
    for(let y=3.8;y<h-1;y+=3.1)for(const u of [-2.2,0,2.2])
      B((i+Math.round(y))%4?'glass':'warmWindow',x+u,y,z+4.06,1.08,1.46,.10);
    B('metal',x,h+.17,z,7.9,.34,8.4);
  }
  function crate(x,z,w=1.7,base=0){
    B('freightTimber',x,base+.7,z,w,1.40,1.40);
    for(const sign of [-1,1]){
      B('metal',x+sign*w*.34,base+.71,z,.08,1.42,1.44);
      L('freightTimber',[x-w*.44,base+.15,z+sign*.72],[x+w*.44,base+1.22,z+sign*.72],.17,.05,0xe8c7a1);
    }
  }
  for(const x of [-8.35,8.35]){
    const s=Math.sign(x);
    block('卸货台','metal',x,.76,6.5,3.08,1.52,5.3,0x98aaa9);
    for(const dz of [-1.42,1.42])crate(x,6.5+dz,1.94,1.52);
    for(const u of [-1.35,1.35])for(const v of [-2.35,2.35])
      B('metal',x+u,2.48,6.5+v,.16,4.85,.16);
    B('green',x,4.96,6.5,3.5,.27,5.70);
    B('lamp',x-s*1.75,4.80,6.5,.08,.09,4.3);
  }
  for(const z of [-1.6,-24])for(const x of [-6,6]){
    block('侧向闪避掩体','metal',x,.85,z,1.7,1.7,3,0x7c9a98);
    B('castEnamel',x,1.72,z,1.85,.12,3.13,0xcbbb9b);
    for(const dz of [-1.1,1.1]){
      B('yellow',x,.85,z+dz,1.76,1.7,.12);
      B('rubber',x,1.78,z+dz,1.8,.06,.12);
    }
  }
  for(const side of [-1,1]){
    const x=side*10.4,z=side<0?-19:-14;
    block('分拣运输机','green',x,.77,z,2.68,1.54,6.0,0xc1beb0);
    B('rubber',x,1.6,z,2.65,.14,6.1);
    for(let i=0;i<12;i++)B('metal',x,1.72,z-2.7+i*.48,2.55,.16,.17,0xd9d8c6);
    for(const dz of [-2.7,2.7])for(const dx of [-1.24,1.24])
      B('yellow',x+dx,1.14,z+dz,.13,2.2,.13);
  }
  // Returnable inspection deck. Each tread has a matching floor rectangle.
  // The long side rails guide both people and enemies to the open stair ends.
  const deckZ=-9.15,deckDepth=3.30;
  function tread(start,end,h,edge){
    const x=(start+end)/2,w=end-start;
    walkSurfaces.push({minX:start,maxX:end,minZ:deckZ-deckDepth/2,maxZ:deckZ+deckDepth/2,y:h});
    B('metal',x,h/2,deckZ,w,h,deckDepth,0xb6c1bc);
    B('yellow',edge,h+.009,deckZ,.055,.018,deckDepth-.15,0xeac790);
  }
  tread(-12.1,-8.1,1.12,-8.14);
  for(let i=0;i<7;i++){
    const old=-15.25+i*.45,east=-8.1+i*.45;
    tread(old,old+.45,(i+1)*.16,old+.04);
    tread(east,east+.45,(7-i)*.16,east+.41);
  }
  for(const side of [-1,1]){
    const z=deckZ+side*deckDepth/2;
    for(const [a,b,lo,hi] of [[-15.25,-12.1,.55,1.77],[-12.1,-8.1,1.77,1.77],[-8.1,-4.95,1.77,.55]]){
      L('yellow',[a,lo,z],[b,hi,z],.098);
      for(const u of [.07,.50,.93]){
        const x=a+(b-a)*u,top=lo+(hi-lo)*u;
        B('metal',x,top/2,z,.12,top,.12);
      }
      collider('检修台侧护栏',(a+b)/2,(Math.max(lo,hi)+.05)/2,z,b-a,Math.max(lo,hi)+.05,.13);
    }
  }

  // The first floor of the bridge is open for walking; its beams block camera and jump queries.
  function gantry(z,span,y,deck){
    for(const side of [-1,1]){
      const x=side*span/2;
      block('桁架桥脚','metal',x,y/2,z,.54,y,1.10,0x8ea4a6);
      for(const dz of [-.60,.60])L('metal',[x,1.3,z+dz],[x-side*1.50,y,z+dz],.20);
      B('yellow',x,.69,z,.59,.62,1.15);
    }
    block('高架桥底','metal',0,y,z,span+.75,.42,1.65,0xa49c83);
    const intervals=Math.ceil(span/3);
    for(const dz of [-.78,.78]){
      B('metal',0,y+1.1,z+dz,span+.3,.18,.16);
      for(let i=0;i<intervals;i++){
        let x=-span/2+i*span/intervals;
        L('metal',[x,y+(i%2?.98:.14),z+dz],[x+span/intervals,y+(i%2?.14:.98),z+dz],.14,.14,0xb6a28a);
      }
    }
    if(deck){
      B('metal',0,y+1.50,z,span*.82,.36,1.15,0xc5997f);
      B('metal',0,y+1.83,z,span*.82,.19,.61,0xadae9e);
    }
    for(const x of [-span*.29,span*.29])B('lamp',x,y-.25,z,1.55,.12,.5);
  }
  gantry(-1,20.4,7.5,true);
  gantry(-24.8,32.6,8.05,true);
  // The centre of the crane court stays free for the boss and circular strafing.
  gantry(-61,37.6,12.20,false);
  for(const x of [-18.8,18.8]){
    B('metal',x,12.18,-52,.74,.60,20.0);
    block('行车轨道支座','metal',x,5.96,-43,.58,11.92,.9);
    for(const z of [-46,-42]){
      block('边缘机座','brickBrown',x,1.20,z,2.68,2.40,2.9);
      B('metal',x,2.55,z,2.87,.32,3.07,0xbfae93);
    }
  }
  B('yellow',-5.1,11.80,-61,3.8,1.13,2.5);
  B('metal',-5.1,9.67,-61,.12,3.30,.13);B('metal',-4.77,8.12,-61,.79,.30,.26);
  // Portal press against the north works. Its tall exposed ram and two
  // flywheels can be recognized even from the sorting street.
  const pressZ=-62.6;
  for(const side of [-1,1]){
    const x=side*6.15;
    block('北厂压机立座','metal',x,1.16,pressZ,2.66,2.32,3.66,0xc7beb4);
    block('铸钢压机立柱','castEnamel',x,6.48,pressZ,1.72,8.32,2.96,0x8f9898);
    B('trim',x,6.38,pressZ+1.50,.45,7.78,.13,0xa3b5af);
    for(let i=0;i<4;i++){
      B('yellow',x,2.53+i*.38,pressZ+1.53,1.72,.15,.15,0xfac185);
      B('rubber',x+side*.94,4.5+i*1.44,pressZ,.25,.18,2.92);
    }
    // A twelve-sided wheel, through-braced with a raised bearing at its centre.
    const cx=side*8.38,cy=9.84,cz=pressZ+.40;
    for(let j=0;j<12;j++){
      const point=i=>[cx+2.6*Math.cos(i*Math.PI/6),cy+2.6*Math.sin(i*Math.PI/6),cz];
      L('metal',point(j),point(j+1),.37,.55,0xc79f73);
      if(j%2===0)L('yellow',[cx,cy,cz],point(j),.24,.30,0xd1a278);
    }
    B('metal',cx,cy,cz,1.16,1.16,1.08);
    B('lamp',cx,cy,cz+.59,.34,.34,.08);
  }
  block('液压横梁','metal',0,10.68,pressZ,14.32,1.61,3.16,0xb4977b);
  B('yellow',0,11.63,pressZ,14.66,.38,3.40,0xe6aa7a);
  B('castEnamel',0,12.30,pressZ,6.38,1.02,2.74,0x938c82);
  block('压机滑块','metal',0,6.46,pressZ,7.45,1.42,2.45,0xd8ab70);
  for(const x of [-2.3,2.3]){
    B('trim',x,8.53,pressZ,1.02,3.20,1.12,0xd5dbdc);
    for(const y of [7.38,8.86,9.75])B('rubber',x,y,pressZ,1.24,.27,1.35);
  }
  for(let x=-3.1;x<=3.2;x+=1.04)B('yellow',x,5.70,pressZ,.63,.32,2.40);
  B('rubber',0,5.46,pressZ,7.58,.22,2.48);
  for(const [end,side,y,z] of [[-11,-1,6.1,-39],[11,1,5.2,-45]]){
    L('metal',[side*20.94,y+1.18,z],[end,y+.48,z],.21,.25);
    L('metal',[side*20.94,y+3.12,z],[end+side*1.30,y+.58,z],.14,.21);
    B('metal',end,y+.23,z,1.55,.44,.78);
    B('lamp',end,y,z,1.37,.12,.65);
  }
  for(const [x,z] of [[-8,-58],[4.6,-59]]){
    L('metal',[x,11.92,-61],[x,7.4,z],.11,.14);
    B('metal',x,7.3,z,1.47,.34,.93);
    B('lamp',x,7.1,z,1.32,.11,.85);
  }
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4,dx=Math.sin(angle),dz=Math.cos(angle);
    B('white',dx*9.5,.022,-48+dz*9.5,4.7,.028,.10,0xbdb997,angle);
  }
  for(let z=18;z>=-52;z-=4.8){
    if(z<-31)break;
    for(const sign of [-1,1])B('yellow',sign*3.6,.014,z,.11,.027,1.48,0xc8b988);
  }
  // A copper cable with square junction covers ties the floor switches to the gate.
  for(const [x,z,w,d] of [[-14,-17.5,.12,9],[0,-22,28,.12],[14,-24.16,.12,4.32],[7.9,-26.32,12.2,.12],[1.8,-26.9,.12,1.22]]){
    B('rubber',x,.045,z,w+.13,.044,d+.13);
    B('yellow',x,.075,z,w,.035,d,0xdaae74);
  }
  for(const [x,z] of [[-14,-22],[14,-22],[14,-26.32],[1.8,-26.32]])B('metal',x,.09,z,.54,.08,.54);
  for(const [i,s] of powerStations.entries()){
    const side=Math.sign(s.x);
    block(s.name+'机柜','metal',s.x+side*2.0,1.24,s.z,1.16,2.48,2.6,0xb9b39e);
    for(let j=0;j<4;j++)B('rubber',s.x+side*1.4,.45+j*.17,s.z,.07,.07,1.7);
    sign(s.name+' '+s.mark,i?'FEED 02 / RELAY':'FEED 01 / INTAKE',s.x+side*1.72,3.45,s.z,4.5,.95,-side*Math.PI/2);
    B(i?'cyan':'lamp',s.x+side*1.16,3.0,s.z,.51,.10,1.30);
  }
  sign('回收街 · 南货栈','FULTON  /  MATERIAL RECOVERY',-.2,6.33,-.09,5.8,.95);
  sign('机电分拣所','INTAKE I   /   RELAY II',0,5.65,-24.0,5.4,.88,0,'#f4c180');
  sign('旧城压机厂','NORTH CRANE WORKS   /   BAY 03',0,10.64,pressZ+1.67,8.5,1.18,0,'#e6b97f');
  sign('东 04','RECEIVING',10.9,4.4,8,3.1,1.08,-Math.PI/2,'#f2bc88');
  sign('西 03','FULTON FREIGHT',-10.9,4.5,10,3.2,1.08,Math.PI/2,'#92d9d5');
  batch.finish();
  const bays=finishVoxelBays(scene);
  return position=>{batch.updateVisibility(position);bays.update(position,false);};
}
