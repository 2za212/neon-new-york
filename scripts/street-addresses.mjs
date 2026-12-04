// Surveyed facade anchor, local +Z points from the wall towards the street.
export function fitStreetAddress(record, emit){
 const {nx,nz,use}=record;
 const p={x:record.x,z:record.z,c:nz,s:-nx,ground:record.ground,seed:Number(record.id.match(/\d+/)?.[0]||1)};
 const box=(x,y,z,w,h,d,color,style=81)=>emit(p,x,y,z,w,h,d,color,style);
 const steel='#677a7c',stone='#a69d8c',shadow='#293b43';
 const wall={residence:'#82756e',market:'#9a8168',exchange:'#526b77',sport:'#66887d',pump:'#668478',work:'#786c62'}[use];
 const pane=use==='residence'?'#aac3b6':use==='market'?'#c0ad8c':'#87aeb6';
 // The original structural wall backs this shallow entrance bay. Returns,
 // soffit and sill stand forward of its leaf, clear of the pedestrian apron.
 box(0,1.19,.056,1.42,2.36,.115,shadow);
 box(0,1.13,.137,1.09,2.14,.082,wall);
 for(const x of [-.66,.66]){
  box(x,1.19,.194,.15,2.34,.39,steel);
  box(x,.21,.407,.18,.40,.069,stone);
 }
 box(0,2.34,.24,1.51,.16,.48,steel);
 box(0,2.48,.31,1.66,.108,.64,wall);
 box(0,2.396,.437,.59,.045,.115,'#edcfa6',-.95);
 box(0,.061,.29,1.52,.12,.66,stone);
 box(.395,1.05,.213,.045,.22,.08,'#b8afa0');
 const code=String(p.seed%1000).padStart(3,'0');
 const bars=['1111110','0110000','1101101','1111001','0110011','1011011','1011111','1110000','1111111','1111011'];
 box(0,2.154,.191,.46,.153,.032,'#30484c');
 for(let digit=0;digit<code.length;digit++){
  const u=(digit-1)*.125;
  const strokes=[[0,.048,.059,.011],[.033,.025,.011,.045],[.033,-.025,.011,.045],[0,-.049,.059,.011],[-.033,-.025,.011,.045],[-.033,.025,.011,.045],[0,0,.059,.011]];
  strokes.forEach(([a,b,w,h],i)=>{if(bars[Number(code[digit])][i]==='1')box(u+a,2.154+b,.212,w,h,.013,'#d3c4a0',-.70);});
 }

 if(use==='residence'||use==='market'||use==='sport'){
  const wide=use==='market'?.83:.66;
  box(0,1.60,.193,wide+.07,.64,.048,shadow);
  box(0,1.60,.222,wide,.55,.035,pane,-.48);
  box(0,1.60,.25,.034,.56,.038,steel);
  if(use==='residence'){
   box(-.11,.81,.201,.41,.115,.063,'#c0aa85');
   box(-.11,.80,.241,.30,.032,.016,shadow);
  }else if(use==='market'){
   box(0,1.24,.255,.89,.072,.14,stone);
   for(let j=0;j<3;j++)box(-.27+j*.265,.48,.195,.17,.43,.042,steel);
  }else{
   for(let j=0;j<3;j++)box(-.24+j*.22,.68,.195,.025,.35,.04,'#d6cf94');
  }
 }else{
  box(-.10,1.62,.191,.57,.51,.046,shadow);
  if(use==='exchange'){
   for(let j=0;j<4;j++){
    box(-.10,1.48+j*.095,.226,.49,.071,.047,steel);
    box(.069,1.48+j*.095,.255,.047,.029,.019,j%2?'#d8b27c':'#88cfb5',-.86);
   }
  }else if(use==='pump'){
   box(-.09,1.67,.225,.40,.21,.044,'#9fc1a2',-.64);
   for(let j=0;j<3;j++)box(-.24+j*.14,1.47,.233,.073,.062,.043,'#c6a57a');
  }else{
   for(let j=0;j<4;j++)box(-.10,1.46+j*.11,.234,.50,.055,.074,steel);
  }
  box(0,.51,.202,.91,.31,.045,steel);
 }
}

// The three raking legs meet the plinth at different angles.
// Exposed anchor heads and a service cover identify the joint at pedestrian scale.
export function fitTowerFootings(emit){
 for(const [x,z] of [[1.05,393.97],[27.12,414.19],[33.40,380.90]]){
  const scale=Math.hypot(x-20,z-396),nx=(x-20)/scale,nz=(z-396)/scale;
  const p={x,z,c:nz,s:-nx,ground:0,seed:3003};
  const box=(u,y,v,w,h,d,color)=>emit(p,u,y,v,w,h,d,color,81);
  box(0,.22,.1,4.55,.30,3.95,'#7d8381');
  box(0,.42,.15,4.05,.13,3.52,'#637176');
  for(const u of [-1.82,1.82])for(const v of [-1.16,0,1.16]){
   box(u,.52,v,.26,.065,.26,'#acaaa0');box(u,.59,v,.13,.10,.13,'#666e70');
  }
  box(.15,.39,2.02,1.18,.20,.42,'#526568');
  for(let i=0;i<6;i++)box(-.32+i*.17,.502,2.02,.072,.04,.31,'#adb0a2');
 }
}

