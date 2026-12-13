import {expect,it} from 'vitest';
import {roofLights} from '../roof-lights.ts';
import caps from '../roof-caps.json';
import {urbanProfiles,profileStart,profileStride} from '../urban-profiles.ts';

it('keeps surveyed roof colours and bounds through the skyline transition with a single trim draw',()=>{
 const districts=new Set<number>(),types=new Set<number>();
 let total=0;
 for(const [key,rows] of Object.entries(caps)){
  const plans=urbanProfiles[key]!;
  for(const skyline of [false,true]){
   const tile=roofLights(key,skyline)!;
   expect(tile.submeshes).toHaveLength(1);
   const {position,uv1,normal}=tile.attributes as Record<string,Float32Array>;
   let owner=0,channels=0,top=profileStart;
   for(let i=0;i<uv1!.length;i+=2){
    const style=uv1![i]!,tag=uv1![i+1]!,v=i*1.5;
    if(style<129||style>151||normal![v+1]!<.99)continue;
    if(style<=144){
     while(owner<plans.length&&top>=plans[owner]!.length){owner++;top=profileStart;}
     const zone=Math.floor(tag/256);
     if(plans[owner]?.[top+6]!==style||zone!==plans[owner]?.[0]||tag%16===0||tag%256<16||tag>=2048)
      throw Error('Invalid roof code in '+key);
     top+=profileStride;
     districts.add(zone);types.add(style);
    }else{
     if(skyline||!owner&&top===profileStart)throw Error('Unregistered trim in '+key);
     const [x,y,z,w,d,a]=rows[owner] as [number,number,number,number,number,number];
     const plan=plans[owner]!;
     if(style!==145+plan[0]!||plan.length<=profileStart)throw Error('Invalid channel in '+key);
     for(let j=v;j<v+12;j+=3){
      const dx=position![j]!-x,dz=position![j+2]!-z;
      const u=dx*Math.cos(a)+dz*Math.sin(a),q=dz*Math.cos(a)-dx*Math.sin(a);
      if(Math.abs(u)>w*.5-.54||Math.abs(q)>d*.5-.54||Math.abs(position![j+1]!-y-.032)>.0005)
       throw Error('Channel outside surveyed roof in '+key);
     }
     channels++;
    }
    i+=6;
   }
   if(channels>rows.length)throw Error('Exceeded one channel per building in '+key);
   total+=channels;
  }
 }
 expect(districts.size).toBe(7);
 expect(types.size).toBe(16);
 expect(total).toBeGreaterThan(3000);
},30000);
