const fs=require('fs'),path=require('path'),{chromium}=require(path.join(process.env.LOCALAPPDATA,'Temp/west-map-check/node_modules/playwright-core'));
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--ignore-gpu-blocklist']});try{const p=await b.newPage();await p.route('**/program-group-*.js',async route=>{const res=await route.fetch(),body=await res.text();
 const match=body.match(/\}([\w$]+)\.count=([\w$]+)\.length\*([\w$]+),([\w$]+)\.count=\2\.length,/);
 if(!body.includes('east-sailing')||!match)return route.fulfill({response:res,body});
 const prefix='}globalThis.__shanghaiPedestrians='+match[2]+'.map(({path,heights,role,phase,speed,seed,human,length,begin})=>({role,phase,speed,seed,human,length,points:heights.map(p=>[p.x,p.y,p.z])})),';
 await route.fulfill({response:res,body:body.replace(match[0],prefix+match[0].slice(1))});});
 await p.goto('http://localhost:8942/?view=bend&patrol=1',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>globalThis.__shanghaiPedestrians?.length>0,null,{timeout:100000});const people=await p.evaluate(()=>globalThis.__shanghaiPedestrians);fs.writeFileSync(process.argv[2],JSON.stringify(people));console.log(people.length+' supported pedestrian routes');
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
