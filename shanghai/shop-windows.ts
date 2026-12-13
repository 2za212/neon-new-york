import terraces from '../scripts/terrace-apartment-layout.json';
// At import time the lower half of the shared relief atlas gets 30 small
// stage sets. X goes right, Y down, alpha is lighting intensity, not opacity.
export function paintShopWindows(pixels:Uint8Array) {
 const ink=0x171e31,wood=0x613734,bronze=0xae6841,toast=0xeeae68,linen=0xffebc0;
 const steel=0x485c72,jade=0x5edbbe,ice=0x9be7ff,pearl=0xe7fcff,fire=0xf74b30;
 const bands=[0xe49955,0xdf6e55,0x925198,0xc3773c,0x697b82,0x3e92a7,0x699392,0x366db5,0xc38965,0xa66350];
 for(let tile=0;tile<30;tile++){
  const kind=Math.floor(tile/3),variant=tile%3,base=(tile%8)*64+(128+(tile>>3)*32)*512;
  let rand=tile*17+5;
  const pick=(n:number)=>{rand=(rand*4283+711)%65521;return rand%n;};
  const rect=(x:number,y:number,w:number,h:number,rgb:number,power=0)=>{
   for(let j=Math.max(y,0);j<Math.min(y+h,32);j++)for(let i=Math.max(x,0);i<Math.min(x+w,64);i++){
    const a=(base+i+j*512)*4;
    pixels[a]=rgb>>>16;pixels[a+1]=rgb>>>8;pixels[a+2]=rgb;pixels[a+3]=power;
   }
  };
  const light=(x:number,y:number,width:number,tone:number)=>{
   rect(x-1,y-1,width+2,3,steel);rect(x,y,width,1,tone,248);rect(x+1,y+1,width-2,1,tone,98);
  };
  const rack=(x:number,y:number,w:number,h:number,stock:number[])=>{
   rect(x,y,w,h,ink);
   for(let y0=y+6;y0<y+h;y0+=6){
    rect(x,y0,w,1,0x846054);rect(x+2,y0-5,w-4,1,0x714452);
    for(let i=x+2;i<x+w-3;i+=3+pick(2)){
     const h0=2+pick(3);
     rect(i,y0-h0,2,h0,stock[pick(stock.length)]!);
     rect(i,y0-h0-1,1,1,steel);rect(i,y0-2,1,1,linen);
    }
   }
  };
  const screen=(x:number,y:number,w:number,h:number,tone:number)=>{
   rect(x,y,w,h,ink);rect(x+1,y+1,w-2,h-2,0x1c5477);
   rect(x+1,y+1,w-2,1,tone,162);
   for(let i=0;i<w-5;i+=2)rect(x+2+i,y+h-3-pick(h-5),2,1,tone,112);
   rect(x+w-3,y+h-1,1,1,fire,80);
  };
  const plant=(x:number,y:number)=>{
   rect(x,y-6,1,5,0x34564a);
   for(let j=0;j<7;j++)rect(x-3+pick(6),y-6-pick(5),2,3,j%2===0?0x31705c:0x6f9f66);
   rect(x-2,y-3,5,3,0xb86539);rect(x-3,y-3,7,1,toast);
  };
  const barrel=(x:number,y:number,tone:number)=>{
   rect(x,y,5,9,tone);rect(x,y+1,5,1,ink);rect(x,y+6,5,1,ink);
   rect(x+1,y+2,1,4,linen);rect(x+2,y-1,2,1,steel);
  };
  rect(0,0,64,32,ink);rect(1,4,62,22,bands[kind]!);
  const beam=variant*11+13;
  rect(1,4,62,2,steel);rect(beam,4,2,23,steel);
  rect(0,25,64,7,0x362e39);
  if(kind===0){
   // Tea room. Lit ribbed paper lanterns, wooden cabinet, porcelain and steam.
   const cups=[fire,linen,0x969262,bronze];
   rack(variant===1?32:3,8,26,15,cups);
   for(const x of [10,36,53]){
    if(x===36&&variant!==1)continue;
    rect(x,0,1,6,wood);rect(x-2,5,5,10,wood);rect(x-3,6,7,8,fire,155);
    rect(x-4,7,9,6,0xff7737,163);rect(x-1,7,3,6,linen,196);
    for(const y of [8,11])rect(x-4,y,9,1,0xe75226,100);
    rect(x,15,1,3,fire);
   }
   for(let i=0;i<6;i++)rect(15+i*3,4,2,4+pick(3),i%2?0xc13d2e:0xb33728);
   rect(0,24,64,8,wood);rect(1,24,62,1,linen,51);rect(2,25,60,1,bronze);
   for(let i=0;i<3;i++){
    const x=10+i*18+variant;
    rect(x-5,21,10,1,0xff7843);rect(x-4,22,8,1,linen);rect(x-3,23,6,1,0xdfe9e8);
    rect(x-2,20,4,1,toast);rect(x-1,18,1,2,linen,95);rect(x,16,1,2,linen,67);
    rect(x+5,19,2,5,0x693620);rect(x+5,18,2,1,fire);
   }
  }else if(kind===1||kind===2){
   // Arcade, record stall and corner grocery.
   const hue=kind===1?0xffbc67:0xeb66cd;
   const goods=[jade,hue,ice,fire,0xd9768e];
   for(let i=0;i<3;i++){
    const x=3+i*20;
    light(x+2,5,14,hue);
    if(kind===1||variant===i)rack(x,8,18,17,goods);
    else{
     rect(x,8,18,18,steel);screen(x+1,9,16,10,i===0?jade:hue);
     rect(x+1,19,16,3,ink);rect(x+4,19,2,2,fire);rect(x+11,20,4,1,hue,92);
    }
   }
   rect(1,25,62,1,hue,126);rect(1,26,62,5,steel);
   for(let i=6;i<=56;i+=14)rect(i,24,6,3,linen);
  }else if(kind===3){
   // Workshop. Hand tools on a peg rail, hanging motor, canisters.
   rect(5,6,27,16,0x76483e);rect(5,9,27,1,toast);
   for(let x=7;x<31;x+=4){
    rect(x,8,1,6+pick(6),ink);rect(x-1,8,3,2,steel);rect(x,8,1,1,linen);
   }
   const lift=38+variant*5;
   rect(lift,0,2,12,ink);rect(lift-2,11,6,5,steel);
   for(let i=0;i<3;i++)rect(lift-2+i*2,13,1,3,toast);
   light(6,4,21,linen);barrel(50,18,fire);barrel(56,18,0xe0a245);
   rect(3,22,41,2,0x784634);rect(3,22,41,1,toast,80);
   for(let i=3;i<42;i+=3)rect(i,24,1,3,bronze);
  }else if(kind===4||kind===5){
   // Bonded stores and refrigeration. Alternating pallet loads and frost.
   const frost=kind===5;
   for(let i=0;i<4;i++){
    const x=i*15+3;
    rect(x,6,2,21,steel);light(x+3,4,10,frost?ice:linen);
    for(let j=0;j<2+pick(2);j++){
     const y=21-6*j;
     rect(x+2,y,12,5,frost?0x83cae4:pick(2)?bronze:0x9a7666);
     rect(x+9,y,2,5,frost?steel:wood);rect(x+3,y+1,3,2,frost?pearl:toast);
     rect(x+1,y+5,14,1,ink);
    }
   }
   if(frost){
    for(let x=2;x<62;x+=2)rect(x,6,2,pick(5),ice);
    for(let x=1;x<63;x+=6)rect(x,24,5,2,0xd3f8ff,65);
   }else for(let x=0;x<64;x+=4)rect(x,27,2,2,toast);
  }else if(kind===6||kind===7){
   const signal=kind===7,display=signal?0x58e2ff:0x9af2c3;
   light(9,4,42,pearl);
   if(signal){
    for(let x=4;x<48;x+=10){
     rect(x,7,9,21,ink);
     for(let y=9;y<27;y+=3){
      rect(x+1,y,7,1,steel);rect(x+2+pick(5),y,2,1,pick(3)?display:fire,168);
     }
    }
    screen(39-variant*7,12,18,11,ice);
   }else{
    // A wall-mounted diagram and a separate reception desk.
    rect(6,8,22,12,ink);rect(7,9,20,10,linen);
    for(let i=0;i<8;i++)rect(8+i*2,15-Math.floor(i/2),3,2,i===3?fire:steel);
    rect(0,23,64,6,steel);rect(1,23,62,1,ice);
    screen(27+variant*4,15,13,8,display);plant(12,23);plant(55,23);
   }
  }else{
   // Occupied flats. A shade hangs over a table in front of a bookcase.
   const lamp=18+variant*12;
   const curtain=kind===9?0x883f38:variant===2?0x45558a:0x3b716c;
   if(tile%2)rack(4,8,19,16,[0xb97e62,0x41716a,linen,bronze]);
   else{rect(38,9,15,9,wood);rect(39,10,13,7,0x86a899);rect(43,11,3,3,linen);}
   rect(lamp,2,1,7,wood);rect(lamp-3,8,7,2,toast);rect(lamp-5,10,11,2,linen,153);
   rect(lamp-6,12,13,1,linen,210);
   rect(12,24,42,2,wood);rect(16,26,2,4,ink);rect(48,26,2,4,ink);
   if(tile%2)screen(28,17,12,7,jade);
   else{rect(25,21,7,3,linen);rect(25,21,7,1,fire);}
   plant(44,24);
   for(let y=4;y<31;y++){
    const spread=4+variant*2+Math.floor(Math.abs(y-22)*.39);
    rect(1,y,spread,1,curtain);rect(63-spread,y,spread,1,curtain);
    rect(spread-2,y,1,1,steel);rect(65-spread,y,1,1,steel);
   }
  }
  rect(0,0,3,32,ink);rect(61,0,3,32,ink);rect(0,29,64,3,ink);
 }
 paintTerraceRegister(pixels);
}

// Existing terrace models carry per-building IDs but all UVs are (0,0).
// Reserve the last two cells for surveyed transforms, accessed at mip 0 only.
// This avoids duplicating every gallery window in a second mesh at run time.
function paintTerraceRegister(pixels:Uint8Array){
 const address=(index:number)=>((224+(index>>7))*512+384+(index&127))*4;
 const put=(index:number,...values:number[])=>{
  if(index>=4096||values.some(v=>v<0||v>255||!Number.isInteger(v)))throw Error('Invalid terrace coordinate');
  pixels.set(values,address(index));
 };
 for(const [slot,b] of terraces.entries()){
  const index=b.seed%339;
  if(pixels[address(index)+1])throw Error('Duplicate terrace address');
  const co=Math.cos(b.angle),si=Math.sin(b.angle);
  put(index,b.seed&255,b.seed>>8,slot,Math.round((b.angle/(Math.PI*2)%1+1)%1*255));
  const base=339+slot*10;
  const tiers=b.tiers.slice(1);
  put(base,...[0,1,2].map(j=>Math.round((tiers[j]?.[4]??102)*2.5)),0);
  for(const [j,t] of tiers.entries()){
   const [u,v,w,d,bottom,top]=t as [number,number,number,number,number,number];
   const x=Math.round((b.x+co*u-si*v+2048)*16),z=Math.round((b.z+si*u+co*v+2048)*16);
   const width=w-.82,depth=d-.82;
   const W=Math.max(2,Math.round(width/3.85)),D=Math.max(2,Math.round(depth/3.85));
   const H=Math.max(1,Math.round((top-bottom)/3.16));
   const y=Math.round(bottom*128),step=Math.round((top-bottom)/H*4096);
   const at=base+1+3*j;
   put(at,x&255,x>>8,z&255,z>>8);
   put(at+1,Math.round(width/W*50),Math.round(depth/D*50),W%2,D%2);
   put(at+2,y&255,y>>8,step&255,step>>8);
  }
 }
}
