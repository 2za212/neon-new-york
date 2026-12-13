// Cooked into the unused 256 x 1248 right margin of the type atlas. Each
// 56 x 96 LED grid has a four-cell gutter. Colours live in linear space.
// These are luminous enamel panels, not separate sign textures or draw calls.
const night=0x020613,black=0x01020a,milk=0xffebad,ice=0x87faff;
const gold=0xff750b,red=0xf31007,rose=0xfc0a52,jade=0x06efac,sea=0x025afb;
const palette=[gold,jade,rose,ice,red,0x8756ff];

export function towerGlass(data:Uint8Array){
 for(let id=0;id<12;id++){
  const pixels=new Uint32Array(56*96);
  const accent=palette[id%6]!;
  function dot(x:number,y:number,c:number){
   if(x>=0&&x<56&&y>=0&&y<96)pixels[y*56+x]=c;
  }
  function box(x:number,y:number,w:number,h:number,c:number){
   for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)dot(i,j,c);
  }
  function line(x:number,y:number,u:number,v:number,c:number,w=1){
   const n=Math.max(Math.abs(x-u),Math.abs(y-v),1);
   for(let i=0;i<=n;i++)box(Math.round(x+(u-x)*i/n),Math.round(y+(v-y)*i/n),w,w,c);
  }
  function oval(x:number,y:number,w:number,h:number,c:number){
   for(let j=-h;j<=h;j++){
    const r=Math.floor(w*Math.sqrt(1-j*j/(h*h)));
    box(x-r,y+j,2*r+1,1,c);
   }
  }
  function diamond(x:number,y:number,r:number,c:number){
   for(let j=-r;j<=r;j++)box(x+Math.abs(j)-r,y+j,1+2*(r-Math.abs(j)),1,c);
  }
  box(0,0,56,96,night);
  for(let x=3;x<55;x+=7)box(x,4,1,88,0x030d22);
  for(const u of [6,16,37,47]){
   const y=(u*13+id*27)%62+10;
   box(u-1,y,3,1,milk);box(u,y-2,1,5,milk);
  }
  if(id===0){
   // River carp against an indigo wave, with the tail trailing upstream.
   oval(31,33,17,17,0x103483);oval(31,33,14,14,night);
   for(let j=0;j<3;j++){
    line(2,78+j*4,17,74+j*4,sea,2);line(17,74+j*4,33,78+j*4,sea,2);
    line(33,78+j*4,52,71+j*4,jade,2);
   }
   for(let x=0;x<10;x++){
    line(34,53,46+x,68-x,gold,2);
    line(34,53,20+x,74,red,2);
    line(22,36,7+x,55-x,gold,2);
   }
   oval(31,44,9,14,red);oval(25,34,14,15,gold);
   oval(22,30,10,11,milk);oval(19,25,6,5,red);
   oval(18,33,3,3,black);dot(17,32,milk);
   box(24,40,10,6,milk);box(28,46,10,4,milk);
   line(30,35,43,23,red,3);line(37,32,45,26,gold,2);
   line(8,31,11,26,ice);box(12,12,3,3,jade);
  }else if(id===1){
   // Pearl tower, river and the crown of the opposite bank.
   oval(34,35,16,16,0x971042);oval(34,35,13,13,0x540e43);
   for(let x=3;x<54;x+=6){
    const y=45+(x*19)%17;
    box(x,y,5,76-y,0x051845);box(x,y,5,1,jade);
    for(let j=y+3;j<74;j+=4)box(x+2,j,2,1,sea);
   }
   for(const x of [11,20,29])line(19,53,x,76,ice,2);
   box(18,22,4,39,sea);box(19,8,2,48,ice);
   for(const [y,r] of [[22,2],[34,5],[55,9]] as const){
    oval(19,y,r,r,rose);box(19-r,y,2*r+1,2,milk);box(18-r,y-2,r*2+3,1,ice);
   }
   box(4,76,48,1,ice);
   for(let j=0;j<5;j++)box(7+(j*7)%11,78+j*2,26-j*2,1,j%2?rose:jade);
  }else if(id===2){
   // Shop cat with a bell and a raised paw.
   oval(28,41,22,22,0x56114f);
   for(let i=0;i<13;i++)for(const x of [10,45])box(x-i*(x>20?1:0),18+i,i+1,3,i<6?rose:milk);
   oval(27,41,21,18,milk);
   box(9,31,22,9,0xff830e);box(12,28,14,6,0xff830e);
   for(const x of [17,36]){
    box(x,38,3,6,black);box(x-2,45,7,2,rose);
   }
   box(25,44,5,2,black);line(27,46,24,49,black);line(27,46,30,49,black);
   box(12,56,31,4,rose);oval(27,65,7,7,gold);box(22,64,11,2,black);
   oval(44,64,7,10,milk);box(40,59,2,4,red);box(45,59,2,4,red);
   diamond(15,74,3,ice);diamond(32,80,2,ice);
  }else if(id===3){
   // Crane crossing a red moon.
   oval(30,38,18,18,rose);oval(30,38,15,15,red);
   for(let j=0;j<8;j++){
    line(29,49,13-j,11+j*3,milk,3);line(30,49,45+j,32+j*3,ice,2);
   }
   line(15,56,36,46,milk,5);line(34,46,38,27,ice,3);
   box(36,25,7,4,milk);box(36,24,5,2,rose);line(42,27,52,30,gold);
   line(18,59,5,74,gold);line(20,59,10,79,gold);
   line(7,82,37,82,sea);line(24,78,52,78,jade);
  }else if(id===4){
   // Electric streetcar seen head on.
   line(9,9,36,23,ice);line(36,23,19,32,ice);
   box(10,30,36,38,red);box(14,27,28,9,red);
   box(13,36,30,20,black);box(15,38,12,15,jade);box(29,38,12,15,ice);
   box(20,29,16,4,gold);box(10,55,36,4,milk);
   box(13,62,7,3,milk);box(36,62,7,3,milk);
   for(const x of [17,36])line(x,69,x<28?4:51,85,accent,2);
   box(5,74,12,1,ice);box(42,78,10,1,jade);
  }else if(id===5){
   // The lotus seal above the river.
   oval(28,43,22,22,0x2c0871);oval(28,43,20,20,night);
   diamond(28,26,9,gold);diamond(28,26,6,night);diamond(28,26,3,milk);
   for(let j=0;j<10;j++){
    line(28,63,5+j,46-j,rose,2);line(28,63,49-j,46-j,jade,2);
   }
   diamond(28,50,12,ice);diamond(28,50,8,0x4758ff);
   box(9,69,38,2,gold);box(18,74,20,1,milk);diamond(28,80,2,rose);
  }else{
   // Stepped flutes, prismatic mullions or chevron glazing. Broad dark
   // divisions remain legible even once the fine bars are mip-filtered.
   const kind=id%3;
   for(let i=0;i<7;i++){
    const x=5+7*i,y=8+Math.abs(i-3)*6;
    box(x,6,4,85,0x09162e);
    for(let j=11;j<88;j+=6)box(x,j,4,3,(i*7+j*3+id)%11<2?0x34617e:0x102544);
    if(kind===0){
     box(x,y,3,72-y,accent);box(x,y,3,2,milk);box(x,76-i,1,11,gold);
    }else if(kind===1){
     for(let j=9;j<84;j+=18){
      const u=j+Math.abs(i-3)*3;
      if(u<87)box(x,u,6,3,accent);
     }
    }else{
     const edge=Math.abs(i-3);
     box(x,7,2,16+8*edge,accent);box(x,46+8*edge,2,42-8*edge,accent);
    }
   }
   if(kind!==1){diamond(27,32+kind*2,10,night);diamond(27,32+kind*2,7,milk);diamond(27,32+kind*2,5,night);}
  }
  for(const x of [1,54])box(x,2,1,92,accent);
  for(const y of [2,93])box(1,y,54,1,accent);
  for(let j=0;j<96;j++)for(let i=0;i<56;i++){
   const colour=pixels[i+j*56]!;
   const x=3848+(id%2)*128+i*2,y=296+(id>>1)*208+j*2;
   for(const k of [0,1,4096,4097]){
    const q=(x+y*4096+k)*4;
    data[q]=colour>>16;data[q+1]=(colour>>8)&255;data[q+2]=colour&255;data[q+3]=255;
   }
  }
 }
}
