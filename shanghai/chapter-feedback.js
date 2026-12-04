import {hallX} from './prologue-set.js';
const q=[0,0,0,1];
export function chapterProps(r){
 const pieces=new Map(),shown=new Set();
 function box(key,color,lit,x,y,z,w,h,d,rotation=q){
  let part=pieces.get(key);if(!part){part={id:r.model('cube',color,lit),visible:false};pieces.set(key,part);}
  shown.add(key);part.visible=true;r.pose(part.id,[x,y,z],rotation,[w,h,d]);
 }
 function finish(){for(const [key,part] of pieces){if(part.visible&&!shown.has(key)){r.pose(part.id,[0,-900,0],q,[.001,.001,.001]);part.visible=false;}}shown.clear();}
 return {hide(){shown.clear();finish();},draw({phase,clock,age,p,charge,cut,cutAge,tapAge,flow,tip,dockY,restored}){
  const school=phase==='practice',teacher=phase==='arrival'||phase==='breath';
  if(teacher||phase==='dock'||phase==='market'){
   const [x,y,z]=teacher?[hallX,0,-1.5]:phase==='market'?[114,p.y,-189.8]:[128,p.y,165.5];
   const span=.76+.045*Math.sin(clock*3);
   for(const s of [-1,1])for(const t of [-1,1]){
    box('edge-x'+s+t,'#b8dcc9',true,x+s*(span-.13),y+.053,z+t*span,.30,.022,.05);
    box('edge-z'+s+t,'#b8dcc9',true,x+s*span,y+.053,z+t*(span-.13),.05,.022,.30);
   }
  }
  if(school){
   const x=hallX-.20,z=.40;
   box('base','#405559',false,x+.30,.08,z,.66,.16,.49);
   box('post','#996f50',false,x+.40,.77,z,.10,1.42,.10);
   box('arm','#987353',false,x+.15,1.52,z,.61,.085,.10);
   box('clip','#ba955d',false,x,1.48,z,.16,.09,.09);
   box('top','#f1d6a6',true,x,1.36,z,.16,.20,.027);
   const t=Math.min(1,cutAge/.82),wave=cut?Math.sin(t*3.4)*.17:Math.sin(tapAge*21)*.12*Math.max(0,1-tapAge/.72);
   const angle=cut?t*1.47:wave;
   box('ribbon','#f5ca83',true,x+wave+(cut?t*.33:0),1.10-(cut?t*t*1.01:0),z+(cut?t*.11:0),.165,.32,.04,[0,0,Math.sin(angle/2),Math.cos(angle/2)]);
  }
  if(phase==='breath'&&charge>0){
   const w=Math.min(1,charge/1.1);
   for(let i=0;i<6;i++){const a=clock*2.3+i*Math.PI/3;
    box('breath'+i,'#94cfc4',true,hallX+p.x+Math.sin(a)*(.5-.27*w),p.y+.79+w*.24+Math.cos(a)*.1,p.z+Math.cos(a)*.31,.034,.047,.034);}
  }
  if(flow>0&&tip){
   const [x,y,z,a]=tip;
   box('aura','#a7f4e3',true,x,y,z,.058,.058,.15*flow,[0,Math.sin(a/2),0,Math.cos(a/2)]);
  }
  if(phase==='dock'||phase==='beast'||phase==='safe'||phase==='retry'){
   const open=phase==='safe'||(restored&&phase==='dock'),t=open?Math.min(1,age/4.2):0;
   const x=128-3*t-5*t*t,z=180+4*t*t,y=-1.23+.04*Math.sin(clock*2);
   const boat=(key,c,l,dx,dy,dz,w,h,d)=>box('ferry'+key,c,l,x+dx,y+dy,z+dz,w,h,d);
   boat('hull','#426679',false,0,0,0,5.2,.64,1.58);boat('bow','#537981',false,-2.68,.04,0,.55,.44,1.16);boat('deck','#a9977c',false,0,.37,0,4.94,.12,1.5);
   boat('cabin','#739597',false,.15,.81,0,3.26,.8,1.22);boat('roof','#3c5964',false,.15,1.24,0,3.47,.13,1.48);
   for(const side of [-1,1])for(let i=0;i<4;i++)boat('window'+side+i,'#d0ba87',true,-.96+i*.69,.9,side*.62,.55,.37,.042);
   for(const side of [-1,1]){
    boat('rubrail'+side,'#344850',false,0,.17,side*.81,4.95,.12,.09);
    for(let k=0;k<5;k++)boat('fender'+side+k,'#38444a',false,-1.88+k*.94,.03,side*.875,.23,.33,.13);
    boat('handrail'+side,'#a4ada2',false,-1.97,.89,side*.64,.83,.045,.055);
    for(const dx of [-2.31,-1.64])boat('post'+side+dx,'#788b8b',false,dx,.67,side*.64,.052,.45,.052);
   }
   for(let i=0;i<4;i++)boat('vent'+i,'#758485',false,.7+i*.12,1.34,-.04,.064,.11,.49);
   boat('nav','#a0e3cb',true,-2.06,.52,-.62,.12,.13,.12);
   for(let i=0;i<3;i++)box('signal'+open+i,open?'#9be3c2':'#f1a775',true,129.47+i*.13,1.6+dockY,165.95,.09,.10,.08);
   if(t>0)for(let i=0;i<3;i++)boat('wake'+i,'#85b3b1',false,2.9+i*.57,-.21,.19*Math.sin(clock*3+i),.45,.035,.65+i*.22);
  }
  finish();
 }};
}
export const fightNotes=()=>({charged:false,swung:0,edgeHits:0,plainHits:0,checks:0,followups:0});
export function schoolNote(n){
 if(!n)return '首次对练已登记。';
 if(n.edgeHits)return '附锋碰到过林澈的护具。';
 if(n.swung)return '你在场上挥出过附锋，这次没有得分。';
 if(n.charged)return '你在场上聚过气，尚未挥出附锋。';
 if(n.plainHits)return '你的得分来自普通斩。';
 return '这次交手还没有碰到对方的护具。';
}
export function dockNote(n,first){
 if(!n)return '停航解除。';
 if(first==='渡口'&&n.edgeHits)return '附锋首次命中，记于上海渡口。'+(n.followups?'你趁它缩爪又追中一剑。':'');
 if(n.followups)return '附锋让前爪缩回，你抓住空当追中了一剑。';
 if(n.checks)return '附锋截住前爪，江兽的下一扑因此推迟。';
 if(n.edgeHits)return '你在泊位以附锋命中过江兽。';
 return '你靠普通斩守住了泊位。';
}
