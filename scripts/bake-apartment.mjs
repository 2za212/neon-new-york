// Build the visible apartment from its collision-aligned shell, in local metres.
import fs from 'node:fs';
import {createBoxGeometry} from '@forgeax/engine/geometry';
const shell=JSON.parse(fs.readFileSync('shanghai/home.json','utf8'));
const positions=[],normals=[],colors=[],uv=[],styles=[],indices=[];
const cube=createBoxGeometry(1,1,1).unwrap();
const wood=1,cloth=2,plaster=3,steel=4,light=5;
function box(x,y,z,w,h,d,hex,material=steel,grainAxis){
 const start=positions.length/3,rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 const axis=grainAxis??(h>w&&h>d?1:d>w?2:0);
 for(let i=0;i<24;i++){
  const j=i*3,normal=cube.attributes.normal.slice(j,j+3);
  const p=[x+cube.attributes.position[j]*w,y+cube.attributes.position[j+1]*h,z+cube.attributes.position[j+2]*d];
  positions.push(...p);normals.push(...normal);colors.push(...rgb,255);
  const face=[0,1,2].filter(k=>normal[k]===0),first=face.includes(axis)?axis:face[0],second=face.find(k=>k!==first);
  uv.push(p[first],p[second]);styles.push(material,(start/24)%97);
 }
 for(const i of cube.indices)indices.push(start+i);
}
const timber=new Set(['#84664e','#987e63','#a18970','#9f866b','#857660','#988268','#827866','#997b60','#b69e78']);
const fabrics=new Set(['#f1e6cf','#e3daca','#887c72','#aa9780','#50726e','#698983','#537d77','#bf9074','#a6aea1','#909781']);
for(const p of shell){
 const [x,y,z]=p.position,[w,h,d]=p.scale,c=p.color;
 if(z===5.65&&p.solid){
  box(6.61,y,z,1.19,h,d,c);box(8.41,y,z,.35,h,d,c);box(7.76,2.72,z,1.28,.78,d,c);continue;
 }
 if(z>5.4&&z<5.56&&x>7.4&&x<8&&y<2.3)continue;
 if(['#477b79','#b17460','#657795','#e3daca'].includes(c))continue;
 let style=p.glow?light:timber.has(c)?wood:fabrics.has(c)?cloth:['#d5cabe','#bab3a9','#aaa99b'].includes(c)?plaster:steel;
 const palette={'#d5cabe':'#b1b8b1','#84664e':'#685045','#987e63':'#947a69','#a18970':'#99816c','#9f866b':'#8a7160','#273f52':'#263b55','#857660':'#465a5c','#988268':'#555958','#827866':'#56555b'};
 box(x,y,z,w,h,d,palette[c]||c,style);
}
const dark='#32444a',brass='#c59c67',paper='#dcd2b6';
for(let room=0;room<3;room++){
 const offset=room*4,bx=-4.66+offset,cx=-2.56+offset,span=room?1.19:1.62;
 const ink=['#397b79','#995d54','#50698a'][room],mid=['#518e85','#ac7366','#6984a1'][room];
 // Stitched quilt: a low, stepped height field with a woven diamond border.
 const cols=room?12:16,rows=13;
 for(let ix=0;ix<cols;ix++)for(let iz=0;iz<rows;iz++){
  const edge=Math.min(ix,cols-1-ix),wave=Math.round((Math.sin(ix*.91+iz*.29)+Math.cos(ix*.53-iz*.41))*1.15);
  const top=3.756+.022*wave-(edge===0?.055:0)+(iz<2?.045:0);
  const bottom=edge===0?3.49:3.625;
  const k=Math.abs((ix%6)-3);
  const col=(iz===8||iz===12)?mid:iz>=9&&iz<=11&&(k===iz-8||k===12-iz)?paper:ink;
  box(bx-span/2+(ix+.5)*span/cols,(top+bottom)/2,-3.66+(iz+.5)*1.38/rows,span/cols,top-bottom,1.38/rows,col,cloth);
 }
 for(let k=0;k<3;k++)box(bx,3.656+k*.045,-4.01,span*.79-k*.07,.056,.46-k*.048,k===1?'#b9bab0':paper,cloth);
 box(bx,3.67,-4.42,span+.04,.99,.10,'#6c5044',wood,0);
 for(let i=0;i<6;i++)box(bx-span*.42+i*span*.168,3.89,-4.35,span*.15,.48,.075,'#947460',wood,1);
 // Wardrobe has both visible faces: two inset sliding leaves and two drawers.
 box(cx,4.94,-3.82,.78,.10,1.18,'#47585a');
 for(const dx of [-.167,.167]){
  box(cx+dx,4.17,-3.223,.307,1.38,.066,'#8e7864',wood,1);
  box(cx+dx,4.24,-3.182,.237,1.02,.04,'#715e52',wood,1);
  box(cx+dx+(dx<0?.093:-.093),4.04,-3.145,.035,.22,.06,brass);
  for(let i=0;i<4;i++)box(cx+dx,4.73+i*.028,-3.181,.21,.014,.018,dark);
 }
 for(let i=0;i<2;i++){box(cx,3.22+i*.21,-3.225,.644,.186,.08,'#986f54',wood,0);box(cx,3.24+i*.21,-3.17,.18,.031,.044,brass);}
 for(let i=0;i<4;i++)box(cx-.369,4.03,-4.23+i*.266,.035,1.65,.245,'#756558',wood,1);
 box(cx-.1,5.06,-3.90,.48,.14,.52,'#526d71');box(cx-.1,5.145,-3.90,.51,.045,.55,'#778d89');
 // Window liners and voxel skyline built within the existing night window.
 const wx=-4+offset;
 for(let i=0;i<11;i++){
  const ht=.24+((i*7+room*3)%11)*.085,z=-4.793+i%2*.017,xx=wx-1.2+i*.237;
  box(xx,4.04+ht/2,z,.21,ht,.018,i%2?'#384758':'#2f4155');
  for(let row=0;row<Math.floor(ht/.16);row++)if((i+row)%3!==1)box(xx+.025,4.12+row*.16,z+.013,.078,.037,.009,(i+row)%4?'#d5a06d':'#79b9bf',light);
 }
 box(wx,5.41,-4.62,2.84,.095,.18,dark);box(wx,4.04,-4.51,2.86,.065,.33,'#887b6e',wood);
 for(const side of [-1,1])for(let k=0;k<4;k++)box(wx+side*(1.13+k*.065),4.73,-4.53+(k%2)*.055,.067,1.29+(k%3)*.065,.095,k%2?'#708582':'#859790',cloth);
 // A backlit channel and a terminal on the return wall frame the entrance.
 const jamb=-3.32+offset;
 box(jamb,4.16,-.778,.126,2.2,.064,'#535f61');
 box(jamb+.013,4.22,-.737,.035,1.55,.025,'#8fc9be',light);
 box(jamb+.58,5.29,-.775,1.24,.115,.09,'#56656a');
 const switchX=jamb-.21;
 box(switchX,4.16,-.796,.18,.28,.07,dark);box(switchX,4.205,-.748,.122,.09,.025,'#82bcad',light);
 for(let i=0;i<3;i++)box(switchX-.046+i*.046,4.10,-.748,.027,.024,.02,brass);
 // A city print laid in relief, mounted on the back of the bed wall.
 box(wx-.86,4.76,-1.107,.91,.55,.025,'#435960');
 for(let i=0;i<9;i++){const ht=.08+((i*3+2)%7)*.047;box(wx-1.22+i*.089,4.51+ht/2,-1.129,.085,ht,.024,i%3?'#d09b77':'#95b9ad');}
}
// Upholstery, kettle, mugs, cupboard fronts, and a small plant in the common room.
for(let i=0;i<3;i++){
 box(-2.18+i*.80,3.70,3.52,.76,.14,.73,'#628983',cloth);
 box(-2.18+i*.80,3.88,3.86,.75,.50,.15,'#537974',cloth);
 box(2.43+i*.54,3.52,3.897,.49,.77,.075,'#75857c',wood,1);
 box(2.43+i*.54,3.77,3.84,.22,.035,.06,brass);
}
for(let i=0;i<5;i++)box(-1.89,3.64+i*.031,2.05,.40-i*.015,.029,.27,['#534d4c','#b5aa89','#5d7f83','#cdbf9e','#a56b58'][i],cloth);
for(const x of [-1.32,-1.05]){box(x,3.70,2.13,.09,.14,.09,paper);box(x+.065,3.72,2.13,.049,.061,.035,brass);}
for(let i=0;i<17;i++){const a=i*2.4,k=i%4;box(-5.44+Math.cos(a)*(.06+k*.05),3.9+(i%6)*.088,1.4+Math.sin(a)*(.07+k*.05),.13,.16,.10,['#52766a','#709075','#8aa283'][i%3]);}
for(let i=0;i<12;i++)box(-5.88,3.32+i*.161,2.54,.09,.054,1.62,i%3?'#5d7073':'#78888b');
// A shallow carved print of the Pearl Tower, lit by two shielded reading lamps.
const wallX=-1.38,wallY=4.85;
box(wallX,wallY,4.67,2.10,.88,.09,'#614e43',wood);
box(wallX,wallY,4.608,2.01,.80,.04,'#c5ac87',wood);
box(wallX,wallY,4.579,1.91,.71,.032,'#344853');
for(let i=0;i<7;i++){
 const widths=[.12,.22,.27,.30,.27,.22,.12];
 box(wallX-.44,wallY+.135+i*.025,4.552,widths[i],.026,.02,'#c38066');
}
for(let i=0;i<22;i++){
 const n=(i*7+2)%9,ht=.08+n*.027,x=wallX-.9+i*.085;
 box(x,wallY-.19+ht/2,4.536,.081,ht,.022,i%3?'#597378':'#70878a');
 if(i%3===1)box(x,wallY-.13,4.516,.026,.036,.013,'#c5a484');
}
const tower=wallX+.24;
box(tower,wallY+.015,4.507,.042,.56,.023,'#d1bda0');
for(const [h,w] of [[-.1,.145],[.105,.102]]){
 box(tower,wallY+h,4.489,w,.055,.022,'#c98268');
 box(tower,wallY+h,4.487,w*.66,.102,.022,'#d19b77');
}
for(let i=0;i<13;i++)box(wallX-.83+i*.138,wallY-.244-(i%2)*.031,4.53,.08+(i%3)*.017,.017,.022,i%3?'#70959a':'#c89b74');
for(const x of [-2.88,.12]){
 box(x,4.78,4.641,.24,.38,.12,'#3d4e52');
 for(let j=0;j<3;j++)box(x,4.74+j*.057,4.553,.16,.03,.088,'#eac097',light);
 box(x,4.90,4.54,.285,.07,.19,'#8a715e',wood);
}
for(const x of [-1.32,-1.05])box(x,3.772,2.13,.065,.009,.065,'#4a382e');
for(let i=0;i<3;i++)box(-2.18+i*.80,3.69,3.144,.74,.031,.032,'#72968c',cloth);
const arrays=[new Float32Array(positions),new Float32Array(normals),new Uint8Array(colors),new Float32Array(uv),new Float32Array(styles),new Uint32Array(indices)];
let length=0;const buffers=[],views=[];
for(const arr of arrays){const buf=Buffer.from(arr.buffer);views.push({buffer:0,byteOffset:length,byteLength:buf.length});buffers.push(buf);length+=buf.length;}
const doc={asset:{version:'2.0'},buffers:[{byteLength:length}],bufferViews:views,accessors:arrays.map((a,i)=>({bufferView:i,count:i===5?indices.length:positions.length/3,type:['VEC3','VEC3','VEC4','VEC2','VEC2','SCALAR'][i],componentType:[5126,5126,5121,5126,5126,5125][i],...(i===2?{normalized:true}:{}),...(i===0?{min:[0,1,2].map(k=>Math.min(...positions.filter((_,j)=>j%3===k))),max:[0,1,2].map(k=>Math.max(...positions.filter((_,j)=>j%3===k)))}:{})})),nodes:[{mesh:0}],scenes:[{nodes:[0]}],scene:0,meshes:[{name:'Qijieli201',primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2,TEXCOORD_0:3,TEXCOORD_1:4},indices:5}]}]};
const json=Buffer.from(JSON.stringify(doc)),size=Math.ceil(json.length/4)*4,header=Buffer.alloc(20),bin=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+size+length,8);header.writeUInt32LE(size,12);header.write('JSON',16);bin.writeUInt32LE(length);bin.write('BIN',4);
fs.writeFileSync('shanghai/residence.glb',Buffer.concat([header,json,Buffer.alloc(size-json.length,32),bin,...buffers]));
console.log(positions.length/72,'blocks in one residence mesh');

