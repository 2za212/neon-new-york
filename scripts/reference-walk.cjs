const fs=require('node:fs'),path=require('node:path');
const {chromium}=require(path.join(process.env.TEMP,'west-map-check/node_modules/playwright-core'));
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--ignore-gpu-blocklist','--js-flags=--max-old-space-size=6144']});try{
 const p=await b.newPage({viewport:{width:1152,height:720}}),errors=[];
 p.on('pageerror',e=>{errors.push(String(e));console.log('pageerror',String(e));});
 p.on('console',m=>{if(['error','warning'].includes(m.type())&&!m.text().includes('GPU stall')) console.log(m.type(),m.text().slice(0,250));});
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 await p.goto('http://localhost:8942/?play=home&patrol=1',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.heroAudit?.mode==='home',null,{timeout:150000});
 const state=()=>p.evaluate(()=>({mode:heroAudit.mode,position:heroAudit.position.toArray(),combat:heroAudit.state,status:document.getElementById('hero-status').innerText}));
 const ignoredSnap=async n=>{const before=await p.evaluate(()=>document.querySelector('#app').forgeaxFrameProgress?.completed?.frameId??0);await p.waitForFunction(b=>(document.querySelector('#app').forgeaxFrameProgress?.completed?.frameId??0)>b+2,before,{timeout:30000});return p.screenshot({path:path.join(__dirname,n+'.jpg'),type:'jpeg',quality:85});};
 await p.waitForTimeout(4500);const snap=async()=>{};console.log('loaded',await p.evaluate(()=>Object.keys(heroAudit.clips).length));await snap('01-主卧');await p.mouse.move(190,210);await p.mouse.down();await p.mouse.move(232,210);await p.mouse.up();
 async function walk(x,z){await p.evaluate(async([x,z])=>{
   const keys=new Set();let stuck=0;const key=(code,on)=>window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}));
   for(let k=0;k<450;k++){
     const q=heroAudit.position,dx=x-q.x,dz=z-q.z,needed=new Set();
     if(Math.abs(dx)>.075)needed.add(dx>0?'KeyD':'KeyA');if(Math.abs(dz)>.075)needed.add(dz>0?'KeyS':'KeyW');
     for(const c of keys)if(!needed.has(c))key(c,false);for(const c of needed)if(!keys.has(c))key(c,true);
     keys.clear();for(const c of needed)keys.add(c);if(!needed.size)break;
     const prev=q.clone();heroAudit.tick(.045,performance.now());if(prev.distanceTo(q)<.002)stuck++;else stuck=0;
     if(stuck>24)throw Error('blocked '+q.toArray()+' toward '+[x,z]);
     if(k%12===0)await new Promise(r=>setTimeout(r,0));
   }for(const c of keys)key(c,false);
   if(Math.hypot(heroAudit.position.x-x,heroAudit.position.z-z)>.35)throw Error('miss '+heroAudit.position.toArray()+' -> '+[x,z]);
 },[x,z]);}
 await p.keyboard.press('e');
 await walk(-2.73,-1.73);await walk(-2.73,-.16);await walk(-1.3,.23);
 async function pan(dx){await p.mouse.move(280,315);await p.mouse.down();await p.mouse.move(280+dx,315);await p.mouse.up();}
 await pan(480);await snap('02-客餐厅');await pan(-480);
 await walk(1.25,.2);await walk(1.25,-1.78);await walk(1.25,.2);
 await walk(5.12,.20);await walk(5.12,-1.83);await walk(5.12,.2);
 await walk(2.98,.35);await walk(2.98,2.72);await walk(2.98,.35);
 await walk(5.10,.48);await walk(5.10,2.64);await walk(5.10,.48);
 await walk(-.15,.43);await walk(2.78,.43);await walk(2.90,.48);await walk(5.8,.45);await walk(6.65,.43);await walk(6.65,-1.75);await walk(7.77,-1.75);await walk(7.77,4.9);
 console.log('landing',await state());await snap('03-单元楼道');await p.keyboard.press('e');if((await state()).mode!=='street')throw Error('exit');
 const data=await p.evaluate(()=>{const door=heroAudit.position.toArray();const tiles=[];for(const [x,z,w,h,step] of [[door[0]-35,door[2]-35,80,80,.75],[-16,372,110,102,.7],[-265,-755,585,1270,1.8],[-2100,-1250,4300,2800,5]]){
 let vals=[];for(let j=0;j<h/step;j++)for(let i=0;i<w/step;i++){let q=streetPatrol.stand(x+i*step,.315,z+j*step,.26);if(q?.error)q=streetPatrol.stand(x+i*step,0,z+j*step,.26);vals.push(q&&!q.error?Math.max(0,Math.min(254,Math.round((q.y+2)*12))):255);}
 tiles.push({x,z,w:Math.ceil(w/step),h:Math.ceil(h/step),step,data:btoa(vals.map(v=>String.fromCharCode(v)).join(''))});}
 return {door,tiles};});
 const encodeHeightmap=require('./encode-heightmap.cjs');
 data.tiles=data.tiles.map(({data,...tile})=>({...tile,...encodeHeightmap(Buffer.from(data,'base64'))}));
 fs.writeFileSync(path.resolve(__dirname,'../shanghai/walk-grid.json'),JSON.stringify(data));console.log('door',data.door);
 }finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});