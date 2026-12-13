import {schoolCourtPosts} from '../shanghai/prologue-set.js';
import {ticketMachine,shelterSeats,marketStalls} from '../shanghai/street-structures.js';
// Local metres. Raised detail is confined to walls, furniture, or the outer apron.
const ink='#344952', enamel='#668889', brass='#c29769', birch='#af8766', milk='#d6c9a4', mint='#9ad5c1';
export function stair(b){
 for(let k=0;k<18;k++){
  const z=-.755+k*.29,y=2.890-k*.17;
  b(7.8,y+.005,z+.108,1.235,.014,.052,'#ad9b7b',4);
  for(const d of [-.06,-.015])b(7.8,y+.004,z+d,1.10,.009,.012,'#6e7877',4);
  if(k%3===0){b(8.461,y+.39,z,.038,.19,.245,ink);b(8.433,y+.4,z,.028,.055,.17,'#ecc494',5);}
 }
 for(let i=0;i<5;i++)for(let j=0;j<2;j++){
  const x=6.38+i*.402,y=3.686+j*.38;
  b(x,y,-2.551,.39,.365,.12,ink);b(x,y,-2.473,.36,.33,.06,i%3?enamel:'#78938d');
  b(x,y+.074,-2.432,.266,.033,.023,ink);b(x-.075,y-.051,-2.435,.103,.044,.023,milk);
 }
 for(const z of [-1.65,1.35,4.18]){
  b(8.45,4.67,z,.07,.54,.32,ink);for(let i=0;i<4;i++)b(8.399,4.50+i*.104,z,.055,.071,.225,'#e6cda1',5);
 }
 for(let k=0;k<2;k++)b(8.43-k*.055,5.31+k*.085,1.45,.043,.048,7.86,'#788482');
 // The door in play.js rotates about X=8.30. A fixed grille across this
 // aperture survived its animation. Place fittings on the brick returns only.
 for(const x of [7.13,8.398]){
  b(x,1.135,5.553,.069,2.27,.068,ink);
  b(x,1.18,5.507,.027,1.92,.029,brass);
 }
}
function speaker(b,x,y,z){
 b(x,y,z,.56,.76,.27,ink);for(let j=0;j<8;j++)b(x,y-.25+j*.071,z+.15,.43,.034,.04,'#72827c');
}
function rack(b,x,z){
 b(x,1.07,z,1.50,.13,.50,ink);b(x,.28,z,1.48,.09,.52,birch,1);
 for(const side of [-.66,.66])b(x+side,.54,z,.083,1.04,.42,enamel);
 for(let i=0;i<5;i++){
  b(x-.52+i*.255,.72,z,.14,.73,.20,['#956451','#59767e','#be986c'][i%3],2);
  b(x-.52+i*.255,.81,z+.11,.142,.064,.028,milk);
 }
}
export function school(b){
 // Layered acoustic backing and wall bars flank the end-wall school plaque.
 for(const side of [-1,1]){
  for(let i=0;i<10;i++){b(side*(3.7+i*.45),2.72,-10.29,.27,.67,.14,i%3?'#907761':'#ad8b68',1);}
  speaker(b,side*6.71,3.88,-10.04);rack(b,side*6.04,-8.75);
  for(const z of [-6.9,-2.18,2.55])for(let j=0;j<4;j++)b(side*5.95,.562,z-1.40+j*.93,.66,.056,.89,birch,1);
  for(let k=0;k<8;k++)b(side*8.54,.78+k*.225,-2,.1,.065,2.66,birch,1);
  for(const z of [-3.37,-.63])b(side*8.61,1.47,z,.16,2.17,.11,ink);
  for(let i=0;i<6;i++){b(side*(.49+i*.17),.051,-3.19,.075,.009,.20,i%2?milk:'#a97d64');}
 }
 for(let i=-3;i<=3;i++){const x=i*2.44;
  for(let j=0;j<4;j++)b(x,3.20+j*.38,-10.203,2.09,.045,.047,'#6b8284');
  b(x,2.98,-10.18,2.22,.09,.26,'#647b7a');
 }
 for(const [x,z] of schoolCourtPosts){
  b(x,.066,z,.50,.12,.48,'#556670');b(x,.53,z,.095,.87,.10,enamel);
  b(x,1.02,z,.35,.16,.22,ink);b(x,1.03,z+.125,.23,.065,.027,mint,5);
 }
}
function shelter(b,market){
 // A ticket machine with a recessed screen, printer mouth and buttons.
 const {x,z,body}=ticketMachine;
 for(const [i,[y,w,h,d]] of body.entries())b(x,y,z,w,h,d,i===1?enamel:ink);
 b(x,1.64,z+.33,.53,.29,.048,'#82bcaa',5);
 for(let i=0;i<3;i++)b(x-.17+i*.16,1.24,z+.287,.095,.046,.066,i===2?brass:milk);
 b(x,1.03,z+.278,.35,.084,.05,ink);b(x,.998,z+.308,.23,.028,.064,milk);
 for(let j=0;j<5;j++)b(x,.40+j*.088,z+.27,.38,.033,.035,'#465b63');
 for(const dx of shelterSeats)b(dx,.51,-.26,.82,.09,.49,birch,1);
 for(const dx of [-.91,.91])b(dx,.24,-.26,.12,.47,.38,ink);
 for(let i=0;i<16;i++)b(-1.4+i*.188,2.76,0,.16,.085,1.42,i%4===0?(market?'#ab735d':'#708c89'):'#4b6770');
 for(const dx of [-1.29,1.29]){b(dx,1.25,.07,.085,2.43,.13,ink);b(dx,2.15,.08,.094,.33,.14,brass);}
 if(market){
  // Produce counter beside the waiting area, facing the arriving player.
  for(const cx of marketStalls){
   b(cx,.47,.15,.89,.84,.72,'#795d50',1);b(cx,.94,.14,.93,.10,.78,birch,1);
   for(let j=0;j<3;j++)b(cx,.22+j*.22,.53,.78,.12,.07,'#9b775a',1);
   for(let i=0;i<4;i++)for(let k=0;k<3;k++){
    const xx=cx-.30+i*.19,zz=-.09+k*.20;
    b(xx,1.08+(i+k)%2*.033,zz,.146,.145,.15,cx<-3.4?'#b87051':'#899760',2);
    b(xx,1.16+(i+k)%2*.033,zz,.058,.035,.056,'#64755a');
   }
  }
  for(const cx of [-4.35,-2.44])b(cx,1.51,-.18,.09,2.91,.09,ink);
  for(let i=0;i<10;i++){const cx=-4.41+i*.229;b(cx,2.92,.16,.232,.10,1.33,i%2?'#af7868':'#c9ac88',2);b(cx,2.78,.79,.232,.24,.09,i%2?'#975c50':'#b6987b',2);}
 }else{
  for(const dx of [-3.78,3.47]){
   for(let i=0;i<2;i++){const xx=dx+i*.44;b(xx,.21,3.05,.28,.42,.27,ink);b(xx,.45,3.05,.38,.105,.36,brass);}
   for(let i=0;i<5;i++)b(dx+.22,.11+i*.044,2.62,.62-i*.045,.039,.29, i%2?'#a18666':'#806e5a',1);
  }
  // Timber and steel threshold on the surveyed +0.25 m quay apron.
  for(let row=0;row<13;row++)for(let col=0;col<4;col++){
   const x=-3.8+col*1.46,z=-3.8+row*.36;
   b(x,.013,z,1.45,.025,.35,(row+col)%3?'#758580':'#697e7f',6);
  }
  for(const x of [-4.52,1.36])for(let k=0;k<13;k++)b(x,.035,-3.8+k*.36,.08,.025,.29,k%3?'#b19a71':'#56696c');
  const lx=-2.26;b(lx,.98,.34,.096,1.96,.11,ink);b(lx,1.37,.34,.80,.25,.16,'#a66f52');
  for(const xx of [-.31,.31])b(lx+xx,1.43,.34,.20,.42,.16,'#cf895f');
  for(const yy of [1.16,1.70])b(lx,yy,.34,.61,.14,.16,'#d29368');
  b(lx,1.43,.442,.43,.29,.049,ink);
 }
}
export {shelter};
export function arena(theme,b){
 const gym=['school','dojo','lab'].includes(theme),r=theme==='sky'?15:10;
 // Segmented edge markers are outside the fighting lane.
 for(const side of [-1,1])for(let i=-r+1;i<r;i+=2){
  b(i,.030,side*(r-.30),.54,.025,.13,gym?'#bda387':'#ab9071');
  if(!gym)b(side*(r-.28),.035,i,.15,.036,.36,'#7c9691');
 }
 if(theme==='sky'){
  for(const x of [-14,14])for(const z of [-12,-6,0,6,12]){
   b(x,.22,z,.60,.44,.70,ink);b(x,.59,z,.31,.3,.35,'#95849b');b(x,.80,z,.17,.15,.21,'#cb91ae',5);
  }return;
 }
 for(const side of [-1,1]){
  for(const i of [-8,-4,0,4,8]){
   const z=side*11.86;
   if(gym){for(let k=0;k<4;k++)b(i,1.54+k*.24,z,2.70,.09,.105,birch,1);
    for(const dx of [-1.23,1.23])b(i+dx,1.96,z+side*.061,.13,1.24,.10,ink);
   }else{
    for(const dx of [-.72,.72])b(i+dx,1.15,z,.097,1.77,.073,brass);
    for(let k=0;k<5;k++)b(i,.55+k*.32,z,1.61,.065,.075,'#768689');
    b(i+.37,1.51,z-side*.08,.45,.23,.085,'#ba996e');
   }
  }
  if(gym){rack(b,side*10.7,-7.5);speaker(b,side*6.4,3.8,-12.45);}
 }
 if(theme==='cargo'){
  // Capstan and its layered cable drum stay behind the combat boundary.
  for(const x of [-7,7]){
   b(x,.24,-10.55,1.77,.48,1.46,ink);for(let j=0;j<7;j++)b(x,.60+j*.114,-10.55,j%2?1.16:1.33,.10,j%2?.96:1.13,j%2?'#90765e':'#b58a62',1);
   b(x,1.44,-10.55,1.66,.17,1.32,enamel);
  }
 }
}
