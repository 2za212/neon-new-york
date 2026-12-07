import routes from './walkers.json';
import {quaternion} from './spatial.js';
const colors=['#638988','#a46c6c','#826a83','#788879','#ad8064','#596e81'];
  const skins=['#c0987b','#a17b68','#b89079','#ceaa8e'],hairs=['#393b40','#483f42','#51464b','#6f655d'];

export function pedestrians(make,place){
 const pool=new Map(),usage=new Map(),blocks=new Map();
 // A route can cross a cell boundary while the camera is still. Include its full path.
 for(const [i,route] of routes.entries()){
  const xs=route.points.map(p=>p[0]),zs=route.points.map(p=>p[2]);
  for(let x=Math.floor((Math.min(...xs)-210)/256);x<=Math.floor((Math.max(...xs)+210)/256);x++){
   for(let z=Math.floor((Math.min(...zs)-210)/256);z<=Math.floor((Math.max(...zs)+210)/256);z++){
    const key=x+','+z;if(!blocks.has(key))blocks.set(key,[]);blocks.get(key).push(i);
   }
  }
 }
 let last=-Infinity;return function update(time,eye,ground,cameraYaw,aspect){if(time-last<.10)return;last=time;
 usage.clear();
 // Reject people behind the camera before allocating articulated voxel parts. The margin
 // includes the third-person boom and keeps people at the edges during camera turns.
 const fx=-Math.sin(cameraYaw),fz=-Math.cos(cameraYaw),slope=Math.max(1,aspect)*.66;
 if(eye)for(const i of blocks.get(Math.floor(eye.x/256)+','+Math.floor(eye.z/256))||[]){
      const r=routes[i];
      const {speed,role,seed}=r,run=r.length/speed;
      const stop=role==='boarding'?Math.max(2,(46-2*run)*.5):role==='wait'?13:role==='browse'?5.5:role==='resident'?14:role==='porter'?8:2.3;
      const cycle=2*(run+stop),life=((time+r.phase)%cycle+cycle)%cycle,ret=life>=run+stop,l=ret?life-run-stop:life;
      const f=Math.min(1,Math.max(0,l/run)),t=ret?1-f:f,step=l<run?Math.sin(l*speed*5.6+seed):0;

 const v=t*(r.points.length-1),j=Math.min(r.points.length-2,Math.floor(v)),a=r.points[j],b=r.points[j+1],ratio=v-j;
 let px=a[0]+(b[0]-a[0])*ratio,pz=a[2]+(b[2]-a[2])*ratio,py=a[1]+(b[1]-a[1])*ratio;
 const dx=b[0]-a[0],dz=b[2]-a[2],span=Math.hypot(dx,dz)||1;
 const distance=eye?Math.hypot(px-eye.x,pz-eye.z):Infinity;if(distance>210)continue;
 if(cameraYaw!==null && distance>10){
  const vx=px-eye.x,vz=pz-eye.z,forward=vx*fx+vz*fz;
  if(forward < -8 || Math.abs(vx*fz-vz*fx)>Math.max(0,forward)*slope+12)continue;
 }
 if(ground&&distance<2.2&&Math.abs(eye.y-py)<1.7){const side=(eye.x-px)*(-dz)+(eye.z-pz)*dx>0?-1:1;
 for(const sign of [side,-side]){const shift=sign*.90*(1-distance/2.2)**.70,x=px-dz/span*shift,z=pz+dx/span*shift,h=ground(x,z);if(h!=null&&Math.abs(h-py)<.16){px=x;pz=z;py=h;break;}}}
 const yaw=Math.atan2(dx,dz)+(ret?Math.PI:0)+(l>=run&&['browse','wait','resident'].includes(role)?(seed%2?1.32:-1.22):0);
 const cos=Math.cos(yaw),sin=Math.sin(yaw),sz=r.human,full=distance<40;
 const coat=role==='porter'?'#718280':colors[(seed*5+Math.floor(seed/3))%colors.length],skin=skins[i%4],hair=hairs[i%4],pants=i%3?'#44505b':'#554c54';
 function box(x,y,z,w,h,d,color,rx=0){const list=pool.get(color)||[];pool.set(color,list);const slot=usage.get(color)||0;usage.set(color,slot+1);if(!list[slot])list[slot]={id:make('cube',color),active:false};const item=list[slot];item.active=true;
 const q=quaternion(rx,0,0),sy=Math.sin(yaw/2),cy=Math.cos(yaw/2);
 place(item.id,[px+(x*cos+z*sin)*sz,py+.012+.017*Math.abs(step)+y*sz,pz+(-x*sin+z*cos)*sz],[cy*q[0],sy*q[3],-sy*q[0],cy*q[3]],[w*sz,h*sz,d*sz]);}
      if(distance<45){
        const key='foot-shadow',list=pool.get(key)||[],slot=usage.get(key)||0;
        pool.set(key,list);usage.set(key,slot+1);
        if(!list[slot])list[slot]={id:make(key,'#101418'),active:false};
        const item=list[slot];item.active=true;
        place(item.id,[px,py+.022,pz],[0,Math.sin(yaw/2),0,Math.cos(yaw/2)],[.84*sz,1,.62*sz]);
      }
      if(!full){
        for(const s of [-1,1])box(s*.104,.39,s*step*.105,.175,.71,.22,pants,s*step*.24);
        box(0,1.07,0,.433,.67,.285,coat);box(0,1.525,.022,.26,.29,.23,skin);
        box(0,1.664,0,.28,.124,.25,hair);
        for(const s of [-1,1])box(s*.262,1.065,-s*step*.082,.13,.46,.162,coat,-s*step*.33);
        if(role==='porter'||role==='takeout'||role==='browse')box(.27,.68,.10,.30,.31,.22,'#a18569');
        else box(0,1.09,-.201,.30,.40,.16,'#647176');
        continue;
      }
      for(const side of [-1,1]){
        const swing=step*side;
        box(side*.104,.39,swing*.104,.168,.63,.19,pants,swing*.27);
        box(side*.104,.083,.05+swing*.18,.175,.128,.28,'#393d42');
      }
      box(0,.82,0,.39,.24,.285,coat);box(0,1.12,0,.433,.46,.281,coat);box(0,1.39,.014,.16,.14,.163,skin);
      box(0,1.54,.024,.26,.26,.222,skin);box(0,1.665,0,.281,.114,.25,hair);box(0,1.553,-.09,.266,.15,.081,hair);
      for(const side of [-1,1]){
        const swing=step*side;
        box(side*.265,1.106,-swing*.065,.130,.39,.16,coat,-swing*.38);
        box(side*.264,.887,-swing*.149,.12,.101,.132,skin);
      }
      if(role==='porter'){
        box(.22,.67,.20,.41,.29,.34,'#9c8065');box(.22,.70,.38,.068,.29,.027,'#ccb693');box(0,1.19,.151,.40,.065,.022,'#c9b37c');box(0,1.19,-.149,.40,.065,.022,'#c9b37c');
      }else if(role==='takeout'||role==='browse'){
        box(.29,.68,.057,.24,.30,.18,'#ad9477');box(.29,.871,.056,.125,.095,.044,'#796659');box(0,1.34,.157,.39,.086,.054,seed%2?'#c18e7d':'#81a3a0');box(-.15,1.19,.155,.072,.23,.049,coat);
      }else{
        box(0,1.09,-.201,.30,.40,.16,seed%2?'#796858':'#536c73');box(0,1.03,-.296,.24,.13,.05,'#66777b');for(const side of [-1,1])box(side*.15,1.17,.144,.044,.31,.034,'#6c716d');
      }
      // Layered fringe, eye sockets, cheek and uniform stitching remain readable at eye height.
      for(const s of [-1,1]){
        box(s*.066,1.563,.140,.039,.022,.015,'#3e3a3d');
        box(s*.069,1.588,.139,.058,.016,.015,hair);
        box(s*.139,1.529,.020,.033,.066,.054,skin);
        box(s*.103,1.635,.108,.072,seed%3===0?.081:.044,.057,hair);
        box(s*.106,.050,.066+s*step*.18,.179,.042,.29,'#30393f');
      }
      box(.006,1.518,.151,.045,.049,.039,skin);box(.005,1.473,.137,.059,.017,.010,'#956d61');
      box(.015,1.089,.151,.025,.36,.012,'#828884');box(-.109,1.188,.154,.105,.063,.018,role==='porter'?'#c8ae77':'#62767c');
      box(.018,1.681,seed%3===0?.042:0,role==='porter'?.32:.258,.068,seed%3===0?.30:.242,role==='porter'?'#687778':hair);
      box(-.095,1.441,-.088,.100,seed%4===0?.178:.067,.096,seed%4===0?hair:coat);

 }for(const [color,list] of pool){for(let i=usage.get(color)||0;i<list.length;i++){if(list[i].active){place(list[i].id,[0,-900,0],[0,0,0,1],[.0001,.0001,.0001]);list[i].active=false;}}}
 };}
