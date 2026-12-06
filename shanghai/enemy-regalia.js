// Fixed encounter art direction. Returning to the same enemy keeps its silhouette.
const clamp=v=>Math.max(0,Math.min(1,v));
export function enemyRegalia(r,rank,kind){
 const pieces=[];
 const metal='#314755',jade='#4f8d92',brass='#c89c66',pearl='#c3dedd';
 const obsidian='#2d314c',violet='#8275ad',ice='#b9e3e7';
 const robe='#303d50',silk='#587078',gold='#d5a466',ivory='#f2dc9e';
 function block(group,x,y,z,w,h,d,color,lit=false,roll=0){
  pieces.push({group,x,y,z,w,h,d,roll,id:r.model('cube',color,lit)});
 }
 if(rank==='foundation'){
  // The field yoke is visibly attached to the shoulders. A ceramic coil straddles each end.
  const h=kind==='machine'?1.03:kind==='boss'?1.55:kind==='spore'?.7:.94;
  block('fixed',0,h,-.16,1.48,.22,.38,metal);
  for(const side of [-1,1]){
   block('fixed',side*.68,h+.21,-.15,.29,.67,.47,jade);
   for(let i=0;i<3;i++)block('coil',side*.68,h+.02+i*.19,-.12,.37,.066,.53,brass);
   block('lamp',side*.68,h+.55,-.12,.22,.11,.30,pearl,true);
   block('fixed',side*.59,h-.18,.24,.31,.24,.52,metal);
  }
 }else if(rank==='crystal'){
  // Separate, opaque broken slabs have stepped tips, a dark facet and a single luminous seam.
  for(let i=0;i<5;i++){
   const side=i%2?1:-1,group='shard'+i;
   const length=[1.32,1.58,.84,1.04,.62][i];
   const roll=-side*(i<2?.32:.58);
   block(group,0,0,0,.32,length,.28,violet,false,roll);
   block(group,.09*Math.cos(roll),0,.148,.11,length*.8,.035,obsidian,false,roll);
   block(group,-Math.sin(roll)*length*.52,Math.cos(roll)*length*.52,0,.19,.21,.20,ice,false,roll);
   block(group,-.08,0,.162,.049,length*.7,.024,ice,true,roll);
   block(group,Math.sin(roll)*length*.51,-Math.cos(roll)*length*.51,0,.19,.19,.20,obsidian,false,roll);
  }
 }else if(rank==='crown'){
  // The core projects an ungrounded ceremonial body. Segmented hems leave daylight below it.
  block('body',0,1.95,0,.70,.79,.46,robe);
  block('body',0,1.99,.25,.42,.57,.09,silk);
  for(const side of [-1,1]){
   block('body',side*.27,2.13,.30,.10,.66,.095,gold,false,-side*.43);
   block('body',side*.60,2.20,0,.65,.23,.50,silk,false,side*.13);
   block('body',side*.77,1.95,.04,.38,.53,.40,robe,false,side*.26);
   block('body',side*.91,1.71,.16,.25,.22,.29,gold);
   for(let j=0;j<3;j++){
    const length=1.04-.11*j;
    block('hem'+side,side*(.16+j*.18),1.24-.12*j,-.09+j*.09,.23,length,.34, j===1?silk:robe,false,side*(.12+j*.12));
    block('hem'+side,side*(.24+j*.21),1.24-.12*j-length*.48,.13+j*.09,.18,.10,.13,gold);
   }
  }
  block('body',0,1.60,.10,.77,.14,.47,gold);
  block('body',0,2.60,0,.40,.51,.38,obsidian);
  block('body',0,2.60,.20,.28,.28,.065,ivory);
  block('body',0,2.63,.242,.24,.045,.025,metal);
  block('body',0,2.88,-.025,.88,.10,.52,gold);
  block('body',0,2.97,-.04,.54,.09,.35,robe);
  for(const side of [-1,1])block('body',side*.34,2.69,.17,.065,.35,.07,gold);
  for(let i=0;i<7;i++){
   const g='seal'+i;
   block(g,0,0,0,.135,.79,.12,gold);
   block(g,0,.45,0,.07,.15,.08,ivory,true);
   block(g,0,-.31,.02,.31,.095,.15,metal);
   block(g,0,-.48,0,.08,.21,.09,silk);
  }
 }
 const accents=Array.from({length:rank==='foundation'?3:rank==='crystal'?6:9},(_,i)=>
  r.model('cube',rank==='foundation'?brass:rank==='crystal'?(i%2?violet:ice):gold,i%2===0));
 const guide=Array.from({length:9},(_,i)=>r.model('cube',i<3?'#e9ba81':rank==='crystal'?ice:rank==='crown'?ivory:brass,true));
 let parked=false;
 return (x,y,z,yaw,action)=>{
  if(y<-100){if(!parked){for(const p of pieces)r.pose(p.id,[0,-900,0],[0,0,0,1],[.001,.001,.001]);for(const id of [...accents,...guide])r.pose(id,[0,-900,0],[0,0,0,1],[.001,.001,.001]);}parked=true;return;}
  parked=false;
  const age=action?.age??4,beat=action?.phase,t=clamp((action?.time||0)/(action?.duration||1));
  const charge=beat==='gather'?t:beat==='plant'?1:beat==='strike'?1-clamp((action?.time||0)/.30):0;
  const entrance=clamp(age/(rank==='crown'?1.22:rank==='crystal'?.88:.45));
  const eased=entrance*entrance*(3-2*entrance);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),hy=Math.sin(yaw/2),hc=Math.cos(yaw/2);
  for(const p of pieces){
   let dx=0,dy=0,dz=0,angle=0,size=1;
   if(rank==='crystal'){
    const i=Number(p.group.slice(5)),side=i%2?1:-1;
    const boss=kind==='boss'?1.20:1;
    dx=side*([1.02,1.05,1.48,1.50,.52][i]+(1-eased)*.66-charge*.26)*boss;
    dy=([1.62,1.71,1.04,1.13,2.03][i]+.095*Math.sin(age*2.3+i*1.8))*boss-(1-eased)*1.40;
    dz=-.23-i*.055+charge*.48;angle=side*(1-eased)*.54;
    if(beat==='strike')dz+=Math.sin(Math.PI*clamp(action.time/.40))*.65;
   }else if(rank==='crown'){
    dy=(1-eased)*1.3+.085*Math.sin(age*2);
    if(p.group.startsWith('seal')){
     const i=Number(p.group.slice(4)),a=(i-3)*.44;
     const radius=(1.42+.20*charge)*eased;
     dx=Math.sin(a)*radius;dy+=1.72+Math.cos(a)*radius;dz=-.48;
     angle=-a+(1-eased)*1.3;
     if(beat==='strike'){const thrust=Math.sin(Math.PI*clamp(action.time/.4));dz+=thrust*1.18;dy-=thrust*.32;}
    }else if(p.group.startsWith('hem'))angle=Number(p.group.slice(3))*(.03*Math.sin(age*2)+charge*.075);
   }else{
    dy=(1-eased)*.36;
    if(p.group==='lamp')size=1+charge*.6;
   }
   const sa=Math.sin(angle),ca=Math.cos(angle),lx=p.x*ca-p.y*sa+dx,ly=p.x*sa+p.y*ca+dy,lz=p.z+dz;
   const sr=Math.sin((angle+p.roll)/2),cr=Math.cos((angle+p.roll)/2);
   r.pose(p.id,[x+cy*lx+sy*lz,y+ly,z-sy*lx+cy*lz],[hy*sr,hy*cr,hc*sr,hc*cr],[p.w*size,p.h*size,p.d*size]);
  }
  const line=kind!=='spore'&&kind!=='armor'&&!['sweep','slam'].includes(action?.attack);
  if(line&&['gather','plant','strike'].includes(beat)){
   const length=kind==='machine'?5:kind==='rat'||kind==='boss'?4.5:1.7;
   const width=kind==='machine'?1.2:3.4;
   const place=(i,lx,lz,w,d,turn=0)=>{
    const a=(yaw+turn)/2;
    r.pose(guide[i],[(action.guide?.[0]??x)+cy*lx+sy*lz,y+.043,(action.guide?.[1]??z)-sy*lx+cy*lz],[0,Math.sin(a),0,Math.cos(a)],[w,.029,d]);
   };
   place(0,-width*.5,length*.5,.060,length);place(1,width*.5,length*.5,.060,length);
   place(2,0,length,width,.060);
   const fill=beat==='gather'?t:1;
   if(rank==='foundation'){
    for(let j=0;j<6;j++)if((j+.3)/6<fill)place(3+j,0,(j+.54)*length/6,width*.57,.085);
   }else if(rank==='crystal'){
    for(let j=0;j<3;j++)if((j+.2)/3<fill)for(const side of [-1,1])
     place(3+j*2+(side+1)/2,side*width*.17,(j+.54)*length/3,.10,width*.48,-side*.71);
   }else{
    // Two gold seals close along the line of the projected blades.
    for(let j=0;j<2;j++)if((j+.12)/2<fill){
     const cz=length*(.33+.44*j);
     place(3+j*3,-.23,cz,.10,.72,.64);place(4+j*3,.23,cz,.10,.72,-.64);place(5+j*3,0,cz-.29,.55,.11);
    }
   }
  }
  // Burst inside the existing hit footprint; the locked ground telegraph remains visible.
  const strike=beat==='strike',arrival=age<1.12&&rank==='crown';
  if(strike||arrival){
   const progress=arrival?1-clamp(age/1.12):clamp(action.time/.40);
   const round=arrival||action.attack==='slam'||kind==='armor',fan=action.attack==='sweep'||kind==='spore';
   for(let i=0;i<accents.length;i++){
    const u=(i+.5)/accents.length,a=round?u*Math.PI*2:fan?(u-.5)*2.8:0;
    const reach=(round?2.08:fan?1.95:kind==='machine'?4.4:1.12)*(.18+.82*progress);
    const lx=round||fan?Math.sin(a)*reach:(u-.5)*.55,lz=Math.cos(a)*reach;
    const size=Math.max(.035,Math.sin(Math.PI*clamp(progress))*.30);
    const h=rank==='crystal'?size*2.1:rank==='crown'&&!arrival?size*1.8:.06;
    const angle=yaw+a,half=angle/2;
    r.pose(accents[i],[x+cy*lx+sy*lz,y+.06+h*.5,z-sy*lx+cy*lz],
     [0,Math.sin(half),0,Math.cos(half)],[rank==='crown'?.38:size,h,rank==='foundation'?.34:.12]);
   }
  }
 };
}
