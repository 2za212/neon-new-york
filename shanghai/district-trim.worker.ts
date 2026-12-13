import {roofLights} from './roof-lights.ts';
import type {TrimJob,TrimReply} from './district-trim.ts';

// Survey rows and materials are immutable. Only the per-request arrays move
// between threads. The renderer remains the sole owner of GPU resources.
const port=self as unknown as {
 addEventListener(type:'message',listener:(event:MessageEvent<TrimJob>)=>void):void;
 postMessage(reply:TrimReply,transfer?:Transferable[]):void;
};
port.addEventListener('message',({data:{id,key,skyline}})=>{
 try{
  const mesh=roofLights(key,skyline)??null;
  const buffers=new Set<ArrayBuffer>();
  if(mesh)for(const stream of [mesh.vertices,mesh.indices,mesh.aabb,...Object.values(mesh.attributes)]){
   if(ArrayBuffer.isView(stream)&&stream.buffer instanceof ArrayBuffer)buffers.add(stream.buffer);
  }
  port.postMessage({kind:'mesh',id,mesh},[...buffers]);
 }catch{port.postMessage({kind:'error',id});}
});
port.postMessage({kind:'ready'});
