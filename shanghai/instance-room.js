// A new set of native scene entities is owned by each visit.
export function createInstanceRoom(theme, box) {
 const school = ['school','dojo','lab'].includes(theme);
 const deck = theme === 'sky';
 const radius = deck ? 15 : 10;
 const accent = ({school:'#e4bf83',dojo:'#c58e68',lab:'#88c9cd',cargo:'#e3ad64',island:'#6dc9b8',station:'#e8ab63',viaduct:'#91cdc9',clinic:'#9fe4bc',tower:'#bb9bdf',sky:'#dc83c1',facility:'#92afa1',core:'#b198b5'})[theme];
 const metal = '#324552', floor = school ? '#736159' : '#46555c';
 box(0,-.25,0,2*radius+12,.5,2*radius+12,floor);
 for (let n=-radius;n<=radius;n+=2) {
   box(n,.008,0,.025,.016,2*radius,metal);
   box(0,.009,n,2*radius,.016,.025,metal);
 }
 for(const side of [-1,1]){
   box(side*radius,.025,0,.09,.04,radius*2,accent,true);
   box(0,.025,side*radius,radius*2,.04,.09,accent,true);
 }
 if(deck)return;
 for(const side of [-1,1]){
   const z=side*13;
   box(0,2.9,z,28,5.8,.5,metal);
   box(0,4.8,z-side*.32,27,.16,.16,accent,true);
   for(let i=-12;i<=12;i+=4){
     box(i,2.7,z-side*.45,.35,5.4,.6,'#576a73');
     if(school){
       box(i+1.3,2.75,z-side*.35,1.9,2,.14,'#849b9a');
       box(i+1.3,.48,z-side*1.2,2.5,.22,1,'#94775b');
     }else if(theme==='cargo'||theme==='viaduct'){
       for(let k=0;k<2;k++)box(i+1.25,k*.88+.44,z-side*1.15,2.15,.84,1.6,k?'#727f85':'#8d705a');
       box(i+1.25,1,z-side*1.99,.14,1.5,.08,accent);
     }else if(theme==='island'||theme==='tower'){
       for(let k=0;k<4;k++)box(i+.9,.4+k*.62,z-side*1.2,1.65-.31*k,.75,1.5-.28*k,k===3?accent:'#5b6578',k===3);
     }else{
       box(i+1.3,1.35,z-side*.85,2.2,2.7,.8,theme==='clinic'?'#839d95':'#556674');
       box(i+1.3,1.9,z-side*1.3,1.4,.45,.12,accent,true);
       for(let k=0;k<4;k++)box(i+1.3,.45+k*.17,z-side*1.3,1.7,.08,.12,metal);
     }
   }
   box(side*13,1.2,0,.5,2.4,26,metal);
 }
 if(school){
   for(const side of [-1,1]){
     for(let row=0;row<3;row++)box(side*(10.7+row*.85),.24+row*.24,0,.9,.48+row*.48,20,'#866e5e');
     for(const z of [-8,-4,0,4,8]){
       box(side*12.6,3.3,z,.45,6.6,.45,metal);
       box(side*11.7,5.9,z,2.2,.28,.34,'#747f82');
       box(side*11.1,5.66,z,.9,.12,.46,'#fff1c4',true);
     }
   }
   for(const z of [-6,6])box(0,.024,z,7,.035,.09,'#ded2b7');
   box(0,3.5,-12.48,4.6,1.35,.16,'#252d37');
   for(const x of [-1.3,1.3])box(x,3.5,-12.35,.58,.36,.06,accent,true);
 }else if(theme==='cargo'){
   for(const x of [-10,10])for(const z of [-13,-10]){
     box(x,3.8,z,.52,7.6,.62,'#8d7255');
     for(let i=0;i<3;i++)box(x,.5+i*.48,z,.55,.21,.65,'#c49a5c');
   }
   for(const z of [-13,-10])box(0,7.4,z,21,.64,.6,'#876e53');
   box(-4,7.45,-11.5,.65,.55,4.2,'#607784');
   box(-4,6.9,-10,1.55,.9,1.5,'#ae8958');
   for(const x of [-4.5,-3.5])box(x,4.9,-10,.07,3.5,.07,metal);
   box(-4,3.17,-10,2.2,.28,.48,'#c39155');
 }else if(theme==='viaduct'){
   for(const x of [-11,11])for(const z of [-9,-3,3,9]){
     box(x,3.4,z,.55,6.8,.65,metal);
     box(x,6.55,z,3.7,.32,1.1,'#748791');
     box(x,6.32,z,2.8,.12,.45,accent,true);
   }
 }else if(theme==='clinic'){
   for(const side of [-1,1]){
     box(side*6,3.65,-12.45,.4,1.45,.15,accent,true);
     box(side*6,3.65,-12.45,1.45,.4,.17,accent,true);
     for(const z of [-6,0,6]){
       box(side*11.2,.64,z,1.1,1.2,2.5,metal);
       box(side*11.2,1.31,z,1.24,.18,2.65,'#b4c2b1');
     }
   }
 }else if(theme==='station'){
   for(const x of [-10.7,10.7])for(const z of [-8,-2,4,9]){
     box(x,1.3,z,1.9,2.6,2,metal);
     for(let k=0;k<6;k++)box(x,2.82+k*.25,z,k%2?.42:.85,.23,k%2?.42:.85,'#a6b2ad');
   }
 }else{
   for(const side of [-1,1])for(let k=0;k<5;k++){
     const z=-9+k*4.5,x=side*(10.7+(k%2)*.7);
     for(let j=0;j<4;j++)box(x,.4+j*.76,z,1.5-j*.23,.8,1.7-j*.28,j===3?accent:'#667183',j===3);
   }
 }
}
