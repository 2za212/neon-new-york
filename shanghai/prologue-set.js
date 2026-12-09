export const hallX=12300;
export const schoolCourtPosts=[[-2.8,-5.35],[-2.8,3.9],[2.8,-5.35],[2.8,3.9]];
const identity=[0,0,0,1];
export function sportsHall(sign){
 const pieces=[];
 function box(x,y,z,w,h,d,color,glow=false){pieces.push({kind:'box',position:[hallX+x,y,z],scale:[w,h,d],rotation:identity,color,glow});}
 function board(title,sub,x,y,z,w,h){pieces.push({kind:'sign',position:[hallX+x,y,z],scale:[w,h,1],rotation:identity,color:'#ffffff',image:sign(title,sub)});}
 box(0,-.14,0,18,.27,24,'#765644');
 for(let i=0;i<27;i++)box(-8.75+i*.67,-.017,0,.65,.035,24,['#ae825c','#b28965','#a78060','#b18b67'][i%4]);
 box(0,2.8,-10.6,18,5.6,.3,'#47636a');
 for(const x of [-8.8,8.8])box(x,2.8,0,.22,5.6,24,'#62767a');
 for(let i=-3;i<=3;i++){const x=i*2.44;box(x,3.85,-10.35,2.12,1.62,.12,'#b3dbdc',true);box(x,3.85,-10.24,.08,1.62,.1,'#485e64');box(x,3.78,-10.24,2.14,.07,.1,'#485e64');box(x,5.36,-1,.17,.32,21,'#465458');}
 for(const x of [-5.95,5.95])for(const z of [-7,-2.2,2.6]){box(x,.48,z,.7,.12,3.65,'#864c3d');for(const s of [-1,1])box(x,.24,z+s*1.3,.46,.48,.16,'#354b54');}
 for(const x of [-1.55,1.55])box(x,.025,-.7,.07,.025,11.8,'#f3dab4');
 for(const z of [-6.6,-3,.1,2.3,5.2])box(0,.025,z,3.15,.025,.07,'#eed4a8');
 for(const x of [-4.2,4.2]){box(x,1.1,-9.4,2.3,2.18,.45,'#344e58');for(let j=0;j<4;j++){box(x-.83+j*.55,1.12,-9.13,.51,2.02,.07,'#56727a');box(x-.68+j*.55,1.02,-9.07,.05,.22,.06,'#e0bb8c');}}
 box(0,2,-10.18,6.7,1.33,.12,'#233c40');board('市立七街中学','体育馆   /   训练场',0,2.05,-10.09,5.2,1.12);
 box(-3.65,.84,-3.9,1.3,.12,.78,'#708e8b');for(const x of [-4.13,-3.17])box(x,.4,-3.9,.12,.8,.58,'#40575e');box(-3.65,1,-3.9,.47,.24,.37,'#e7dfc8');box(-3.65,1.01,-3.70,.24,.07,.03,'#c16e55');
 for(const z of [-6,-1,4]){box(0,5.45,z,17.5,.23,.22,'#4d6061');for(const x of [-4,4])box(x,5.26,z,2.8,.09,.31,'#e4e1c9',true);}
 return pieces;
}
export function streetStops(sign){
 const parts=[];
 function box(x,y,z,w,h,d,color,glow=false){parts.push({kind:'box',position:[x,y,z],rotation:identity,scale:[w,h,d],color,glow});}
 for(const [x,z,title,sub] of [[113,-191,'旧交易所','夜市候车亭'],[130.5,166,'滨江渡口','客运浮桥']]){
  for(const dx of [-1.22,1.22])box(x+dx,1.3,z,.12,2.6,.14,'#405e65');
  box(x,2.65,z,2.85,.16,1.35,'#537378');box(x,2.49,z+.36,2.46,.06,.08,'#a8e5d8',true);box(x,1.94,z,2.5,.96,.1,'#354c55');
  parts.push({kind:'sign',position:[x,1.96,z+.061],scale:[2.38,.88,1],rotation:identity,color:'#ffffff',image:sign(title,sub)});
  parts.push({kind:'sign',position:[x,1.96,z-.061],scale:[2.38,.88,1],rotation:[0,1,0,0],color:'#ffffff',image:sign(title,sub)});
 }
 return parts;
}
export function figure(r,kind){
 const bits=[];function part(x,y,z,w,h,d,c){bits.push({id:r.model('cube',c),x,y,z,w,h,d});}
 if(kind==='animal'){
  part(0,.49,0,.79,.62,1.36,'#365a63');part(0,.72,-.04,.61,.24,.9,'#57837f');part(0,.42,.82,.7,.43,.61,'#426977');part(0,.28,1.1,.55,.17,.43,'#839893');part(0,.41,-.96,.37,.25,.7,'#536d74');
  for(const s of [-1,1]){part(s*.37,.51,.98,.08,.08,.13,'#eda75e');for(const z of [-.46,.48])part(s*.5,.23,z,.43,.18,.34,'#486673');}
 }else{
  const coat=kind==='teacher'?'#98724f':kind==='staff'?'#b57244':'#507f83';
  for(const s of [-1,1]){part(s*.115,.43,0,.19,.7,.21,'#354654');part(s*.115,.1,.05,.22,.16,.31,'#25333c');part(s*.275,1.13,.02,.145,.46,.18,coat);part(s*.275,.88,.045,.13,.13,.16,'#be967b');}
  part(0,1.1,0,.44,.67,.28,coat);part(0,1.53,.02,.28,.3,.24,'#c9a486');part(0,1.70,0,.30,.13,.26,'#403f46');part(-.10,1.31,.15,.09,.085,.02,'#ddcaa1');
  if(kind==='lin'){part(.278,.99,.34,.045,.052,.63,'#bfd3cc');part(.278,.99,.12,.23,.06,.06,'#81705b');}
  if(kind==='passenger'){
   part(0,1.42,.04,.34,.095,.27,'#9a6755');
   part(.09,1.30,.16,.085,.20,.04,'#b38265');
   part(.28,.87,.15,.18,.11,.025,'#efd8a3');
   part(.28,.89,.166,.13,.019,.009,'#8c6160');
   part(-.29,.55,.05,.32,.21,.23,'#a47749');
   for(const y of [.48,.56,.64])part(-.29,y,.05,.34,.026,.25,'#c29b63');
   for(const x of [-.42,-.16])part(x,.73,.05,.024,.17,.033,'#aa8256');
   part(-.29,.81,.05,.28,.03,.033,'#aa8256');
  }
 }
 return (x,y,z,yaw=0,pulse=0)=>{const c=Math.cos(yaw),s=Math.sin(yaw);for(const b of bits){const kick=kind==='lin'&&b.x>.24?pulse:0;r.pose(b.id,[x+c*b.x+s*(b.z+kick),y+b.y,z-s*b.x+c*(b.z+kick)],[0,Math.sin(yaw/2),0,Math.cos(yaw/2)],[b.w,b.h,b.d]);}};
}
