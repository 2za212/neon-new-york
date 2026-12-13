import survey from './urban-profiles.json';
import caps from './roof-caps.json';

// A survey row is [district, family, ...solids]. Each solid consists of
// centre x,z, width, depth, foot, crown and finish. Preserve the occupied
// ground floor: the offline survey fitted it around all late-streamed roofs,
// lifts and service cabinets. Only the storeys ABOVE this floor are recut.
// Empty landing roofs have no floor and deliberately stay empty.
function arrange(p:number[],site:number[]){
 if(p.length===2)return p;
 const district=p[0]!,family=p[1]!,width=p[4]!,depth=p[5]!,foot=p[7]!;
 const long=Math.max(width,depth),short=Math.min(width,depth);
 if(short<2.3||long<4.9)return p;
 const hash=Math.abs(Math.round(site[0]!*373+site[2]!*607+site[1]!*953));
 const variant=hash%5;
 // Retain some intact longtang ridges and classical stepped crowns.
 if(!variant)return p;
 let crown=foot;
 for(let i=14;i<p.length;i+=7)crown=Math.max(crown,p[i]!);
 const along=hash&8?1:-1,across=hash&16?1:-1;
 const plan=p.slice(0,9);
 // Plan coordinates follow the long and short axes, not world coordinates.
 // Derive the tier heights directly so that adjoining solids share a plane.
 const level=(fraction:number)=>fraction===1?crown:foot+fraction*(crown-foot);
 function tier(u:number,v:number,l:number,w:number,b:number,t:number,finish:number){
  const a=along*long*u,d=across*short*v;
  plan.push(p[2]!+(depth>width?d:a),p[3]!+(depth>width?a:d),
   depth>width?short*w:long*l,depth>width?long*l:short*w,level(b),level(t),finish);
 }
 const market=district===6,relay=district===5,cold=district===4;
 const garden=market?134:relay?142:131,fan=cold?136:132;

 // Alternate cross wings, copper lanterns and twin relay towers on a
 // subset of the high roofs. Split only the already-budgeted upper tiers.
 // Keep the surveyed height and a 1.78 m or wider landing on the summit.
 if(site[1]!>=35&&site[1]!<86&&family>=5&&family<=9&&short>=4.18&&long>=6.22&&hash%3!==1){
  if(family===5){
   tier(0,0,.922,.883,0,.23,138);
   tier(.054,.02,.616,.649,.23,.69,139);
   tier(.054,.02,Math.max(.268,1.78/long),Math.max(.323,1.78/short),.69,1,140);
  }else if(family===9){
   tier(-.243,0,.372,.714,0,.49,143);
   tier(-.243,0,.101,.176,.49,.78,144);
   tier(.219,.047,.355,.591,0,1,relay?143:139);
  }else if(family===7||variant%2){
   tier(-.167,.146,.58,.54,0,.38,garden);
   tier(.294,0,.302,.879,0,1,cold?136:139);
  }else{
   tier(-.038,0,.822,.818,0,.54,relay?143:138);
   tier(-.161,0,.33,.452,.54,1,140);
  }
  return plan;
 }

 switch(family){
  case 1:
   if(variant===1||variant===2){
    // Two shorter tiled sections frame a glass staircase.
    tier(-.267,0,.389,.72,0,.59,130);
    tier(.267,0,.389,.72,0,.59,130);
    tier(0,-.08,.101,.64,0,1,garden);
   }else{
    // Asymmetric eaves with an elevated ridge and one dormer.
    tier(0,.082,.947,.71,0,.43,130);
    tier(0,.17,.922,.302,.43,1,130);
    tier(.16,-.369,.39,.146,0,.61,market?134:129);
   }
   break;
  case 2:
   // A glazed conservatory, a row of compressors or a narrow relay box.
   // Leave the opposite half as a terrace. Preserve enough clear width
   // for the landing probe (0.84 m either side) on the upper deck.
   tier(variant%2 ? .151:0,-.092,variant%2 ? .604:.884,Math.max(1.74/short,variant%2 ? .569:.386),0,1,
    cold||variant===2?fan:variant===3?garden:relay?143:134);
   break;
  case 3:
   if(variant<3&&short>=6.85){
    // Three clerestories with the raised northlight at the centre.
    for(const v of [-.324,0,.324])tier(0,v,.926,.255,0,v===0 ? .67:.37,cold?135:134);
    tier(0,.038,.87,.106,.67,1,135);
   }else{
    // Two-step sawtooth lights across a production hall.
    for(const u of [-.236,.236]){
     tier(u,0,.413,.894,0,.51,134);
     tier(u+.073,0,.222,.816,.51,1,cold?135:133);
    }
   }
   break;
  case 4:
   // A long plant and a square exhaust flue sit at opposite ends. Frozen
   // cargo uses paired low cooling towers instead of a fired-brick chimney.
   if(cold){
    tier(-.218,0,.483,.692,0,.72,136);
    tier(.27,0,.338,.793,0,1,136);
   }else{
    const bore=Math.min(short*.247,1.71);
    tier(-.137,variant===2 ? .13:0,.667,.63,0,.426,132);
    tier(.349,-.132,bore/long,bore/short,0,1,137);
   }
   break;
  case 5:
   if(variant<=2){
    // Two offset exchange towers and a lantern above the lower wing.
    tier(-.219,-.025,.471,.807,0,1,139);
    tier(.254,.075,.341,.666,0,.57,138);
    tier(.254,.11,.182,.416,.57,.764,140);
   }else{
    tier(0,0,.884,.862,0,.312,138);
    tier(.104,-.063,.555,.623,.312,.793,139);
    tier(.212,-.136,.208,.283,.793,1,140);
   }
   break;
  case 6:
   // Split the long span lengthwise about a maintenance aisle.
   if(short<5.59){
    tier(-.223,.036,.418,.808,0,.69,cold?136:141);
    tier(.243,-.035,.39,.797,0,1,cold?135:relay?143:garden);
    break;
   }
   tier(-.054,.221,.807,.357,0,.69,cold?136:141);
   tier(variant%2 ? .115:0,-.216,variant%2 ? .614:.861,.312,0,1,cold?135:relay?143:garden);
   break;
  case 7:
   // A broad cross-wing and a side-facing glazed return create an L court.
   tier(-.293,0,.324,.902,0,1,market?134:relay?143:129);
   tier(.173,.218,.55,.389,0,variant%2 ? .53:.74,garden);
   break;
  case 8:
   if(variant<=2&&short>=3.1){
    // Stepped planted terrace or dark solar racks and a glazed lookout.
    tier(.098,0,.71,.72,0,.437,district===0?141:142);
    tier(.211,-.034,.427,.564,.437,1,district===0?131:relay?143:139);
   }else{
    tier(-.273,-.082,.361,.772,0,1,relay?143:142);
    tier(.171,.182,.516,.508,0,.415,district===0?141:fan);
   }
   break;
  case 9:{
   // Narrow mast bears on a full-height, off-centre equipment room.
   tier(-.182,0,.484,.648,0,.64,143);
   tier(-.182,0,Math.min(.153,.9/long),Math.min(.307,.9/short),.64,1,144);
   tier(.267,.14,.315,.539,0,.312,142);
   break;
  }
  case 10:
   // Refrigerated galleries alternate staggered intakes with transverse
   // double grilles. No mesh is added for the intake blades.
   if(variant%2){
    tier(.068,-.226,.792,.334,0,1,136);
    tier(-.076,.226,.757,.311,0,.715,135);
   }else{
    for(const u of [-.232,.232])tier(u,0,.371,.722,0,1,136);
   }
   break;
  default:return p;
 }
 return plan;
}

// The pack's shelter field and the runtime's meshes, flight checks, camera
// obstruction and save recovery all use the same immutable arrangement.
const source:Record<string,number[][]>=survey;
export const rooftopPlans:Record<string,number[][]>={};
for(const [key,rows] of Object.entries(caps)){
 rooftopPlans[key]=rows.map((site,i)=>arrange(source[key]![i]!,site));
}
