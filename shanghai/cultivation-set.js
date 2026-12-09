export const PLACES={station:{label:'滨江变电站 · 灵能回收区',base:[-1030,1,249]},viaduct:{label:'高架接驳线 · 巡防站',base:[163,8,198]},clinic:{label:'滨江诊疗站 · 隔离通道',base:[128,1,233]},tower:{label:'塔下灵脉 · 监护平台',base:[20,1,340]},school:{label:'七街中学 · 体育馆',base:[12300,0,0]},home:{label:'七街里 · 201 室',base:[12000,3.06,0]},dojo:{label:'七街武馆 · 试招场',base:[12400,0,0]},lab:{label:'滨江研究站 · 监护静室',base:[12500,0,0]},cargo:{label:'滨江货场 · 调查警戒线',base:[128,1,198]},island:{label:'旧工业岛 · 调查营地',base:[-1100,1,249]}};
export function cultivationSet(sign){
 const parts=[],identity=[0,0,0,1];
 function box(base,x,y,z,w,h,d,color,glow=false,walkable=false,solid=false){parts.push({kind:'box',position:[base[0]+x,base[1]+y,base[2]+z],scale:[w,h,d],rotation:identity,color,glow,walkable,solid});}
 function board(base,x,y,z,text,sub){parts.push({kind:'sign',position:[base[0]+x,base[1]+y,base[2]+z],scale:[4.4,1.3,1],rotation:identity,color:'#fff',image:sign(text,sub)});}
 for(const area of ['dojo','lab','cargo','island','facility','core','station','viaduct','clinic','tower']){
  const island=PLACES.island.base,b=area==='facility'?[island[0]+35,island[1],island[2]]:area==='core'?[island[0]+35,island[1],island[2]-35]:PLACES[area].base,indoor=['dojo','lab'].includes(area);
  if(!indoor){
   // An arrival concourse with an enclosed service wing along the street.
   box(b,0,-.22,0,24,.44,26,'#485b63',false,true);
   const label=PLACES[area]?.label.split(' · ')[0]||'工业岛采样站';
   const tint=area==='clinic'?'#80aa9e':area==='station'?'#9b7964':'#637e88';
   box(b,0,2,-8.1,20,4,6,tint,false,false,true);
   box(b,0,4.1,-7.8,20.6,.24,7,'#394e5b');
   for(const x of [-7,-4,4,7]){
     box(b,x,2.1,-5.06,2.3,1.55,.16,'#304653');
     box(b,x,2.12,-4.95,1.95,1.23,.07,'#799b9a');
     box(b,x,1.3,-4.9,2.5,.14,.42,'#a7ad9f');
   }
   box(b,0,1.3,-5.03,2,2.6,.2,'#2c404d');
   board(b,0,3.28,-4.84,label,'值守入口 / 调查登记');
   for(const x of [-6,6]){
     box(b,x,.52,2,3,.17,.7,'#967d69',false,false,true);
     for(const dx of [-1,1])box(b,x+dx,.23,2,.18,.46,.5,'#384c58',false,false,true);
     box(b,x,1.75,5,.14,3.5,.15,'#455764',false,false,true);
     box(b,x,3.55,5,.96,.18,.6,'#ffe3ad',true);
   }
   continue;
  }
  box(b,0,-.2,0,24,.4,26,indoor?'#536166':'#3b525c');
  for(let x=-11;x<12;x+=2)for(let z=-12;z<13;z+=2)box(b,x,.006,z,1.96,.025,1.96,(x+z)%4?'#596970':'#50616a');
  for(const x of [-11.6,11.6]){box(b,x,indoor?2.8:.55,0,.3,indoor?5.6:1.1,25,'#344957');for(let z=-11;z<12;z+=3)box(b,x-.15,.18,z,.07,.07,.8,'#76c4c7',true);}
  box(b,0,indoor?2.8:.55,-12.2,23,indoor?5.6:1.1,.3,'#425766');
  board(b,0,3,-11.9,area==='lab'?'滨江研究站':area==='dojo'?'七街武馆':area==='island'?'旧工业岛':area==='facility'?'旧厂设施':area==='core'?'核心作业区':area==='station'?'滨江变电站':area==='viaduct'?'高架接驳线':area==='clinic'?'滨江诊疗站':area==='tower'?'塔下灵脉':'滨江货场',area==='lab'?'监护修炼 / 样本检测':area==='dojo'?'守住距离，看清起手':'调查作业 / 注意异变');
  for(const x of [-7.8,7.8])for(const z of [-8,8]){
   box(b,x,1.5,z,.16,3,.16,'#344353');box(b,x,3,z,.8,.12,.5,'#e6c69e',true);
   if(!indoor){for(let k=0;k<3;k++){box(b,x+(k-1)*.7,.45,z+.9,.62,.85,.72,['#8b6552','#6d8588','#667383'][k]);for(const y of [.2,.7])box(b,x+(k-1)*.7,y,z+1.27,.64,.04,.03,'#a4a49a');}}
  }

  if(indoor){
   for(const x of [-8,8]){box(b,x,.55,-5,2,1.1,3,'#36525a');for(let z=-6;z<=-4;z++)box(b,x,.99,z,1.8,.08,.08,'#98b3ae');}
   for(const x of [-5,5])box(b,x,4.5,-10,.1,.08,2,'#b9e1de',true);
   box(b,0,.07,-4,2,.12,2,'#9e8271');
   if(area==='lab')for(const x of [-3.5,3.5]){box(b,x,1,-7,1.4,2,.7,'#364853');box(b,x,1.4,-6.62,1.1,.7,.025,'#73b9bd',true);box(b,x,.55,-6.5,1.2,.08,.45,'#a2b2ad');}
  }else{
   for(let i=0;i<9;i++)box(b,-10+i*2.5,.04,10,.9,.05,.15,'#d4a46c');
   if(area==='island')for(let i=0;i<6;i++)box(b,3+i*.5,-.45-i*.22,13+i*.65,9-i*.6,.5,1,'#4b686b');
  }
 }

 const station=PLACES.station.base;box(station,-17.5,-.12,0,12,.25,4,'#566d74',false,true);
 const clinic=PLACES.clinic.base;box(clinic,0,-.12,-17.5,4,.25,12,'#566d74',false,true);
 const high=PLACES.viaduct.base;
 for(let k=0;k<39;k++)box(high,-23+k*.285,-7+(k+.5)*7/39,0,.30,7/39,3.4,'#697b7d',false,true);
 for(const z of [-1.8,1.8])for(let k=0;k<13;k++)box(high,-23+k*.855,-6+k*7/13,z,.09,1.1,.09,'#9aa8a2',false,false,true);
 const tower=PLACES.tower.base;box(tower,0,-.14,28,4,.28,30,'#566d74',false,true);
 const pier=PLACES.cargo.base;
 box(pier,0,-.15,-22,4,.3,20,'#526a71',false,true);
 for(const x of [-2,2])for(let z=-30;z<-12;z+=3){box(pier,x,.5,z,.08,1,.08,'#627b80',false,false,true);box(pier,x,.95,z,.08,.06,3,'#9cae9c',false,false,true);}
 const shore=PLACES.island.base;
 box(shore,17.5,-.12,0,12,.25,4,'#566d74',false,true);box(shore,35,-.12,-17.5,4,.25,12,'#566d74',false,true);
 for(const [x,z] of [[-10,-10],[45,10],[45,-45]]){box(shore,x,1.8,z,3,3.6,2,'#50656d');for(let k=0;k<7;k++)box(shore,x,1+k*.24,z+1.03,2.5,.08,.08,'#a4aaa0');box(shore,x+.8,3.8,z,.17,.65,.17,'#c5a988');}
 for(const [cx,cz] of [[0,0],[35,0],[35,-35]])for(let i=0;i<3;i++)box(shore,cx-10+i*2.5,-.7-i*.18,cz+13.5,4.3,.7,2.5+i*.6,['#526a71','#445d66','#3d5460'][i]);
 return parts;
}
