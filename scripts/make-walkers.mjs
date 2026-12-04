import fs from 'node:fs';
const src=fs.readFileSync('../下班人流.js','utf8').replaceAll('\r\n','\n'),slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const coats=src.match(/colors=(\[[^\n;]+\]);/)[1],skin=slice('  const skins=', '  let last=');
const model=src.slice(src.indexOf('      if(!full){'),src.indexOf('    });\n    mesh.count=nearCount')).replace(/      piece\.position\.set\(p\.x,foot.*\n/,'');
const advance=slice('      const {speed,role,seed}', '      const p=r.path.at');
fs.writeFileSync('shanghai/walkers.js',`import routes from './walkers.json';\nimport {quaternion} from './spatial.js';\nconst colors=`+coats+';\n'+skin+`
export function pedestrians(make,place){
 const pool=new Map();let last=-Infinity;return function update(time,eye,ground){if(time-last<.10)return;last=time;
 const usage=new Map();
 for(const [i,r] of routes.entries()){
`+advance+`
 const v=t*(r.points.length-1),j=Math.min(r.points.length-2,Math.floor(v)),a=r.points[j],b=r.points[j+1],ratio=v-j;
 let px=a[0]+(b[0]-a[0])*ratio,pz=a[2]+(b[2]-a[2])*ratio,py=a[1]+(b[1]-a[1])*ratio;
 const dx=b[0]-a[0],dz=b[2]-a[2],span=Math.hypot(dx,dz)||1;
 const distance=eye?Math.hypot(px-eye.x,pz-eye.z):Infinity;if(distance>210)continue;
 if(ground&&distance<2.2&&Math.abs(eye.y-py)<1.7){const side=(eye.x-px)*(-dz)+(eye.z-pz)*dx>0?-1:1;
 for(const sign of [side,-side]){const shift=sign*.90*(1-distance/2.2)**.70,x=px-dz/span*shift,z=pz+dx/span*shift,h=ground(x,z);if(h!=null&&Math.abs(h-py)<.16){px=x;pz=z;py=h;break;}}}
 const yaw=Math.atan2(dx,dz)+(ret?Math.PI:0)+(l>=run&&['browse','wait','resident'].includes(role)?(seed%2?1.32:-1.22):0);
 const cos=Math.cos(yaw),sin=Math.sin(yaw),sz=r.human,full=distance<40;
 const coat=role==='porter'?'#718280':colors[(seed*5+Math.floor(seed/3))%colors.length],skin=skins[i%4],hair=hairs[i%4],pants=i%3?'#44505b':'#554c54';
 function box(x,y,z,w,h,d,color,rx=0){const list=pool.get(color)||[];pool.set(color,list);const slot=usage.get(color)||0;usage.set(color,slot+1);if(!list[slot])list[slot]={id:make('cube',color),active:false};const item=list[slot];item.active=true;
 const q=quaternion(rx,0,0),sy=Math.sin(yaw/2),cy=Math.cos(yaw/2);
 place(item.id,[px+(x*cos+z*sin)*sz,py+.012+.017*Math.abs(step)+y*sz,pz+(-x*sin+z*cos)*sz],[cy*q[0],sy*q[3],-sy*q[0],cy*q[3]],[w*sz,h*sz,d*sz]);}
`+model.replace('        return;','        continue;')+`
 }for(const [color,list] of pool){for(let i=usage.get(color)||0;i<list.length;i++){if(list[i].active){place(list[i].id,[0,-900,0],[0,0,0,1],[.0001,.0001,.0001]);list[i].active=false;}}}
 };}
`);
