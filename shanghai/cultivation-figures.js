import {opponentFigure} from './opponent-pose.js';
import {enemyRegalia} from './enemy-regalia.js';
import {ratFigure} from './rat-figure.js';
export function enemyFigure(r,kind,theme,rank='earth'){
 const regalia=rank==='earth'?null:enemyRegalia(r,rank,kind);
 if(rank==='crown')return regalia;
 let origin=[0,0,0];const scale=kind==='boss'?1.65:kind==='armor'?1.15:1;
 const draw=kind==='rat'?ratFigure(r):opponentFigure({model:(shape,color,lit)=>r.model(shape,kind==='armor'&&color==='#648b87'?'#8c8b85':color,lit),pose:(id,pos,q,size)=>r.pose(id,pos.map((v,i)=>origin[i]+(v-origin[i])*scale),q,size.map(v=>v*scale))},kind!=='student',true);
 const parts=[];const add=(x,y,z,w,h,d,c,lit=false)=>parts.push({x,y,z,w,h,d,id:r.model('cube',c,lit)});
 if(kind==='machine'){
  for(const x of [-.38,.38]){add(x,.25,0,.3,.5,.6,'#344c5e');for(const z of [-.2,.2])add(x,.16,z,.34,.1,.16,'#677d87');}
  add(0,.7,0,.95,.65,.7,'#73888a');add(0,1.15,0,.68,.23,.55,'#4d626e');add(0,1.16,.29,.5,.09,.04,'#e9b46e',true);
  add(.57,.85,.3,.2,.2,.85,'#455463');for(let i=0;i<5;i++)add(-.3+i*.15,.76,.365,.065,.32,.025,'#354453');
 }else if(kind==='spore'){
  for(let i=0;i<3;i++)add(0,.25+i*.25,0,.65+(i===1?.2:0),.24,.65+(i===1?.2:0),'#537c7b');
  for(const x of [-.4,.4])for(const z of [-.3,.3]){add(x,.18,z,.24,.25,.3,'#728d89');add(x*.7,.9,z*.8,.17,.23,.17,'#b49a83');}
  add(0,.95,.38,.32,.14,.13,'#e9bc83',true);
 }else if(kind==='armor'||kind==='boss'){
  for(let i=0;i<5;i++)add(0,.95,-.5+i*.23,.7,.18,.18,kind==='boss'?'#77889a':'#9b988b');
  for(const x of [-.4,.4]){add(x,.8,.8,.17,.4,.23,'#b5b3a0');add(x,.99,.8,.13,.13,.14,'#cebc93');}
 }
 if(theme){const tint={tide:'#6cb6b9',crystal:'#b09ccd',crown:'#d8ba88',ember:'#d79573'}[theme]||'#99c7c5';
  for(const side of [-1,1])for(let k=0;k<3;k++){const x=side*(.3+k*.13);add(x,1.12+k*.17,-.22+k*.16,.18,.24,.18,tint,k===2);}
  if(theme==='crown')for(let k=0;k<5;k++)add((k-2)*.22,1.65+(.2-Math.abs(k-2)*.06),.65,.13,.32,.16,tint,k%2===0);
  if(theme==='tide')for(const side of [-1,1])add(side*.56,.59,-.14,.23,.32,.8,'#4b818b');
 }
 return (x,y,z,yaw=0,action)=>{
  regalia?.(x,y,z,yaw,action);origin=[x,y,z];if(!['machine','spore'].includes(kind))draw(x,y,z,yaw,action);
  const c=Math.cos(yaw),s=Math.sin(yaw),phase=action?.phase;
  const charge=phase==='plant'?1:phase==='gather'?Math.min(1,action.time/(action.duration||1)):0;
  const kick=phase==='strike'?Math.max(0,1-action.time/.22):0;
  for(const p of parts){
   const cannon=kind==='machine'&&p.x>.5,bulb=kind==='spore'&&p.y>.3;
   const stretch=bulb?1+.18*charge-.12*kick:1;
   const localZ=p.z+(cannon?-.25*charge+.38*kick:0);
   r.pose(p.id,[x+(c*p.x+s*localZ)*scale,y+p.y*scale*stretch,z+(-s*p.x+c*localZ)*scale],[0,Math.sin(yaw/2),0,Math.cos(yaw/2)],[p.w*scale*stretch,p.h*scale*stretch,p.d*scale]);
  }
 };
}
