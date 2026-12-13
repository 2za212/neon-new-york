// Build the visible apartment from its collision-aligned shell, in local metres.
import fs from 'node:fs';
import {createBoxGeometry} from '@forgeax/engine/geometry';
const shell=JSON.parse(fs.readFileSync('shanghai/home.json','utf8'));
const positions=[],normals=[],colors=[],uv=[],styles=[],indices=[];
const cube=createBoxGeometry(1,1,1).unwrap();
const wood=1,cloth=2,plaster=3,steel=4,light=5;
const glaze=10,ricePaper=11,runner=12,bronze=13;
const terrazzo=14,mahogany=15,blueTile=16,weave=17,porcelain=18,skyGlass=19;
function box(x,y,z,w,h,d,hex,material=steel,grainAxis){
 const start=positions.length/3,rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 const axis=grainAxis??(h>w&&h>d?1:d>w?2:0);
 for(let i=0;i<24;i++){
  const j=i*3,normal=cube.attributes.normal.slice(j,j+3);
  const p=[x+cube.attributes.position[j]*w,y+cube.attributes.position[j+1]*h,z+cube.attributes.position[j+2]*d];
  positions.push(...p);normals.push(...normal);colors.push(...rgb,255);
  const face=[0,1,2].filter(k=>normal[k]===0),first=face.includes(axis)?axis:face[0],second=face.find(k=>k!==first);
  if(material===glaze){
   const horizontal=normal[2]===0?2:0;
   uv.push((p[horizontal]-[x,y,z][horizontal])/[w,h,d][horizontal]*2,(p[1]-y)*2/h);
  }else uv.push(p[first],p[second]);
  styles.push(material,(start/24)%97);
 }
 for(const i of cube.indices)indices.push(start+i);
}
const timber=new Set(['#84664e','#987e63','#a18970','#9f866b','#857660','#988268','#827866','#997b60','#b69e78']);
const fabrics=new Set(['#f1e6cf','#e3daca','#887c72','#aa9780','#50726e','#698983','#537d77','#bf9074','#a6aea1','#909781']);
for(const p of shell){
 const [x,y,z]=p.position,[w,h,d]=p.scale,c=p.color;
 // One continuous floor under the original collision plane. Replace the
 // thin overlapping slats and the earlier window backing with a measured finish.
 if(y===3.064&&h===.008||z< -4.797&&z> -4.85&&!p.solid)continue;
 if(y===2.96&&w===12&&d===9.6){
  box(x,y+.004,z,w,h+.008,d,'#856651',mahogany);continue;
 }
 if(c==='#aa9780'||c==='#bf9074'||c==='#a6aea1'||x===-1.3&&z===2.12)continue;
 if(c==='#887c72'){box(x,y+.004,z,w,h,d,'#324451',weave);continue;}
 if(c==='#989f99'||c==='#d8dfd8'){
  box(x,y,z,w,h,d,c,porcelain);continue;
 }
 if(x>6&&['#a7a298','#aaa499','#b6b4a9','#8c918a'].includes(c)){
  box(x,y,z,w,h,d,'#939288',terrazzo);continue;
 }
 if(c==='#58696a'&&x===8.4){
  box(x,y,z,w,h,d,h>.5?'#3b565e':'#593735',h>.5?steel:wood);continue;
 }
 if(c==='#abb6a8'){box(x,y,z+.016,w,h,d,c,porcelain);continue;}
 if(z===5.65&&p.solid){
  box(6.61,y,z,1.19,h,d,c);box(8.41,y,z,.35,h,d,c);box(7.76,2.72,z,1.28,.78,d,c);continue;
 }
 if(z>5.4&&z<5.56&&x>7.4&&x<8&&y<2.3)continue;
 if(['#477b79','#b17460','#657795','#e3daca'].includes(c))continue;
 let style=p.glow?light:timber.has(c)?wood:fabrics.has(c)?cloth:['#d5cabe','#bab3a9','#aaa99b'].includes(c)?plaster:steel;
 const palette={'#d5cabe':'#969597','#84664e':'#685045','#987e63':'#947a69','#a18970':'#99816c','#9f866b':'#8a7160','#273f52':'#263b55','#857660':'#465a5c','#988268':'#555958','#827866':'#56555b'};
 box(x,y,z,w,h,d,palette[c]||c,style);
}
const dark='#32444a',brass='#c59c67',paper='#dcd2b6';
for(let room=0;room<3;room++){
 const offset=room*4,bx=-4.66+offset,cx=-2.56+offset,span=room?1.19:1.62;
 const ink=['#245957','#924339','#465477'][room],mid=['#57a28b','#ac7366','#6984a1'][room];
 // Stitched quilt: a low, stepped height field with a woven diamond border.
 const cols=room?12:16,rows=13;
 for(let ix=0;ix<cols;ix++)for(let iz=0;iz<rows;iz++){
  const edge=Math.min(ix,cols-1-ix),wave=Math.round((Math.sin(ix*.91+iz*.29)+Math.cos(ix*.53-iz*.41))*1.15);
  const top=room===0&&iz>=8?3.817:3.756+.022*wave-(edge===0?.055:0)+(iz<2?.045:0);
  const bottom=edge===0?3.49:3.625;
  const k=Math.abs((ix%6)-3);
  const col=(iz===8||iz===12)?mid:iz>=9&&iz<=11&&(k===iz-8||k===12-iz)?paper:ink;
  box(bx-span/2+(ix+.5)*span/cols,(top+bottom)/2,-3.66+(iz+.5)*1.38/rows,span/cols,top-bottom,1.38/rows,col,cloth);
 }
 for(let k=0;k<3;k++)box(bx,3.656+k*.045,-4.01,span*.79-k*.07,.056,.46-k*.048,k===1?'#b9bab0':paper,cloth);
 box(bx,3.67,-4.42,span+.04,.99,.10,'#6c5044',wood,0);
 for(let i=0;i<6;i++)box(bx-span*.42+i*span*.168,3.89,-4.35,span*.15,.48,.075,'#947460',wood,1);
 // Wardrobe has both visible faces: two inset sliding leaves and two drawers.
 box(-4.9+offset,4.74,-1.037,.834,.569,.103,'#573739',wood);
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
 box(jamb-.21,4.16,-.836,.145,.208,.05,dark);
 box(jamb,4.16,-.778,.126,2.2,.064,'#535f61');
 box(jamb+.013,4.22,-.737,.035,1.55,.025,'#8fc9be',light);
 box(jamb+.58,5.29,-.775,1.24,.115,.09,'#56656a');
 const switchX=jamb-.21;
 box(switchX,4.16,-.796,.18,.28,.07,dark);box(switchX,4.205,-.748,.122,.09,.025,'#82bcad',light);
 for(let i=0;i<3;i++)box(switchX-.046+i*.046,4.10,-.753,.027,.024,.024,brass);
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
for(let i=0;i<5;i++)box(-1.89,3.6295+i*.029,2.05,.40-i*.015,.029,.27,['#534d4c','#b5aa89','#5d7f83','#cdbf9e','#a56b58'][i],cloth);
for(const x of [-1.441,-1.191]){box(x,3.737,2.13,.092,.137,.092,paper,porcelain);box(x+.065,3.74,2.13,.053,.061,.035,brass,bronze);}
for(let i=0;i<17;i++){const a=i*2.4,k=i%4;box(-5.44+Math.cos(a)*(.06+k*.05),3.9+(i%6)*.088,1.4+Math.sin(a)*(.07+k*.05),.13,.16,.10,['#52766a','#709075','#8aa283'][i%3]);}
for(let i=0;i<12;i++)box(-5.88,3.32+i*.161,2.54,.09,.054,1.62,i%3?'#5d7073':'#78888b');
// A shallow carved print of the Pearl Tower, lit by two shielded reading lamps.
const wallX=-1.38,wallY=4.85;
box(wallX,wallY,4.67,2.10,.88,.11,'#614e43',wood);
box(wallX,wallY,4.608,2.01,.80,.04,'#c5ac87',wood);
box(wallX,wallY,4.562,1.91,.71,.051,'#344853');
for(let i=0;i<7;i++){
 const widths=[.12,.22,.27,.30,.27,.22,.12];
 box(wallX-.44,wallY+.135+i*.025,4.552,widths[i],.026,.02,'#c38066');
}
for(let i=0;i<22;i++){
 const n=(i*7+2)%9,ht=.08+n*.027,x=wallX-.9+i*.085;
 box(x,wallY-.19+ht/2,4.536,.081,ht,.022,i%3?'#597378':'#70878a');
 if(i%3===1)box(x,wallY-.13,4.516,.026,.036,.022,'#c5a484');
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
for(const x of [-1.441,-1.191])box(x,3.806,2.13,.065,.009,.065,'#4a382e');
for(let i=0;i<3;i++)box(-2.18+i*.80,3.69,3.144,.74,.031,.032,'#72968c',cloth);
// A blue-hour apartment. Keep all uprights on the existing solid furniture,
// door leaves, walls or over the bed so the collision survey stays valid.
const enamel='#132737',lacquer='#6a2923',gilt='#c99559',jade='#47e7be',amber='#ffad4e';
const neon=6,glass=7,inlay=8;
for(let room=0;room<3;room++){
 const dx=room*4,wx=-4+dx;
 // Stepped skyline, spires, pin lights, a lit high rail and window dividers.
 box(wx,4.725,-4.828,2.655,1.346,.012,'#174878',glass);
 for(let k=0;k<23;k++){
  const X=wx-1.237+k*.112,Y=4.041;
  const h=.19+((k*17+room*7)%11)*.039;
  box(X,Y+h*.5,-4.754,.103,h,.036,k%3?'#18233d':'#3a426a');
  box(X,Y+h,-4.734,.102,.022,.021,k%2?jade:'#ef6399',neon);
  if(k%4===1)box(X,Y+h+.029,-4.752,.018,.086,.02,brass);
  for(let j=0;j<h/.066-1;j++)if((k+j)%3!==0)box(X-.011,Y+.04+j*.066,-4.730,.069,.018,.014,(k+j)%2?amber:jade,neon);
 }
 const tx=wx-.51;
 box(tx,4.626,-4.699,.053,1.074,.038,enamel);
 box(tx,4.897,-4.674,.013,.634,.018,'#ef74c4',neon);
 for(const [level,span] of [[4.52,.211],[4.915,.145]]){
  box(tx,level,-4.68,span*.74,span*.78,.047,'#5a2f51');
  box(tx,level,-4.65,span,span*.46,.039,'#5a2f51');
  for(const j of [-1,1])box(tx,level+j*span*.205,-4.625,span+.017,.012,.018,'#ff4ca4',neon);
 }
 for(const m of [-.94,0,.94])box(wx+m,4.72,-4.617,.036,1.34,.055,enamel);
 for(const m of [4.35,5.21])box(wx,m,-4.61,2.61,.036,.07,enamel);
 for(let j=0;j<5;j++)box(wx,5.354-j*.046,-4.559,2.71,.023,.109,j%2?dark:'#39364c');
 box(wx,5.416,-4.415,2.86,.025,.036,jade,neon);
 // Door leaf, lockset, glowing horizontal access key and lintel.
 const leaf=-2.22+dx;
 for(const m of [3.33,4.26,4.97])box(leaf-.05,m,-1.48,.052,.055,.97,enamel);
 for(const m of [-1.91,-1.075])box(leaf-.049,4.12,m,.046,2.09,.054,'#432935',wood);
 box(leaf-.047,4.15,-1.48,.045,1.45,.71,'#574340',wood);
 for(let j=0;j<7;j++)box(leaf-.073,4.63,-1.745+j*.087,.031,.57,.039,'#866248',wood);
 box(leaf-.074,4.058,-1.821,.035,.27,.148,enamel);
 box(leaf-.1,4.098,-1.821,.026,.041,.119,jade,neon);
 box(leaf-.135,4.017,-1.765,.105,.039,.22,gilt);
 box(leaf-.52,5.237,-1.012,1.22,.048,.055,amber,neon);
}
const bx=-4.66;
// Indigo quilt runner with embroidered stepped gold corner motif.
box(bx,3.836,-2.546,1.65,.04,.415,'#202b40',runner);
for(const side of [-1,1]){
 box(bx,3.862,-2.546+side*.161,1.65,.012,.021,gilt);
 box(bx+side*.809,3.614,-2.546,.043,.46,.405,'#263650',cloth);
 for(let i=0;i<4;i++)box(bx+side*(.69-i*.026),3.861,-2.546+i*.021,.032,.012,.055,'#68bcb3',inlay);
}
// Suspended copper and amber lamp with a tassel, inside the desk footprint.
function lantern(x,z,top){
 const y=top-.94;
 box(x,(5.914+y+.401)/2,z,.021,5.914-y-.401,.021,enamel);
 box(x,5.875,z,.157,.082,.157,brass,bronze);
 for(let i=0;i<3;i++){
  const d=.254+i*.068;
  box(x,y+.01,z,d,.656-i*.134,d,i===2?'#ff8336':'#e26a29',ricePaper);
 }
 for(const j of [-1,1]){
  box(x,y+j*.352,z,.31,.081,.31,lacquer);
  box(x,y+j*.393,z,.265,.038,.265,gilt);
  box(x,y+j*.235,z,.372,.025,.372,'#8c3420');
 }
 for(const a of [-1,1])for(const b of [-1,1])box(x+a*.141,y,z+b*.141,.022,.59,.022,lacquer);
 for(let j=-3;j<=3;j++)box(x,y+j*.053,z,.397,.008,.397,'#a7441e',bronze);
 for(const s of [-1,1]){
  box(x,y,z+s*.203,.211,.221,.012,lacquer,glaze);
  box(x+s*.203,y,z,.012,.221,.211,lacquer,glaze);
  box(x,y+s*.278,z,.36,.031,.36,brass,bronze);
 }
 box(x,y-.507,z,.042,.201,.042,gilt);
 box(x,y-.582,z,.124,.032,.051,brass,bronze);
 for(let j=-2;j<=2;j++)box(x+j*.022,y-.667,z,.019,.218-Math.abs(j)*.025,.044,'#bd3830',cloth);
}
lantern(-5.573,-3.93,5.83);
lantern(-3.06,4.132,5.795);
// A hand-laid apothecary wall, exposed copper pipes and a small bonsai.
for(let i=0;i<15;i++)box(-5.89,4.436,-4.29+i*.197,.105,2.46,.114,i%3?'#604034':'#482934',wood,1);
for(const level of [3.78,4.43,5.147]){
 box(-5.746,level,-2.45,.322,.074,1.55,'#361f24',wood);
 box(-5.572,level+.014,-2.45,.025,.034,1.55,gilt);
 box(-5.64,level-.048,-2.45,.047,.026,1.43,level<4?jade:amber,neon);
}
for(let i=0;i<10;i++){
 const h=.216+.032*((i*7)%5);
 box(-5.745,4.47+h/2,-3.074+i*.079,.223,h,.067,['#813144','#466377','#98a093','#633d38'][i%4],cloth);
 box(-5.628,4.543,-3.074+i*.079,.014,.024,.058,brass);
}
for(let j=0;j<5;j++){
 const z=-2.19+j*.087;
 box(-5.735,4.587,z,.159,.241,.074,'#dfb57d',wood);
 box(-5.633,4.58,z,.053,.061,.069,lacquer);
}
for(let j=0;j<7;j++)box(-5.706+.012*j,3.925+j*.056,-2.21-Math.sin(j*.53)*.135,.069,.064,.068,'#533631',wood);
box(-5.709,3.89,-2.21,.235,.155,.32,enamel);
for(let j=0;j<16;j++)box(-5.68+Math.cos(j*2)*.096,4.13+Math.sin(j*1.11)*.105,-2.23+Math.cos(j*.81)*.237,.115,.09,.184,j%2?'#167b70':'#439581');
for(let i=0;i<3;i++)box(-5.881+i*.045,5.622,-2.806,.04,.045,3.66,i===1?jade:gilt,i===1?neon:steel);
// A matched set of engraved wood, red lacquer and copper pieces. All of these
// are fixed to an existing wall or furniture top, outside the player's path.
// The horizontal sill catches the red and amber light of the reading lamp.
for(const room of [0,1,2]){
 const x=room*4-4;
 box(x,4.078,-4.535,2.81,.079,.17,'#2c2734',wood);
 box(x,4.11,-4.438,2.81,.016,.027,brass,bronze);
 for(const s of [-1,1]){
  const post=x+s*1.244;
  box(post,4.709,-4.511,.123,1.26,.091,'#3e2630',wood);
  for(const dy of [0,.26,.85,1.1])box(post,4.147+dy,-4.458,.128,.029,.032,gilt,bronze);
  // Stepped Art Deco corner in the transom.
  for(let k=0;k<3;k++){
   const xx=post-s*(.122+k*.087),yy=5.046+k*.068;
   box(xx,yy,-4.508,.036,.46-.132*k,.053,lacquer);
   box(xx,yy-.23+.066*k,-4.508,.092,.027,.055,gilt,bronze);
  }
 }
}
// The sleeping mat is stitched into the bed rail instead of floating above it.
box(-4.66,4.028,-4.286,1.677,.046,.049,gilt,bronze);
for(const s of [-1,1]){
 box(-4.66+s*.814,3.91,-4.305,.095,.508,.17,'#391f29',wood);
 box(-4.66+s*.814,4.181,-4.305,.117,.072,.19,brass,bronze);
}
for(let i=0;i<7;i++)box(-5.323+i*.221,3.999,-4.264,.087,.059,.029,brass,bronze);
// Folded ritual slips and jade seals on the upper cabinet.
for(const s of [-1,1]){
 const x=-2.56+s*.17;
 box(x,4.319,-3.151,.117,.34,.02,'#962d21',cloth);
 box(x,4.347,-3.137,.109,.109,.012,gilt,glaze);
 for(let i=0;i<3;i++)box(x,4.261-i*.035,-3.137,.069-.011*i,.011,.012,gilt,bronze);
}
// An induction burner for tea on the existing coffee table.
const potX=-.862,potZ=2.269;
box(potX,3.636,potZ,.398,.042,.322,'#292235',steel);
box(potX,3.665,potZ,.363,.025,.318,brass,bronze);
box(potX,3.688,potZ,.317,.031,.291,jade,neon);
box(potX,3.712,potZ,.329,.04,.296,enamel);
for(let i=0;i<5;i++){
 const w=[.179,.208,.242,.224,.163][i];
 box(potX,3.751+.038*i,potZ,w,.038,w,'#283b42',steel);
}
box(potX,3.942,potZ,.195,.048,.195,brass,bronze);
box(potX,3.997,potZ,.074,.066,.074,lacquer);
for(let i=0;i<3;i++)box(potX-.109-.038*i,3.816+.034*i,potZ+.03,.06,.063,.058,enamel);
box(potX+.148,3.845,potZ,.036,.134,.039,brass,bronze);
for(const i of [0,1])box(potX+.119,3.798+i*.093,potZ,.083,.034,.039,brass,bronze);
// Matching wood strips and framed red silk seal on the stairward divider.
for(const s of [-1,1]){
 const x=-1.38+s*1.541;
 box(x,4.495,4.678,.383,2.339,.091,'#382432',wood);
 for(const t of [-1,1])box(x+t*.167,4.59,4.615,.023,2.157,.039,brass,bronze);
 box(x,4.789,4.609,.259,1.09,.032,'#ae342d',cloth);
 box(x,4.834,4.577,.255,.255,.033,gilt,glaze);
 for(const t of [-1,1])box(x,4.789+.54*t,4.59,.366,.042,.059,gilt,bronze);
}
// A stepped amber spine links the enamel handrail to each existing post.
// Every riser sits inside its surveyed tread to leave the playable width intact.
for(let i=0;i<18;i++){
 const z=-.755+i*.29,y=2.89-i*.17;
 box(7.8,y+.074,z-.143,1.256,.183,.053,'#466270',blueTile);
 box(7.8,y+.018,z-.108,1.21,.019,.022,enamel);
 if(i<17){
  box(8.4,y+.86,z+.145,.073,.166,.052,'#684530',wood,1);
  box(8.387,y+.858,z+.145,.021,.103,.055,brass,bronze);
 }
 box(8.4,y+.978,z,.094,.048,.305,'#784434',wood,2);
 box(8.39,y+.061,z,.082,.122,.082,'#7d573d',bronze);
 // Recessed low markers on existing wall-light positions.
 if(i%3===0){
  box(8.447,y+.497,z,.059,.039,.276,'#856549',bronze);
  box(8.445,y+.274,z,.055,.026,.253,enamel);
 }
}
// Slate-blue wall lining. Leave the two rows of boxes and the 2F plaque clear.
box(7.184,3.88,-2.572,2.147,.95,.065,enamel);
for(const h of [3.43,4.304]){
 box(7.184,h,-2.477,2.136,.065,.177,'#4e3133',wood);
 box(7.184,h,-2.374,2.10,.017,.034,gilt,bronze);
}
for(let i=0;i<5;i++){
 const x=6.38+i*.402;
 for(let j=0;j<2;j++){
  const level=3.686+j*.38;
  box(x+.119,level-.052,-2.432,.045,.054,.032,'#b08950',bronze);
  box(x+.119,level-.052,-2.412,.012,.026,.012,enamel);
  if(i===1&&j===0||i===3&&j===1){
   box(x,level+.047,-2.403,.202,.084,.038,paper,cloth);
   box(x+.061,level+.048,-2.379,.033,.04,.012,lacquer);
  }
 }
}
for(const side of [-1,1]){
 const x=7.184+side*1.077;
 box(x,3.882,-2.487,.046,.924,.156,'#604337',wood,1);
 box(x,3.882,-2.4,.02,.89,.024,gilt,bronze);
}
box(7.63,4.48,-2.572,.753,.338,.071,'#927049',bronze);
box(7.63,4.706,-2.475,.76,.061,.32,'#37404a',steel);
box(7.63,4.669,-2.403,.664,.023,.057,'#e8ba7f',light);
// Hinged notice case under the 201 plaque, on the closed return of the wall.
function notice(x,y,z){
 box(x,y,z,.052,1.166,1.336,'#3f2f36',wood);
 box(x+.04,y,z,.037,1.062,1.235,'#365658');
 for(const s of [-1,1]){
  box(x+.07,y+s*.537,z,.039,.031,1.28,gilt,bronze);
  box(x+.07,y,z+s*.626,.034,1.04,.033,gilt,bronze);
 }
 for(let k=0;k<3;k++){
  const az=z-.391+k*.388,ay=y+.074-(k===2?.075:0);
  box(x+.064,ay,az,.015,.579,.322,k===1?'#ead4ab':'#a9b6b2',cloth);
  box(x+.074,ay+.166,az,.011,.059,.239,k===1?lacquer:'#32646a');
  for(let i=0;i<5;i++)box(x+.074,ay+.075-i*.049,az-.028*(i%2),.009,.016,.221-.049*(i%2),'#4b5256');
  box(x+.083,ay+.26,az,.023,.044,.049,brass,bronze);
 }
 box(x+.075,y-.342,z,.031,.127,.915,enamel);
 for(let j=0;j<7;j++)box(x+.099,y-.339,z-.349+j*.116,.028,.031,.072,j===5?jade:'#678e8b',j===5?neon:steel);
 box(x+.072,y+.589,z,.172,.056,1.281,'#492f33',wood);
 box(x+.114,y+.551,z,.053,.021,1.12,'#ffd898',light);
}
notice(6.095,4.398,-1.68);
notice(6.095,1.597,3.10);
// Jade and lacquer ceramic frieze. The main door swings out at Z=5.55.
for(const [x,w] of [[6.59,.978],[8.405,.102]]){
 box(x,1.102,5.559,w,2.167,.055,'#436067',blueTile);
 for(const h of [.115,.932,2.133])box(x,h,5.517,w+.025,.05,.052,'#735044',bronze);
}
box(6.61,1.475,5.495,.427,.682,.075,enamel);
box(6.61,1.57,5.438,.327,.299,.051,'#31656a');
box(6.61,1.604,5.403,.204,.204,.025,jade,glaze);
for(let i=0;i<4;i++)box(6.495+i*.076,1.281,5.444,.045,.047,.067,i===3?amber:gilt,i===3?neon:bronze);
box(7.786,2.316,5.576,1.483,.073,.17,'#533033',wood);
box(7.777,2.256,5.52,1.31,.035,.077,'#f5c583',light);
// Inlaid threshold references the exterior paving. A shallow vertical return
// closes the worn edge of the top landing below the player's feet.
box(7.744,.005,5.432,1.067,.009,.337,'#203745',weave);
for(const z of [5.264,5.595])box(7.744,.012,z,1.067,.008,.022,gilt,bronze);
box(7.082,2.879,.253,.11,.12,2.263,'#5f4844',wood);
for(const z of [.23,1.997,3.705]){
 box(6.115,.105,z,.109,.18,1.576,enamel);
 box(6.131,.194,z,.11,.015,1.574,'#936542',bronze);
}
// The landing panel uses the actual two wall recesses instead of projecting
// bedroom blinds through the inner wall.
for(const y of [1.58,4.63]){
 box(8.306,y,1.32,.017,.812,1.029,'#193a56',skyGlass);
 for(const z of [.817,1.32,1.823])box(8.28,y,z,.052,.845,.034,enamel);
 for(const dy of [-.407,.176,.407])box(8.281,y+dy,1.32,.056,.04,1.059,enamel);
}
// The family's common room faces the lane through three casements. The
// existing posts determine the glass span. All objects stay on the sill or
// behind the window seat, clear of both the sitting room and bedroom route.
for(const [z,w] of [[1.125,1.377],[2.575,1.377],[4.015,1.357]]){
 box(-6.016,4.84,z,.037,1.469,w,'#2d4656',skyGlass);
 for(const dy of [-.683,.294,.67])box(-5.932,4.842+dy,z,.074,.047,w+.042,'#47333b',wood);
 for(const s of [-1,1])box(-5.913,4.833,z+s*w*.316,.082,1.381,.032,enamel);
 for(let k=0;k<4;k++){
  box(-5.884,5.474-k*.049,z,.131,.026,w+.071,k%2?'#46505c':'#533438',wood);
 }
}
box(-5.895,4.16,2.554,.249,.081,4.295,'#7e5348',wood);
box(-5.78,4.166,2.554,.045,.024,4.235,gilt,bronze);
for(const j of [0,1,2]){
 const z=.742+j*.163;
 box(-5.87,4.242,z,.128,.114,.139,j===1?'#7e4738':'#466870',porcelain);
 for(let k=0;k<4;k++)box(-5.86+(k%2)*.046,4.33+k*.029,z+Math.cos(k+j)*.053,.062,.087,.063,k%2?'#53835d':'#69ac77');
}
// Folding lacquer screen, framed medicinal pressings and protective knot.
// Profiles are only a few centimetres deep on this wall by the circulation path.
for(const x of [.55,1.1,1.65]){
 box(x,4.817,4.678,.499,1.331,.089,'#43303a',wood,1);
 box(x,4.809,4.624,.423,1.24,.027,'#7e775d',cloth);
 box(x,4.816,4.60,.375,1.187,.024,'#28434a');
 for(const s of [-1,1]){
  box(x,4.819+s*.637,4.604,.551,.034,.055,gilt,bronze);
  box(x+s*.192,4.818,4.577,.013,1.207,.027,brass,bronze);
 }
 const n=Math.round(x*2);
 for(let j=0;j<12;j++){
  const branch=x+.073*Math.sin(.51*j+n);
  box(branch,4.331+j*.079,4.566,.043,.092,.049,'#987760',wood);
  if(j>1&&j%2===0){
   const side=j%4?1:-1;
   box(branch+side*.028,4.365+j*.079,4.549,.089,.056,.033,'#538978',cloth);
   box(branch+side*.055,4.412+j*.079,4.531,.053,.035,.032,'#cc9869',bronze);
  }
 }
 box(x,4.465,4.523,.152,.152,.019,lacquer,glaze);
}
box(1.095,5.556,4.615,1.709,.099,.179,enamel);
box(1.095,5.499,4.573,1.628,.021,.065,'#f5b879',light);
// A pierced silk lantern above the tea table, banded in walnut.
// Leave the character head and the entire view across the room clear.
box(-1.43,5.803,2.32,.121,.223,.122,'#70413b',wood);
for(let j=0;j<3;j++){
 const reach=.683+j*.087;
 box(-1.43,5.574,2.32,reach,.302-.074*j,reach*.56,j===2?'#f5c17e':'#a0592c',ricePaper);
}
for(const s of [-1,1]){
 box(-1.43,5.574+s*.123,2.32,.803,.044,.432,'#542e2c',wood);
 box(-1.43,5.574+s*.165,2.32,.713,.024,.417,'#9a674b',bronze);
 for(let j=-2;j<=2;j++)box(-1.43+j*.155,5.567,2.32+.241*s,.021,.175,.019,enamel);
}
for(const side of [-1,1]){
 box(-1.43+side*.433,5.566,2.32,.015,.139,.139,lacquer,glaze);
}
// A hand-bound book, lidded tea and thread-thin brass piping on the sofa.
for(const x of [-2.18,-1.38,-.58]){
 box(x,3.772,3.216,.73,.016,.032,'#9dac85',cloth);
 box(x,4.133,3.851,.73,.017,.141,'#779785',cloth);
}
for(const x of [-2.07,-.67]){
 box(x,3.904,3.636,.469,.323,.158,x< -1?'#9a4d3b':'#9a845b',cloth);
 box(x,3.921,3.546,.186,.185,.028,gilt,glaze);
 for(const s of [-1,1])box(x+s*.198,3.918,3.548,.021,.274,.033,'#cca86e',cloth);
}
for(let i=0;i<5;i++){
 box(-1.89,3.6295+i*.029,1.912,.352-i*.016,.014,.018,'#d4bf9e',cloth);
 box(-2.057+i*.007,3.6295+i*.029,1.902,.028,.029,.014,gilt,bronze);
}
// Brass-cornered writing desk by the bay. Arrange an open manuscript,
// paperweights, an inkstone and a brush tube on the surveyed tabletop.
box(-3.55,3.891,.801,1.10,.023,.604,'#385456',cloth);
for(const s of [-1,1]){
 box(-3.562+s*.144,3.917,.793,.274,.03,.435,'#f2ddb5',cloth);
 for(let i=0;i<6;i++)for(let j=0;j<7;j++){
  const h=.012+((i+2*j)%4)*.004;
  if(j===6&&i%3===0)continue;
  box(-3.562+s*.144+(i-2.5)*.037,3.934,.616+j*.057,.019,h*.22,.03,'#524745');
 }
}
box(-3.961,3.929,.779,.174,.056,.274,'#17222d');
box(-3.961,3.964,.779,.127,.023,.179,'#3d4759',porcelain);
box(-3.136,3.999,1.003,.159,.206,.157,'#718c8e',porcelain);
for(let i=0;i<4;i++)box(-3.184+i*.03,4.17+(i%2)*.041,.976+i*.019,.019,.328,.018,i%2?brass:dark,wood,1);
// Task lighting below the existing kitchen cabinets, tea tins and cooker.
box(2.754,4.721,4.427,.902,.038,.203,enamel);
box(2.754,4.697,4.415,.804,.023,.088,'#ffd796',light);
for(let i=0;i<3;i++){
 const x=2.89+i*.129,top=4.186+i*.052;
 box(x,(4.034+top)*.5,4.545,.109,top-4.034,.105,i===1?'#955f38':'#527279',porcelain);
 box(x,top+.013,4.545,.119,.028,.119,gilt,bronze);
}
box(3.428,4.123,4.303,.386,.044,.389,enamel);
box(3.428,4.229,4.303,.325,.173,.314,'#889b99',porcelain);
box(3.428,4.327,4.303,.356,.037,.334,'#62473b',wood);
box(3.428,4.361,4.303,.104,.034,.084,enamel);
for(const s of [-1,1])box(3.428+s*.2,4.26,4.303,.108,.043,.071,'#413448');
for(const y of [4.307,4.963])box(4.107,y,2.82,.11,.068,.752,brass,bronze);
box(4.138,5.007,2.82,.194,.042,.753,enamel);
box(4.201,4.978,2.82,.047,.018,.701,'#b3d9d8',light);
for(let i=0;i<4;i++){
 const y=4.2515+i*.037;
 box(4.794,y,4.622,.414,.037,.183,i%2?'#88abad':'#bcbdaa',cloth);
}
box(4.794,4.207,4.641,.525,.052,.218,'#6f5146',wood);
// Lane 07 • an astronomical dial recessed into a fluted pad on the kitchen
// partition. All relief fits in the wall-side 12 cm, beyond the sofa route.
const meridian=20,mailStrip=21;
const dialZ=3.421;
box(1.913,4.721,dialZ,.031,1.36,1.384,'#312330',mahogany,1);
for(let k=-8;k<=8;k++){
 const z=dialZ+k*.078;
 box(1.89,4.72,z,.019,1.34,.036,k%2?'#855544':'#6d413c',wood,1);
}
for(const s of [-1,1]){
 box(1.876,4.721+s*.676,dialZ,.075,.037,1.43,'#6a4034',mahogany);
 box(1.853,4.721+s*.647,dialZ,.029,.022,1.346,gilt,bronze);
 box(1.875,4.721,dialZ+s*.689,.058,1.332,.031,'#bf8f54',bronze);
 box(1.861,4.774,dialZ+s*.547,.059,.79,.021,'#cb9354',bronze);
 box(1.828,4.777,dialZ+s*.547,.012,.421,.013,'#ffd786',light);
}
for(let k=-6;k<=6;k++){
 const w=[.926,.926,.875,.834,.738,.592,.382][Math.abs(k)];
 box(1.856,4.801+k*.069,dialZ,.071,.069,w,'#9c6e48',bronze);
}
box(1.812,4.801,dialZ,.021,.793,.793,'#0b2832',meridian);
for(const s of [-1,1]){
 box(1.863,4.275,dialZ+s*.221,.031,.236,.018,lacquer,wood);
 box(1.855,4.19,dialZ+s*.221,.048,.082,.086,lacquer,glaze);
}
box(1.883,4.175,dialZ,.036,.047,.802,gilt,bronze);
// Stamped lit address strips and two registered delivery tags sit inside
// the ten individual letter-box doors. Do not cover either of the locks.
for(let i=0;i<5;i++)for(let j=0;j<2;j++){
 const x=6.38+i*.402,h=3.686+j*.38;
 box(x-.078,h-.056,-2.426,.145,.068,.033,enamel);
 box(x-.078,h-.056,-2.406,.13,.053,.009,'#85b5b0',mailStrip);
 if(i===1&&j===0||i===3&&j===1){
  box(x+.118,h+.115,-2.426,.03,.012,.031,'#ffad52',light);
 }
}
// The wall-mounted enamel sign sits under a warm cap with no collision in
// the playable stairs. Its clay and teal colours echo the lane entrance.
for(const k of [0,1]){
 const x=8.449,z=3.425-k*2.84,y=1.59+k*1.665;
 box(x,y,z,.073,.455,.413,'#4c3a37',wood);
 box(x-.042,y,z,.026,.419,.381,'#af894e',bronze);
 box(x-.059,y,z,.018,.37,.329,'#163d4a',blueTile);
 box(x-.071,y,z,.014,.286,.286,lacquer,glaze);
 box(x-.019,y+.23,z,.135,.035,.475,enamel);
 box(x-.046,y+.204,z,.047,.02,.366,'#f7c581',light);
}
// Fixture brackets span the shallow reveals between the original shell
// and furniture faces. They also close the gaps behind the shower hardware.
for(const x of [-2.494,-.266])for(const z of [3.236,3.87])box(x,3.111,z,.154,.101,.134,'#47343a',wood,1);
box(4.038,4.63,2.82,.078,.553,.585,'#51484b');
box(5.831,4.53,3.14,.117,.088,.09,enamel);
box(5.887,4.07,3.14,.097,1.977,.357,'#4a5961');
for(const x of [2.52,3.2])box(x,5.01,4.34,.54,.414,.081,'#472f39',wood);
box(6.1,5.442,.31,.082,.126,.473,'#536467');
for(const z of [.131,.486]){
 box(6.058,5.71,z,.134,.43,.029,enamel);
 box(6.038,5.91,z,.197,.044,.111,gilt,bronze);
}
box(7.24,5.932,1.5,.535,.074,1.156,'#38424f');
for(const z of [-2.38,.29,2.94,5.22])box(8.398,5.352,z,.176,.176,.066,brass,bronze);
const arrays=[new Float32Array(positions),new Float32Array(normals),new Uint8Array(colors),new Float32Array(uv),new Float32Array(styles),new Uint32Array(indices)];
let length=0;const buffers=[],views=[];
for(const arr of arrays){const buf=Buffer.from(arr.buffer);views.push({buffer:0,byteOffset:length,byteLength:buf.length});buffers.push(buf);length+=buf.length;}
const doc={asset:{version:'2.0'},buffers:[{byteLength:length}],bufferViews:views,accessors:arrays.map((a,i)=>({bufferView:i,count:i===5?indices.length:positions.length/3,type:['VEC3','VEC3','VEC4','VEC2','VEC2','SCALAR'][i],componentType:[5126,5126,5121,5126,5126,5125][i],...(i===2?{normalized:true}:{}),...(i===0?{min:[0,1,2].map(k=>Math.min(...positions.filter((_,j)=>j%3===k))),max:[0,1,2].map(k=>Math.max(...positions.filter((_,j)=>j%3===k)))}:{})})),nodes:[{mesh:0}],scenes:[{nodes:[0]}],scene:0,meshes:[{name:'Qijieli201',primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2,TEXCOORD_0:3,TEXCOORD_1:4},indices:5}]}]};
const json=Buffer.from(JSON.stringify(doc)),size=Math.ceil(json.length/4)*4,header=Buffer.alloc(20),bin=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+size+length,8);header.writeUInt32LE(size,12);header.write('JSON',16);bin.writeUInt32LE(length);bin.write('BIN',4);
fs.writeFileSync('shanghai/residence.glb',Buffer.concat([header,json,Buffer.alloc(size-json.length,32),bin,...buffers]));
console.log(positions.length/72,'blocks in one residence mesh');

