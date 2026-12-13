import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

// Record the same owner as the acceptance script, outside all performance
// samples. Keep compositor timestamps and acknowledge before writing to disk.
export async function recordTour(page,section,ride){
 const root=process.env.SHANGHAI_RECORD_CACHE;
 if(!root)return;
 const out=resolve(root,section);
 await mkdir(out,{recursive:true});
 const client=await page.context().newCDPSession(page);
 const shots=[],pending=[];
 let errors=0;
 client.on('Page.screencastFrame',event=>{
  client.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
  const at=event.metadata.timestamp;
  if(!Number.isFinite(at)||shots.length&&at<=shots.at(-1).at)return;
  const name=String(shots.length).padStart(6,'0')+'.jpg';
  shots.push({name,at});
  pending.push(writeFile(resolve(out,name),Buffer.from(event.data,'base64')).catch(()=>{errors++;}));
 });
 try{
  await client.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1280,maxHeight:720,everyNthFrame:1});
  await ride();
 }finally{
  await client.send('Page.stopScreencast');
  await client.detach();
  await Promise.all(pending);
  await writeFile(resolve(out,'capture-times.json'),JSON.stringify({errors,shots}));
 }
 if(errors||shots.length<2)throw Error('No usable owner capture for '+section);
}
