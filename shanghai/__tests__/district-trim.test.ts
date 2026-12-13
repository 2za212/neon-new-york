import {afterEach,expect,it,vi} from 'vitest';
import {districtTrim,type TrimJob,type TrimReply} from '../district-trim.ts';
import {roofLights} from '../roof-lights.ts';
import {towerGlass} from '../tower-glass.ts';
import sites from '../roof-caps.json';

class TrimWorker extends EventTarget{
 static current:TrimWorker;
 requests:TrimJob[]=[];
 terminate=vi.fn();
 constructor(){super();TrimWorker.current=this;}
 postMessage(job:TrimJob){this.requests.push(job);}
 reply(data:TrimReply){this.dispatchEvent(new MessageEvent('message',{data}));}
}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
function open(){
 vi.stubGlobal('Worker',TrimWorker);
 const queue=districtTrim(),w=TrimWorker.current;
 expect(queue.detail('0_-1')).toBeUndefined();
 w.reply({kind:'ready'});
 return {queue,w};
}
it('has only one speculative silhouette, without overriding the current street on a turn',async()=>{
 const {queue,w}=open();
 queue.prepare('west');queue.prepare('west');queue.prepare('north');
 const job=queue.detail('east');
 expect(w.requests.map(j=>[j.key,j.skyline])).toEqual([['west',true],['east',false]]);
 w.reply({kind:'mesh',id:2,mesh:null});
 expect(await job).toBeNull();
 w.reply({kind:'mesh',id:1,mesh:null});
 expect(queue.take('north')).toBeUndefined();
 queue.prepare('north');
 const sample=roofLights('0_-1',true)!;
 w.reply({kind:'mesh',id:3,mesh:sample});
 expect(queue.take('north')).toBe(sample);
 expect(queue.take('north')).toBeUndefined();
 expect(queue.stats()).toMatchObject({finished:1,silhouettes:1,errors:0});
 queue.dispose();
});
it('releases all waiters for local fallback on crash, timeout or a closed scene',async()=>{
 vi.useFakeTimers();
 for(const failure of ['timeout','worker','close']){
  const {queue,w}=open();
  queue.prepare('a');
  const job=queue.detail('b');
  if(failure==='worker')w.reply({kind:'error',id:1});
  if(failure==='timeout')vi.advanceTimersByTime(950);
  if(failure==='close')queue.dispose();
  expect(await job).toBeUndefined();
  expect(queue.online()).toBe(false);
  expect(queue.detail('a')).toBeUndefined();
  expect(w.terminate).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
 }
});
it('fits twelve separate light panels in the unused right edge of the lettering atlas',()=>{
 const data=new Uint8Array(4096*1536*4);
 towerGlass(data);
 const codes=new Set<number>();
 for(let y=0;y<1536;y++)if(data.subarray(y*16384,(y*4096+3840)*4).some(v=>v!==0))throw Error('Clipped lettering');
 for(let id=0;id<12;id++){
  let hash=0;
  for(let y=0;y<192;y++)for(let x=0;x<112;x++){
   const i=4*(3848+128*(id%2)+x+(296+(id>>1)*208+y)*4096);
   if(data[i+3]!==255)throw Error('Incomplete panel '+id);
   hash=Math.imul(hash,31)+data[i]!+data[i+1]!*257+data[i+2]!*65537;
  }
  codes.add(hash);
 }
 expect(codes.size).toBe(12);
});
it('keeps every light panel aligned across the complete skyline and leaves ground entrances clear',()=>{
 const motifs=new Set<number>();
 let count=0;
 for(const key of Object.keys(sites)){
  const faces=(skyline:boolean)=>{
   const attr=roofLights(key,skyline)!.attributes;
   const uv=attr.uv1 as Float32Array,p=attr.position as Float32Array;
   const list:number[]=[];
   for(let j=0;j<uv.length;j+=2)if(uv[j]===195){
    const index=j*1.5;
    if(p[index+1]!<13.7)throw Error('Low mount '+key);
    motifs.add(uv[j+1]!);
    list.push(uv[j+1]!,p[index]!,p[index+1]!,p[index+2]!);
   }
   return list;
  };
  const near=faces(false);
  expect(faces(true)).toEqual(near);
  count+=near.length/16;
 }
 expect(motifs.size).toBe(12);
 expect(count).toBeGreaterThan(1000);
},30000);
