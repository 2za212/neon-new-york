// The glyph contours and the NEKO module are from 七街 · 雨夜换乘口.
// Bake the same identity into the camera-facing sides of real shop fixtures.
import fs from 'node:fs';
import {clearShopHeaders} from './clear-shop-headers.mjs';
const root=new URL('../shanghai/',import.meta.url);
const data=n=>JSON.parse(fs.readFileSync(new URL(n+'.json',root)));
const glyphs=data('../scripts/qijie-glyphs'),caps=data('roof-caps'),plan=data('urban-profiles');
const readouts=[
 '七街夜市','沸港火锅','光栅影院','潮汐通讯','本帮小炒','生煎','游戏厅','音浪',
 '夜航旅舍','药房','夜宵食堂','云端茶社','便利店','快递','花园公寓','咖啡',
 '东港机电','修理','沪江货运','仪表','黄浦电台','西岸商行','北港','终端',
 '数码广场','夜航食集','上海影剧院','霓虹电玩','鲜鱼','茶屋','南门','速递',
 'NEKO','24H','07','龍門','出','地铁','沪','夜航',
 '沸港火锅','霓虹电玩','本帮小炒','热汤面','药房','潮汐通讯','生煎小笼','七街夜市',
 '← 外滩','浦东 ↑','换乘口','七号线','七街站','夜航末班车','金鱼食堂','夜市入口',
 '公寓','快递','便民药房','东港货运','机电修理','霓虹剧场','商行','商店'];

const secondary=['07','HOT POT','CINEMA','LINK','LOCAL','FOOD','ARCADE','FM 07','NIGHT','24H','DINER','TEA','MART','EMS','APT','CAFE','EAST','LAB','DOCK','LAB','FM','WEST','N','LINK','DATA','24H','SHOW','GAME','FISH','TEA','S','EMS','N E K O','NIGHT MARKET','Q I J I E','ARCADE','EXIT','METRO','S H','CAFE',
'FEI GANG / HOT POT + 24H','NEON ARCADE / GAME CENTER','NIGHT MARKET','SOUP','24H','LINK','SHANGHAI','QIJIE NIGHT MARKET','THE BUND','PUDONG','TRANSFER','LINE 07','QIJIE','LAST TRAIN','GOLD FISH','ENTRANCE','GARDEN','EXPRESS','PHARMACY','DOCK','SERVICE','CINEMA','MARKET','STORE'];
const masks=[];
for(let id=0;id<64;id++){
 const plate=new Uint8Array(240*68);
 const dot=(x,y,n)=>{const j=id<32?x*240+y:y*240+x;if(j>=0&&j<plate.length)plate[j]=n};
 function text(line,x,y,width,height,col,vert=false){
  const list=Array.from(line,c=>{if(!glyphs[c])throw Error('missing '+c);return glyphs[c]});
  let total=list.reduce((n,g)=>n+(vert?g[1]:g[0])+2,0)-2;
  const scale=Math.min((vert?height:width)/total,(vert?width:height)/Math.max(...list.map(g=>vert?g[0]:g[1])));
  let at=((vert?height:width)-total*scale)*.5;
  for(const [w,h,spans] of list){
   const dx=x+(vert?(width-w*scale)*.5:at),dy=y+(vert?at:(height-h*scale)*.5);
   for(const [u,v,l] of spans){
    for(let i=Math.round(dx+u*scale);i<Math.round(dx+(u+l)*scale);i++)
     for(let j=Math.round(dy+v*scale);j<Math.round(dy+(v+1)*scale);j++)dot(i,j,col);
   }
   at+=((vert?h:w)+2)*scale;
  }
 }
 if(id<32){
  text(readouts[id],4,5,60,197,1,true);
  text(secondary[id],4,210,60,22,2);
 }else if(id===32){
  const art=['..XX...........XX..','..XWX.........XWX..','..XWPXX.....XXPWX..','..XWPPWXXXXXWPPWX..','..XWWWWWWWWWWWWWX..','.XWWWWWWWWWWWWWWWX.','.XWWDDWWWWWWWDDWWX.','XWWDDDDWWWWWDDDDWWX','XWWWWWWWWPWWWWWWWWX','XWPPWWDWDWDWDWWPPWX','.XWWWWWDDWDDWWWWWX.','..XXWWWWWWWWWWWXX..','....XPPPPGPPPPX....','...XWWWWGGGWWWWX...'];
  for(const [y,row] of art.entries())for(let x=0;x<row.length;x++){
   const v=({X:2,W:1,P:3,G:4})[row[x]];
   if(v)for(let i=0;i<12;i++)for(let j=0;j<3;j++)dot(6+x*12+i,3+3*y+j,v);
  }
  // Square signs pack their horizontal coordinate at 4x resolution.
  text('NEKO',6,48,48,12,3);
  for(let y=48;y<=61;y++){
   const row=plate.slice(y*240,y*240+60);
   for(let x=0;x<240;x++)dot(x,y,row[x>>2]);
  }
  text('GAME CENTER',0,62,60,6,1);
  for(let y=62;y<68;y++){const row=plate.slice(y*240,y*240+60);for(let x=0;x<240;x++)dot(x,y,row[x>>2]);}
 }else if(id<40){
  function square(s,y,h,col){text(s,1,y,66,h,col);for(let j=y;j<y+h;j++){const row=plate.slice(j*240,j*240+68);for(let x=0;x<240;x++)dot(x,j,row[Math.floor(x*68/240)]);}}
  square(readouts[id],1,48,1);square(secondary[id],52,13,2);
 }else{
  text(readouts[id],1,0,238,50,1);
  text(secondary[id],4,53,232,14,2);
 }
 for(let j=0;j<plate.length;){
  let k=j+1;while(plate[k]===plate[j]&&k-j<63)k++;
  masks.push(((k-j)<<2)|(plate[j]===4?3:plate[j]));j=k;
 }
}
fs.writeFileSync(new URL('arcade-type.json',root),JSON.stringify(Buffer.from(masks).toString('base64'))+'\n');
const lamps={},points=[],used=new Set();
const round=n=>+n.toFixed(4);
function add(key,x,z,nx,nz,bottom,w,h,id,pal,face=0,gap=.64){
 const row=[x,z,nx,nz,bottom,w,h,id,pal,face,gap].map(round);
 (lamps[key]??=[]).push(row);points.push(row);used.add(id);
}
const a=Math.PI*.05,C=Math.cos(a),S=Math.sin(a);
const X=(u,v)=>123.937+C*u-S*v,Z=(u,v)=>-193.078+S*u+C*v;
const inside=(x,z)=>Math.abs((z+193.078)*C-(x-123.937)*S)<18&&Math.abs((x-123.937)*C+(z+193.078)*S+16)<75;
function hero(u,side,bottom,w,h,id,pal,face=0,r=10.32,gap=.6){
 add('0_-1',X(u,side*r),Z(u,side*r),side*S,-side*C,bottom,w,h,id,pal,face,gap);
}
// Seven Street. Actual carriageway bearing +9 degrees, each awning clears 3.6m.
for(const row of [
 [5.5,1,3.95,2.22,8.56,0,0,0,10.32,1.08],[-3.6,1,4.12,1.46,5.12,5,4],[-10.1,1,4.27,1.66,7.41,8,1],
 [-19.5,1,4.35,1.94,8.65,3,2],[-25.6,1,4.2,1.38,4.89,10,0],[-44,1,4.27,1.75,6.9,11,3],
 [-54,1,4.12,1.35,4.32,13,4],[-65,1,4.08,2,8.27,27,1],[-76,1,4.34,1.6,6.2,5,0],
 [25,1,4.1,1.73,6.3,1,4],[19,1,4.18,1.86,7.33,12,0],[34,1,3.85,1.52,4.52,15,1],
 [4.6,-1,4.05,3.87,4.48,32,1],[4.6,-1,9.11,3.32,2.18,34,1],[-3.15,-1,4,1.57,5.77,7,2],
 [-8.2,-1,4.39,1.48,6.29,6,0],[-15.2,-1,4.1,1.84,7.61,2,1],[-22.9,-1,4.2,1.39,4.11,9,3],
 [-29.75,-1,4.10,1.61,5.84,25,2],[-49.2,-1,4.4,1.56,6.7,17,1],[-71,-1,4.6,2,7.38,10,0],
 [20.5,-1,4.1,1.98,7,27,2],[29,-1,4.4,2.7,3.4,33,4],[37,-1,4.2,1.55,6.2,24,1],
 [8.2,1,9.7,3.34,2.32,33,4,0,10.1,1.18],
 [6,1,4.32,8.14,1.42,40,0,1],[7,-1,4.41,8.23,1.45,41,1,1],[-5,-1,4.05,6.07,1.27,61,2,1],
 [-16.6,1,4.32,7.93,1.66,42,4,1],[-23,-1,4.23,8.03,1.37,44,3,1],[-43,1,4.45,9.06,1.42,47,0,1],
 [25,1,4.09,8.02,1.48,46,4,1],[26,-1,4.57,8.12,1.49,45,1,1],
])hero(...row);

const fronts=data('../scripts/city-fronts');
const field=data('flight-clearance');
function unpack(t){const b=new Uint8Array(field.w*field.h),p=Buffer.from(t.runs,'base64');let j=0;for(let k=0;k<p.length;k+=2){let n=j+1+p[k];b.fill(p[k+1],j,n);j=n}return b;}
const hi=unpack(field.hi),lo=unpack(field.lo);
function height(x,z){
 const i=Math.floor((x-field.x)/field.step)+Math.floor((z-field.z)/field.step)*field.w;
 return (hi[i]*256+lo[i])/16||0;
}
const types={
 market:[1,2,3,4,5,6,7,8,9,10,11,12,15,24,25,26,27,28,29,32,33,39],
 residence:[9,11,12,13,14,15,29,30,31,38,39],
 work:[16,17,18,19,20,21,22,23,24,31,35,36],
};
function plant(key,x,z,nx,nz,use,span,floor=0,fromRoof=false){
 if(inside(x,z)||!caps[key]||span<2||Math.abs(floor)>2.5)return;
 if(Math.hypot(x-175.16,z+681)<6.9)return;
 const hash=Math.abs((Math.round(x*281.3)^Math.round(z*845.7))*7919)%65521;
 const shops=use==='market',homes=use==='residence';
 const spacing=shops?7.4:homes?17:13.4;
 if(points.some(t=>(x-t[0])**2+(z-t[1])**2<spacing*spacing))return;
 let top=0;
 for(let d=.65;d<=4.8;d+=.75)top=Math.max(top,height(x-d*nx,z-d*nz));
 if(top<5.4)return;
 const b=Math.max(3.82,floor+4.09)+.19*(hash%5);
 const clear=(d)=>height(x+nx*d,z+nz*d)<b+1.24;
 const flush=!clear(2.5)||!clear(3.6)||span<3.1||homes&&hash%3===0;
 const list=types[use]??types.market;
 const colour=shops?[0,1,2,3,4,1,2,0]:homes?[4,1,5,0,1,3,4,5]:[1,3,4,1,2,5,0,1];
 const hue=colour[(hash>>3)%8];
 const id=list[hash%list.length];
 if(flush&&span>3.8&&clear(1.68)&&top>b+1.62){
  const plate=homes?[56,57,58]:shops?[40,41,42,43,44,45,46,54,61]:[57,59,60,62];
  add(key,x,z,nx,nz,b,Math.min(6.8,span*.73),1.29,plate[hash%plate.length],hue,1,.57);
 }else if(!flush&&top-b>2.22){
  const square=id>=32;
  const h=Math.min(top-b+.4,square?2.95:shops?5.9+(hash%4)*.62:homes?4.12+(hash%4)*.56:5.12+(hash%3)*.92);
  if(h<2.43)return;
  const w=square?Math.min(h*.93,2.88):Math.min(2.23,Math.max(1.13,h*(id===5||id===9||id===17||id===28?.345:.265)));
  add(key,x,z,nx,nz,b,w,h,id,id===32?1:hue,0,fromRoof?.45:.69);
 }
}
// Prefer actual storefronts and their surveyed exterior normals.
for(const use of ['market','exchange','work','residence'])for(const p of fronts){
 if(p.use!==use)continue;
 const key=Math.floor(p.x/256)+'_'+Math.floor(p.z/256);
 plant(key,p.x,p.z,p.nx,p.nz,use,6.38,p.ground);
}
// Original shop text gives an exact tangent for the hand-authored central blocks.
for(const [key,signs] of Object.entries(data('street-type-geometry'))){
 const buf=Buffer.from(signs,'base64'),P=new Float32Array(buf.buffer,buf.byteOffset,buf.length/4);
 for(let i=0;i+30<=P.length;i+=30){
  let l=i,r=i,max=0,y=0;
  for(let j=i;j<i+30;j+=5){
   const d=Math.hypot(P[j]-P[i],P[j+2]-P[i+2]);if(d>max){r=j;max=d;}
   y=Math.max(y,P[j+1]);
  }
  if(max<2.9||y<2||y>5.38)continue;
  const x=(P[l]+P[r])*.5,z=(P[l+2]+P[r+2])*.5;
  let nx=(P[l+2]-P[r+2])/max,nz=(P[r]-P[l])/max;
  if(height(x+nx*3,z+nz*3)>height(x-nx*3,z-nz*3)){nx=-nx;nz=-nz;}
  plant(key,x,z,nx,nz,'market',max);
 }
}
// A second pass through roof registration finds unlabelled retail podiums.
// Limit the extra pass to one address per roof and require measured clearance.
for(const [key,blocks] of Object.entries(caps))for(const [i,[x,y,z,w,d,a]] of blocks.entries()){
 if(y<8||y>75||Math.min(w,d)<7)continue;
 const hash=Math.abs(Math.round(x*49+z*103)),before=points.length;
 const use=plan[key][i][0]===0?'residence':Math.abs(z+182)<76||hash%5===0?'market':z>680?'work':'residence';
 if(use==='residence'&&hash%5!==0&&lamps[key]?.length>1)continue;
 for(let k=0;k<4&&before===points.length;k++){
  const j=(hash+k)%4,t=a+j*Math.PI*.5,nx=Math.cos(t),nz=Math.sin(t),m=(j%2?d:w)*.5;
  if(height(x+nx*(m+3.4),z+nz*(m+3.4))>2.7)continue;
  plant(key,x+nx*m,z+nz*m,nx,nz,use,j%2?w:d,0,true);
 }
}
// Measure the backing for both arms, including the deeper setback on shop
// podiums. Where upper storeys step back use a vertical service mast instead.
console.log('Header clearance',clearShopHeaders(lamps,data('street-type-geometry')));
let stand=0;
for(const row of points){
 // Match two existing hand-lettered establishments. Keep the fish light
 // clear of the suspended fish emblem and the lower shop nameplate.
 if(row[0]===-347.4046&&row[1]===105.6767)row.splice(4,5,7.61,1.27,3.63,28,1);
 if(row[0]===-1102.1526&&row[1]===505.6126)row.splice(7,2,11,4);
 const [x,z,nx,nz,b,w,h,id,pal,flush]=row;
 function anchor(y){
  for(let d=.12;d<=5.2;d+=.15)if(height(x-d*nx,z-d*nz)>y+.08)return round(d+.94);
  return 0;
 }
 const bot=anchor(b+h*(flush?.42:.14)),top=anchor(b+h*.84);
 const leg=anchor(2.64)||anchor(1.55)||3.8;
 const upper=top&&top<3.5&&bot&&bot<3.5;
 const base=upper?0:leg;
 if(base)stand++;
 row.push(upper?bot:.39,upper?top:.39,base);
}
console.log('Masts:',stand);
fs.writeFileSync(new URL('arcade-sites.json',root),JSON.stringify(lamps)+'\n');
console.log({tiles:Object.keys(lamps).length,sites:points.length,blades:points.filter(t=>!t[9]).length,designs:used.size,peak:Math.max(...Object.values(lamps).map(l=>l.length)),hub:lamps['0_-1'].length});
