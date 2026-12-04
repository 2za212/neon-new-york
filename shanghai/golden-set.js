// Metres. Props stay outside the 18 x 18 metre combat floor.
export function goldenSet(area,b,box,board){
 if(!['station','viaduct','clinic','tower'].includes(area))return;
 const B=(x,y,z,w,h,d,c,lit=false)=>box(b,x,y,z,w,h,d,c,lit);
 const steel='#405766',edge='#9aa8a2',wall=area==='clinic'?'#7b9390':area==='station'?'#617582':'#536b79';
 const signal=area==='clinic'?'#8ed4c1':area==='station'?'#efbd82':area==='tower'?'#c4a5d5':'#8dcbd2';
 function slats(x,y,z,w,h){B(x,y,z,w,h,.12,steel);for(let k=0;k<7;k++)B(x,y-h*.42+k*h*.14,z+.09,w*.9,.065,.13,edge);}
 function cabinet(x,z,large=false){const h=large?2.7:1.65;B(x,h/2,z,1.3,h,.85,wall);B(x,h-.21,z,1.46,.14,1.0,edge);slats(x,h*.4,z+.47,1.1,h*.40);B(x,h*.76,z+.47,.64,.26,.08,signal,true);for(let i=0;i<3;i++)B(x-.28+i*.28,h*.63,z+.5,.10,.09,.06,i?'#263e4b':signal,i===0);}
 function house(x,z,w,sign,sub){
  B(x,1.9,z,w,3.8,3.5,wall);B(x,3.88,z,w+.35,.24,3.8,edge);
  B(x,1.35,z+1.80,1.1,2.7,.14,steel);B(x+.3,1.3,z+1.9,.07,.22,.10,edge);
  for(const side of [-1,1]){B(x+side*w*.31,2.05,z+1.8,w*.23,1.55,.17,steel);B(x+side*w*.31,2.05,z+1.91,w*.20,1.29,.07,side<0?signal:'#486975',side<0);B(x+side*w*.31,2.05,z+1.96,.075,1.4,.07,edge);B(x+side*w*.31,1.31,z+1.93,w*.25,.12,.45,edge);}
  for(const xx of [-w*.39,w*.39]){B(x+xx,4.27,z+.4,1.2,.58,.8,steel);slats(x+xx,4.28,z+.85,1,.46);}
  board(b,x,3.16,z+1.87,sign,sub);
 }
 if(area==='station'){
  house(0,-14,11,'滨江变电站','灵能回收 / 配电监护');
  for(const side of [-1,1]){cabinet(side*10.3,-5,true);cabinet(side*10.3,0,true);for(let k=0;k<4;k++)B(side*10.3,3.0+k*.14,-5,.62-k*.10,.10,.62-k*.10,'#a8b9ad');B(side*10.3,3.67,-2.5,.14,.13,5.2,'#b18b69');B(side*10.3,1.8,4,.8,3.6,.7,steel);B(side*10.3,3.7,4,1.5,.2,1.2,edge);}
  for(let k=0;k<7;k++)B(-9+k*3,4.1,-11.8,.15,.8,.16,steel);B(0,4.5,-11.8,19,.14,.22,steel);
 }else if(area==='clinic'){
  house(0,-14,13,'滨江诊疗站','夜间急救 / 隔离通道');
  for(const x of [-10.1,10.1]){B(x,.55,0,1.2,1.1,2.8,steel);B(x,1.17,0,1.15,.13,2.7,'#b3bdb0');B(x,1.32,-.9,.85,.19,.55,'#859db0');cabinet(x,-6);B(x,2.4,5,.09,4.8,.09,edge);B(x,4.66,5,1,.12,.6,signal,true);}
  B(5,4.15,-12.2,.30,1.0,.18,signal,true);B(5,4.15,-12.2,1,.30,.2,signal,true);
 }else if(area==='viaduct'){
  house(-3,-14,10,'高架巡防站','接驳专线 / 夜班巡检');
  for(const x of [-10.5,10.5]){B(x,2.35,0,.32,4.7,.32,steel);B(x,4.80,0,.56,.25,23,wall);for(let z=-10;z<11;z+=4)B(x,4.62,z,.9,.10,1.1,signal,true);B(x,-4.1,-7,1.4,8.2,1.4,steel);B(x,-4.1,7,1.4,8.2,1.4,steel);}
  B(0,4.82,-9,21,.26,.38,steel);B(0,4.82,9,21,.26,.38,steel);cabinet(10.4,-5);
 }else{
  for(const side of [-1,1]){const x=side*10.5;B(x,2.6,-9,.7,5.2,.8,steel);for(let k=0;k<4;k++)B(x-side*k*.6,5.2+k*.35,-9,1.2,.36,.9,wall);B(x,1.6,5,1.25,3.2,1.3,wall);for(let k=0;k<4;k++)B(x,1.2+k*.35,5.69,.8,.10,.08,signal,true);}
  B(0,6.42,-9,17,.28,.9,steel);board(b,0,5.35,-8.5,'塔下灵脉','监护警戒 / 结丹调查');
  for(const x of [-7,7])cabinet(x,-11.3);
 }
 // Raised utility beds and inspection plates give the floor a physical edge.
 for(const x of [-10.2,10.2])for(const z of [7,10]){B(x,.13,z,1.5,.26,1.2,steel);for(let i=0;i<5;i++)B(x-.54+i*.27,.29,z,.12,.07,1.0,edge);}
}
