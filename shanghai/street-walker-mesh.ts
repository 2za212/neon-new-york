import {createMeshBuilder} from '@forgeax/engine/geometry';

// Tiny shared rigs in metres. The local front normal is +Z. Each numbered
// garment owns six pivot meshes and one compact silhouette for distant streets.
const wardrobe=[
 // shell, lapel, lining, boot, hair, complexion, trinket
 ['ced9e3','316899','ffb146','26263b','272134','e3b293','85efe3'], // surveyor
 ['b51f44','ff7460','f6dcb7','2c273c','402232','efbc97','ffb865'], // shopkeeper
 ['d14832','ef8b35','f0cb82','303749','342431','d5956f','fce2a5'], // courier
 ['2e5965','839c9b','dfaa53','223341','382d34','a87258','ffba58'], // dockhand
 ['316556','97b494','eddc9e','353446','bfc4bd','c69070','f7b46d'], // tea vendor
 ['ffad18','f3770c','ffdc6b','312743','332843','efba94','8febe4'], // apprentice
 ['244999','5586e5','d1dcf7','26344b','292439','dd9d76','73deff'], // technician
 ['6c3a9e','d67bad','ffbfc1','352c41','583243','ecaf89','96dfc8'], // passenger
] as const;
// Alternate silhouettes are keyed by the person, independent of distance,
// time of day and which slot in the object pool they happen to occupy.
const alternateHair=[
 ['6f374a','c0766e'],['261f35','59527b'],['523746','866165'],['2a2c41','666e89'],
 ['422537','915253'],['762d3b','c95c45'],['203047','48748c'],['201e39','625287']
] as const;
const channels=new Map<string,number[]>();
function pigment(hex:string){
 let a=channels.get(hex);
 if(!a){
  const rgb=parseInt(hex,16);
  a=[(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255];channels.set(hex,a);
 }
 return a;
}
const dirs=[
 [1,0,0,0,1,0],[0,0,-1,0,1,0],[-1,0,0,0,1,0],[0,0,1,0,1,0],
 [1,0,0,0,0,-1],[1,0,0,0,0,1]
] as const;
export function streetWalkerMesh(key:string){
 const [look,model]=key.split('/');
 const rain=model?.endsWith('-rain');
 const alternate=model==='head-alt',talk=model==='right-talk';
 const part=alternate?'head':talk?'right':rain?model!.slice(0,-5):model;
 const style=Number(look);
 const [coat,cuff,trim,shoe,standardHair,skin,jade]=wardrobe[style]!;
 const hair=alternate?alternateHair[style]![0]:standardHair;
 const position:number[]=[],normal:number[]=[],uv:number[]=[],uv1:number[]=[],color:number[]=[],indices:number[]=[];
 const cap=style===2||style===3||style===6;
 const braid=style===1||style===5||style===7;
 const ink='1a1a2d',brass='b97c45',canvas='edd7b2';
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,col:string,mat=170,mask=63)=>{
  const rgb=pigment(col);
  // Use a single outward face for the thinnest pigment and embroidery
  // pixels. Raised hardware and the underlying boxes keep their side faces.
  if(mask===63&&part==='head'&&d<=.019&&Math.abs(z)>.155&&Math.abs(z)<.188)mask=z>0?1:4;
  if(mask===63&&part==='body'&&d<=.022&&Math.abs(z)>.14)mask=z>0?1:4;
  if(mask===63&&part==='leg'&&d<=.011)mask=z>0?1:4;
  if(mat===170&&col===skin)mat=170.44;
  else if(mat===170&&col===hair)mat=170.48;
  for(let side=0;side<6;side++){
   if(!(mask&(1<<side)))continue;
   const [ax,ay,az,bx,by,bz]=dirs[side]!;
   const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
   const start=position.length/3;
   for(let i=0;i<4;i++){
    const l=i&1,m=i>>1,u=l*2-1,v=m*2-1;
    position.push(x+(nx+u*ax+v*bx)*w*.5,y+(ny+u*ay+v*by)*h*.5,z+(nz+u*az+v*bz)*d*.5);
    normal.push(nx,ny,nz);uv.push(l,m);uv1.push(mat,0);
    // Bake the material relief into the cached vertices. Lower edges catch
    // cool pavement light, upper edges face the shop windows. Silk and
    // emissive trims retain their calibrated colour.
    const level=mat===170.25||mat>=171?1:
     ny===1 ? 1.03 : ny===-1 ? .69 : (m ? .998 : .81)*(nx===0?1:.93);
    color.push(rgb[0]!*level,rgb[1]!*level,rgb[2]!*(.28+.72*level),1);
   }
   indices.push(start,start+1,start+2,start+2,start+1,start+3);
  }
 };

 // The canvas and gripping hand share the arm pivot. Build only exposed
 // facets. Merge adjacent pixels in each horizontal strip of the wet crown.
 const parasol=(far:boolean)=>{
  const [silk,rib,tape,tip]=style===5||style===7||style===3
   ?['ff392e','bd1b38','ff6352','ffcd85']:style===4||style===0||style===1
    ?['0fbed0','17548d','46f4df','cafff1']:['4854cb','283576','62c4ff','f7c5fa'];
  const dx=far?0:-.278,dy=far?0:-1.222;
  const u=.063+dx,v=.057;
  box(.278+dx,1.613+dy,.17,.029,1.128,.029,'8295b1');
  if(!far)box(.278+dx,1.108+dy,.17,.05,.195,.05,ink);
  if(!far)box(.278+dx,1.037+dy,.17,.052,.032,.052,brass);
  if(!far)box(.176+dx,2.125+dy,.17,.232,.038,.039,ink);
  if(!far)box(u,2.126+dy,.114,.041,.04,.147,ink);
  box(u,2.235+dy,v,.055,.248,.055,ink);
  if(!far)box(u,2.342+dy,v,.069,.043,.069,tip,171);
  if(far){
   for(const j of [-1,0,1]){
    box(u,1.99+dy,v+j*.397,j===0?1.209:.812,.164,.397,silk,170.25);
    box(u,1.918+dy,v+j*.397,j===0?1.215:.82,.035,.401,tape,171);
   }
   box(u,2.127+dy,v,.81,.116,.81,silk,170.25);
   box(u,2.225+dy,v,.414,.085,.414,rib,170.25);
   return;
  }
  const unit=.093;
  const ring=(i:number,j:number)=>Math.round(Math.hypot(i,j));
  const levels=[2.272,2.25,2.215,2.16,2.098,2.036,1.972];
  const stripe=(i:number,j:number)=>i===0||j===0||Math.abs(i)===Math.abs(j);
  for(let j=-6;j<=6;j++){
   const z=v+j*unit;
   for(let i=-6;i<=6;i++){
    const k=ring(i,j);
    if(k>6)continue;
    const y=levels[k]!+dy,x=u+i*unit;
    const cloth=stripe(i,j)?rib:silk;
    // Top side and darkened underside with radial ribs. Box face order
    // is +Z, +X, -Z, -X, +Y, -Y.
    if(i===-6||ring(i-1,j)!==k||stripe(i-1,j)!==stripe(i,j)){
     let run=1;
     while(ring(i+run,j)===k&&stripe(i+run,j)===stripe(i,j))run++;
     box(x+(run-1)*unit*.5,y,z,unit*run,.086,unit,cloth,170.25,48);
    }
    const neighbours=[ring(i,j+1),ring(i+1,j),ring(i,j-1),ring(i-1,j)];
    for(let side=0;side<4;side++){
     const q=neighbours[side]!;
     if(q===k)continue;
     const outer=q>6;
     const h=outer?.086:Math.min(.086,Math.abs(levels[k]!-levels[q]!));
     box(x,y+(q>k?1:-1)*(.086-h)*.5,z,unit,h,unit,cloth,170.25,1<<side);
     if(outer)box(x,y-.066,z,unit,.046,unit,tape,171,1<<side);
    }
    if(k===6){
     const inner=(neighbours[0]!<6?1:0)|(neighbours[1]!<6?2:0)|(neighbours[2]!<6?4:0)|(neighbours[3]!<6?8:0);
     box(x,y-.066,z,unit,.046,unit,tape,171,32|inner);
     if(stripe(i,j))box(x,y-.099,z,.047,.058,.047,tip,171);
    }
   }
  }
 };
 if(part==='head'){
  // Neck is the pivot. Jaw, ear and fringe pixels step inward on three axes.
  const gloss=alternate?alternateHair[style]![1]:['444367','823846','654559','5a4b4b','e6eddf','6a5a99','534163','985571'][style]!;
  const iris=alternate?'ab6946':braid?'a8585b':'35737b';
  // A stepped jaw, nose and ear folds still read when viewed in profile.
  box(0,.174,.018,.321,.279,.285,skin);
  box(.002,.123,.163,.032,.026,.025,skin,170,59);
  box(.002,.111,.167,.025,.011,.017,'c38967',170,1);
  box(0,.041,.032,.244,.079,.225,skin);
  box(0,.327,.007,.386,.111,.356,hair);
  box(-.008,.392,.001,.288,.039,.276,hair);
  box(0,.203,-.119,.36,.231,.106,hair);
  for(const s of [-1,1]){
   const outside=s>0?2:8;
   box(s*.17,.14,.014,.054,.093,.074,skin);
   box(s*.197,.14,.015,.007,.051,.034,'b56f5f',170,outside);
   box(s*.176,.193,.119,.047,.077,.054,hair);
   box(s*.183,.161,.118,.03,.036,.036,hair);
   box(s*.162,.128,.12,.007,.02,.052,'c67a67',170,outside);
   box(s*.193,.241,.038,.007,.031,.154,gloss,170,outside);
   box(s*.166,.238,.034,.054,.127,.216,hair);
   box(s*.117,s===1?.288:.263,.152,.087,s===1?.079:.117,.054,hair);
   box(s*.078,.168,.165,.072,.056,.013,'ffe9d6');
   box(s*.075,.166,.175,.053,.064,.015,ink);
   box(s*.077,.197,.176,.077,.015,.014,hair);
   box(s*.075,.145,.185,.043,.017,.007,iris);
   box(s*.086,.154,.186,.013,.012,.008,alternate?jade:trim,171);
   box(s*.075-.011,.18,.186,.018,.018,.009,'ffffed',171);
   box(s*.081,alternate?.225:.218,.163,.075,.015,.012,hair);
   box(s*.128,alternate?.222:.21,.163,.024,.011,.011,hair);
   box(s*.117,.115,.163,.044,.016,.011,'bd7767');
   if(braid){
    box(s*.174,.135,-.051,.067,.147,.135,hair);
    box(s*.178,.067,.075,.031,.044,.031,jade,171);
    box(s*.205,.183,-.049,.014,.039,.135,gloss,170,outside);
    if(!alternate){
     box(s*.21,.241,-.018,.021,.041,.158,brass);
     box(s*.219,.244,.011,.014,.024,.087,jade,171);
     box(s*.207,.17,-.089,.03,.127,.03,brass);
     box(s*.208,.109,-.089,.034,.04,.035,jade,171);
    }
   }
  }
  box(.002,.075,.163,.044,.012,.012,'985953');
  box(.029,.084,.164,.015,.012,.011,'985953');
  if(!cap){
   box(.069,.336,.185,.143,.018,.011,gloss);
   box(.147,.36,.185,.034,.014,.01,gloss);
   box(-.085,.385,-.089,.155,.032,.163,gloss);
   box(-.183,.335,.009,.03,.025,.193,gloss);
   box(.086,.309,-.176,.18,.024,.017,gloss);
  }
  box(-.036,.299,.17,.099,.055,.038,hair);
  if((style===4||style===0)&&!alternate){
   for(const s of [-1,1]){
    box(s*.159,.193,.113,.016,.015,.161,brass);
    box(s*.081,.202,.19,.161,.016,.018,ink);
    box(s*.081,.128,.19,.139,.012,.018,brass);
    for(const edge of [-1,1])box(s*.081+edge*.071,.164,.19,.011,.077,.018,brass);
   }
   box(0,.178,.191,.043,.013,.021,ink);
  }
  if(alternate&&!cap){
   // Bobbed passenger with jade earphones, a tea seller's knotted scarf,
   // cropped surveyor hair, or two tightly bound pigtails.
   box(.051,.29,.177,.174,.065,.038,hair);
   box(.09,.268,.173,.104,.061,.041,hair);
   box(-.071,.29,.192,.075,.018,.017,jade,171);
   if(style===7){
    box(0,.128,-.125,.393,.205,.154,hair);
    for(const s of [-1,1]){
     box(s*.171,.116,-.013,.071,.18,.19,hair);
     box(s*.198,.219,-.02,.025,.223,.048,brass);
     box(s*.208,.161,.014,.044,.144,.13,ink);
     box(s*.231,.161,.014,.013,.105,.093,jade,171);
     box(s*.239,.161,.014,.009,.043,.044,shoe,170,s>0?2:8);
    }
   }else if(style===1||style===4){
    box(0,.327,.001,.4,.063,.375,style===4?cuff:trim);
    box(0,.317,.002,.402,.013,.379,brass);
    box(.071,.325,-.185,.161,.134,.131,hair);
    box(.061,.395,-.176,.122,.045,.112,gloss);
    box(.065,.363,-.193,.25,.019,.025,jade,171);
    box(.112,.18,-.175,.048,.164,.061,cuff);
    box(-.176,.169,.099,.05,.168,.064,hair);
   }else if(style===5){
    for(const s of [-1,1]){
     box(s*.177,.198,-.127,.082,.103,.128,cuff);
     box(s*.183,.088,-.132,.088,.137,.102,hair);
     box(s*.192,.029,-.146,.075,.047,.086,gloss);
     box(s*.19,.2,-.13,.089,.028,.133,jade,171);
    }
   }else{
    box(.061,.336,.163,.196,.115,.082,hair);
    box(.032,.395,.105,.164,.045,.139,gloss);
    box(-.11,.199,.188,.105,.037,.026,jade,171);
    box(-.161,.199,.123,.027,.037,.148,ink);
   }
  }else if(style===4){
   box(0,.096,.168,.107,.024,.018,hair);
   box(-.003,.036,.134,.123,.073,.063,hair);
  }else if(cap){
   if(alternate){
    // Split visor and a ridged rain helmet instead of a peaked uniform cap.
    box(0,.327,-.016,.426,.163,.381,shoe);
    box(0,.407,-.011,.363,.089,.329,coat);
    box(.026,.422,-.019,.07,.073,.353,trim);
    box(0,.274,.168,.41,.056,.091,coat);
    for(const s of [-1,1]){
     box(s*.099,.219,.187,.166,.046,.038,ink);
     box(s*.098,.216,.208,.131,.02,.009,jade,171);
     box(s*.204,.21,-.05,.035,.129,.17,cuff);
     box(s*.22,.218,-.05,.011,.024,.132,jade,171,s>0?2:8);
    }
   }else{
    box(0,.364,.008,.42,.117,.383,coat);
    box(.009,.422,.012,.327,.046,.313,cuff);
    box(0,.312,.166,.397,.036,.179,coat);
    box(0,.367,.201,.103,.048,.01,trim);
    box(.014,.314,.258,.277,.019,.01,jade,171);
    box(.002,.356,-.187,.236,.027,.02,trim);
    if(style===6){
     box(.122,.188,.19,.167,.048,.028,'149ac9',171);
     box(.141,.195,.207,.081,.014,.009,jade,171);
     box(.19,.185,.102,.029,.039,.193,ink);
    }
   }
   box(-.191,.201,.015,.063,.131,.143,ink);
   box(-.225,.195,.017,.009,.071,.067,jade,171);
   box(-.18,.141,.119,.025,.017,.094,ink);
  }else if(style===5){
   // The twin coiled buns can still be read from behind, under the brim.
   for(const s of [-1,1]){
    box(s*.151,.305,-.168,.11,.103,.086,cuff);
    box(s*.176,.34,-.196,.145,.155,.131,hair);
    box(s*.19,.358,-.261,.117,.048,.011,gloss);
    box(s*.215,.322,-.125,.041,.033,.081,jade,171);
    box(s*.177,.201,-.184,.046,.147,.043,cuff);
    box(s*.179,.113,-.183,.034,.073,.032,jade,171);
   }
   box(.075,.261,.179,.045,.091,.044,hair);
   box(-.109,.269,.189,.09,.022,.027,jade,171);
   box(-.134,.298,.189,.064,.013,.024,brass);
  }else if(braid){
   box(.022,.258,-.181,.166,.17,.121,hair);
   box(.016,.189,-.179,.136,.044,.124,cuff);
   box(.037,.095,-.186,.136,.158,.133,hair);
   box(-.147,.27,.183,.072,.023,.031,jade,171);
   if(style===1){
    box(.035,.24,-.197,.246,.052,.118,cuff);
    box(.038,.253,-.267,.052,.058,.031,trim);
    box(.11,.17,-.213,.046,.135,.054,cuff);
   }else{
    box(.052,.006,-.209,.101,.085,.106,hair);
    box(.054,-.032,-.21,.09,.031,.102,jade,171);
    box(.167,.084,.098,.054,.206,.094,hair);
   }
  }else{
   box(.079,.365,.149,.174,.076,.103,hair);
   box(-.17,.161,.051,.063,.068,.056,ink);
   box(-.203,.161,.051,.012,.037,.035,jade,171);
  }
 }else if(part==='body'){
  box(0,.776,0,.383,.198,.264,shoe);
  box(0,1.039,0,.436,.513,.285,coat);
  box(0,1.3,.015,.184,.12,.169,skin);
  box(0,.801,0,.449,.114,.307,coat);
  box(0,.753,0,.45,.037,.308,cuff);
  box(-.046,1.066,.146,.023,.419,.018,cuff);
  for(let i=0;i<3;i++){
   box(-.064,1.176-i*.105,.158,.071,.015,.017,brass);
   box(-.023,1.176-i*.105,.159,.023,.023,.019,trim);
  }
  box(.108,1.106,.149,.105,.112,.017,cuff);
  box(.109,1.142,.161,.08,.019,.012,trim);
  box(0,1.273,.003,.389,.085,.322,cuff);
  box(-.059,1.229,.161,.159,.039,.025,trim);
  // Short folded lapels, patterned hems and metallic tabs. The chest and
  // back motifs sit on the same batch as the torso, including at night.
  for(const s of [-1,1]){
   box(s*.098,1.268,.171,.116,.042,.028,trim,170,59);
   box(s*.071,1.224,.174,.082,.053,.031,cuff,170,59);
   box(s*.051,1.19,.174,.067,.027,.019,trim,170,1);
   box(s*.187,.794,.155,.056,.021,.009,trim,170,1);
   box(s*.198,.819,.154,.018,.033,.008,brass,170,1);
  }
  if(style===2){
   for(const s of [-1,1]){
    box(s*.144,1.07,.165,.051,.385,.054,shoe);
    box(s*.144,1.146,.192,.059,.051,.019,trim,170,1);
    box(s*.144,1.145,.201,.029,.019,.011,ink,170,1);
    box(s*.221,.976,-.238,.022,.071,.194,trim,171,s>0?2:8);
    box(s*.177,1.031,-.362,.019,.232,.016,shoe,170,4);
   }
   box(0,1.032,-.248,.442,.411,.222,coat);
   box(0,1.212,-.25,.451,.091,.226,trim);
   box(0,.925,-.361,.418,.032,.022,'f5c65e',171);
   box(0,1.063,-.363,.191,.099,.025,ink);
   box(0,1.064,-.378,.029,.072,.012,trim);
   box(0,1.065,-.378,.112,.025,.012,trim);
  }else if(style===3||style===6){
   for(const y of [.866,1.183])box(0,y,0,.44,.04,.289,trim,171);
   box(0,.911,0,.45,.056,.305,ink);
   box(.136,.905,.167,.135,.105,.07,brass);
   box(.135,.924,.202,.097,.022,.015,ink,170,1);
   box(-.122,1.054,.151,.117,.181,.039,shoe);
   box(-.122,1.095,.174,.084,.039,.015,jade,171,1);
   box(-.122,1.028,.174,.101,.031,.016,cuff,170,1);
   box(0,1.045,-.148,.328,.107,.014,shoe,170,4);
   for(let k=0;k<4;k++)box(k*.059-.094,1.045,-.158,.027,.064,.009,trim,170,4);
  }else if(style===4||style===1){
   box(0,.912,.157,.37,.461,.029,style===4?cuff:canvas);
   box(0,.895,.176,.236,.136,.019,coat);
   box(0,.957,.189,.239,.022,.012,cuff);
   box(0,1.036,-.145,.437,.051,.021,canvas);
   for(const s of [-1,1]){
    box(s*.142,1.199,.173,.039,.19,.034,canvas);
    box(s*.142,1.139,.19,.047,.036,.013,brass,170,1);
    box(s*.145,1.164,-.153,.038,.251,.026,canvas);
    box(s*.054,1.036,-.172,.087,.079,.046,brass);
   }
   box(0,.745,.177,.353,.021,.014,trim,170,1);
   box(-.074,.92,.187,.044,.041,.015,jade,171,1);
   box(.043,.948,-.168,.04,.14,.037,canvas);
   box(0,1.036,-.177,.056,.063,.042,trim);
  }else{
   if(style===7){
    box(0,1.293,0,.423,.075,.351,cuff);
    box(-.132,1.237,.188,.117,.105,.061,trim);
    box(-.134,1.075,.183,.092,.244,.039,cuff);
    for(const y of [.984,1.017])box(-.134,y,.204,.093,.013,.008,trim,170,1);
    box(.085,1.291,.176,.042,.043,.023,jade,171);
   }
   if(style===5){
    box(0,1.238,-.157,.432,.114,.203,coat);
    box(0,1.209,-.246,.318,.07,.068,cuff);
    box(-.117,1.187,.167,.015,.181,.022,ink);
    box(-.116,1.093,.17,.024,.037,.026,jade,171);
    box(.083,1.178,.166,.017,.155,.021,ink);
    box(.083,1.103,.189,.025,.034,.019,jade,171);
   }
   box(0,1.032,-.199,.329,.359,.142,shoe);
   box(0,1.171,-.217,.335,.106,.136,cuff);
   box(0,1.149,-.287,.209,.039,.018,ink);
   box(-.022,1.149,-.298,.103,.013,.011,jade,171);
   for(const s of [-1,1]){
    box(s*.116,1.088,-.271,.035,.083,.041,brass);
    box(s*.116,1.089,-.289,.024,.023,.017,shoe);
   }
   box(0,.978,-.271,.205,.113,.032,coat);
   box(0,1.014,-.293,.159,.016,.016,jade,171);
   for(const s of [-1,1])box(s*.162,1.16,.15,.049,.291,.034,shoe);
  }
 }else if(part==='left'||part==='right'){
  const carrying=part==='left';
  const s=carrying?-1:1;
  box(0,-.093,0,.14,.285,.201,coat);
  box(0,-.053,0,.149,.055,.204,cuff);
  box(s*.08,-.064,.021,.014,.096,.107,trim);
  box(s*.088,-.043,.022,.01,.019,.086,jade,171);
  box(s*.076,-.01,.011,.017,.043,.186,cuff,170,s>0?2:8);
  box(s*.073,-.138,.012,.016,.02,.183,shoe,170,s>0?2:8);
  if(rain){
   box(0,-.192,.079,.141,.135,.242,coat);
   box(0,-.129,.166,.151,.074,.139,cuff);
   box(0,-.08,.17,.112,.103,.115,skin);
   box(-.055,-.067,.185,.033,.059,.063,skin);
   box(.02,-.028,.171,.076,.023,.102,'e8ab80');
   parasol(false);
  }else if(talk){
   box(0,-.226,.061,.137,.149,.254,coat);
   box(0,-.213,.187,.145,.141,.084,cuff);
   box(0,-.211,.211,.148,.142,.016,trim);
   box(0,-.203,.263,.112,.078,.115,skin);
   box(-.055,-.174,.265,.038,.052,.067,skin);
   box(.01,-.18,.329,.093,.054,.047,skin);
  }else if(!carrying){
   box(0,-.294,.014,.131,.189,.163,coat);
   box(0,-.381,.019,.137,.07,.169,cuff);
   box(0,-.444,.029,.122,.088,.126,skin);
   box(-.046,-.426,.084,.048,.06,.052,skin);
   box(.069,-.375,.013,.013,.034,.089,shoe,170,2);
  }else{
   box(0,-.209,.077,.13,.159,.247,coat);
   box(0,-.202,.194,.132,.124,.065,cuff);
   box(0,-.198,.239,.111,.096,.098,skin);
   if(style===1||style===7){
    // Woven bag with a contrasting cord handle and a stamped paper seal.
    for(const dz of [-1,1])box(0,-.282,.189+dz*.066,.023,.142,.022,brass);
    box(0,-.337,.187,.167,.038,.195,trim);
    box(0,-.472,.187,.176,.24,.195,canvas);
    box(0,-.59,.187,.183,.033,.201,coat);
    box(-.091,-.453,.185,.015,.099,.082,coat);
    box(-.101,-.453,.185,.012,.022,.053,jade,171);
   }else if(style===4){
    box(.055,-.155,.243,.114,.158,.115,canvas);
    box(.055,-.079,.243,.13,.038,.13,brass);
    box(.055,-.158,.243,.118,.048,.119,coat);
    box(.055,-.158,.307,.04,.04,.01,jade,171);
   }else{
    box(.018,-.125,.265,.135,.209,.039,ink);
    box(.018,-.12,.242,.112,.159,.011,jade,172);
    box(.015,-.089,.234,.083,.011,.01,canvas,171);
    box(.017,-.063,.289,.061,.023,.016,brass);
    box(.052,-.153,.218,.045,.071,.049,skin);
   }
  }
 }else if(part==='leg'){
  box(0,-.184,0,.175,.372,.211,shoe);
  box(0,-.46,.003,.153,.268,.184,shoe);
  box(0,-.593,.007,.173,.077,.191,cuff);
  box(0,-.328,.101,.159,.073,.022,ink,170,1);
  box(0,-.36,.106,.131,.013,.016,shoe,170,1);
  box(0,-.209,-.105,.176,.029,.012,ink,170,4);
  box(0,-.579,.102,.169,.015,.01,trim,170,1);
  box(0,-.67,.049,.187,.116,.292,ink);
  box(0,-.724,.051,.194,.032,.294,'525163');
  box(0,-.643,.17,.169,.042,.058,shoe);
  box(0,-.684,.198,.143,.018,.011,trim);
  box(0,-.665,-.096,.097,.018,.009,style===5||style===6?jade:trim,171);
 }else if(part==='far'){
  box(0,1.021,0,.454,.561,.295,coat);
  box(0,1.478,.035,.327,.314,.299,skin);
  box(0,1.615,-.022,.37,.159,.358,cap?coat:hair);
  box(0,1.493,-.112,.343,.208,.13,hair);
  box(0,1.246,0,.448,.068,.301,cuff,170,15);
  box(0,.799,.148,.439,.046,.019,cuff,170,1);
  if(style===1||style===4)box(0,.993,.151,.354,.364,.022,style===1?canvas:cuff,170,1);
  for(const s of [-1,1]){
   box(s*.11,.374,0,.179,.748,.209,shoe,170,47);
   box(s*.275,1.076,.011,.141,.418,.185,coat);
   box(s*.077,1.476,.185,.056,.042,.012,ink,170,1);
   box(s*.275,.883,.109,.139,.045,.019,cuff,170,1);
  }
  box(0,1.07,-.191,.324,.321,.111,style===2?trim:shoe);
  if(rain)parasol(true);
 }else throw Error('Unknown street walker part '+key);
 const attributes={position:new Float32Array(position),normal:new Float32Array(normal),
  color:new Float32Array(color),uv:new Float32Array(uv),uv1:new Float32Array(uv1)};
 return createMeshBuilder({attributes,indices,
  submeshes:[{indexOffset:0,indexCount:indices.length,materialSlot:0,topology:'triangle-list'}],
  materialSlots:[{slotName:'street-walker'}]}).build().unwrap();
}
