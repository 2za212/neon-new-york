import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
// Capture the same owner browser used by the engine acceptance runner.
export async function recordPlay(page,label='完整流程',{fps=10}={}){
 const folder=resolve(process.env.SHANGHAI_RECORD_CACHE||'artifacts/cultivation/recording',String(Date.now()));await mkdir(folder,{recursive:true});
 const cdp=await page.context().newCDPSession(page),frames=[],pending=[];let previous=-Infinity;
 cdp.on('Page.screencastFrame',event=>{
  cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
  const now=event.metadata.timestamp;if(now-previous<1/fps-.005)return;previous=now;
  const name=String(frames.length).padStart(6,'0')+'.jpg';frames.push({name,at:now});pending.push(writeFile(resolve(folder,name),Buffer.from(event.data,'base64')));
 });
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:78,maxWidth:1280,maxHeight:720,everyNthFrame:fps>15?1:2});
 return async function finish(){
  await cdp.send('Page.stopScreencast');await Promise.all(pending);await cdp.detach();
  if(frames.length<2)throw Error('Owner browser produced no recording frames');
  const concat=frames.map((f,i)=>`file '${f.name}'\nduration ${Math.max(.01,frames[i+1]?frames[i+1].at-f.at:.1)}`).join('\n')+`\nfile '${frames.at(-1).name}'\n`;
  await writeFile(resolve(folder,'frames.txt'),concat);await writeFile(resolve(folder,'frames.json'),JSON.stringify({frames:frames.length,seconds:frames.at(-1).at-frames[0].at,source:'ForgeaX project play owner browser; real UI and keyboard input; automated simulation stepping'}));
  const video=resolve('artifacts/cultivation/上海篇-'+label+'-流程实录.mp4');
  const ffmpeg=resolve('.video-tools/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe');
  await new Promise((yes,no)=>{const proc=spawn(ffmpeg,['-y','-loglevel','error','-f','concat','-safe','0','-i',resolve(folder,'frames.txt'),'-vf','scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2','-r','24','-c:v','libx264','-preset','fast','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart',video],{windowsHide:true,stdio:['ignore','ignore','pipe']});let error='';proc.stderr.on('data',d=>error+=d);proc.on('error',no);proc.on('exit',code=>code===0?yes():no(Error(error)));});
  return {video,firstFrameAt:frames[0].at,frames:frames.length,seconds:frames.at(-1).at-frames[0].at};
 };
}
