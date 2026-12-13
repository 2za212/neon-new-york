// The residence stands in an isolated render space. Its door looks south
// across the same gray paving and low residential frontage as the street.
export function residenceDoorwayPieces(worldOffset){
 const pieces=[];
 function block(x,y,z,w,h,d,color,glow=false){
  pieces.push({kind:'box',position:[worldOffset+x,y,z],scale:[w,h,d],rotation:[0,0,0,1],color,glow});
 }

 const doorX=7.78;
 const paving='#596570',curb='#7d8184',road='#293443',frame='#334552';
 // Surveyed grade at the door is -0.08 m on the apron and -0.17 m on the lane.
 block(doorX,-.145,7.675,24,.13,4.05,paving);
 block(doorX,-.235,15.175,29,.13,11.00,road);
 block(doorX,-.079,9.72,24,.13,.23,curb);
 block(doorX,-.079,20.61,29,.13,.23,curb);
 block(doorX,-.145,23.27,29,.13,5.10,paving);
 block(doorX,-.046,6.22,1.46,.082,1.06,'#747a7e');

 const slabs='#69747c',joints='#54616b';
 for(const z of [6.74,7.62,8.52]){
  block(doorX,-.077,z,15,.006,.030,joints);
  block(doorX+1.30,-.076,z+.43,.025,.006,.83,slabs);
 }
 for(const x of [2.35,8.65,14.74]){
  block(x,-.165,14.33,1.75,.008,.074,'#797767');
 }

 // Low bays, a stone base and muted window light echo the opposite alley.
 const window='#465d6a',amber='#a68c70',clouded='#748b96';
 function front(x,z,width,height,wall,lit){
  block(x,height*.5-.08,z+1.7,width,height,3.4,wall);
  block(x,.29,z-.035,width,.72,.080,frame);
  block(x,height-.26,z-.11,width+.22,.16,.32,slabs);
  for(let i=0;i<3;i++){
   const cx=x+(i-1)*width/3;
   block(cx,1.57,z-.069,1.33,1.12,.075,frame);
   block(cx,1.57,z-.11,1.14,.92,.035,i===lit?amber:i===1?clouded:window,i===lit);
   block(cx,1.56,z-.142,.058,.93,.029,frame);
   block(cx,1.05,z-.155,1.40,.085,.21,slabs);
  }
 }
 front(2.07,21.70,6.55,5.4,'#586774',2);
 front(9.02,22.12,7.13,6.2,'#5d6975',0);
 front(16.31,21.82,7.22,5.6,'#4f606b',1);
 // Stepped side returns close the courtyard in oblique doorway views.
 block(-2.05,1.87,13.4,2.3,3.9,10.8,'#606971');
 block(-.77,.40,13.5,.27,.91,10.1,frame);
 block(18.63,1.74,14.2,1.7,3.65,10.1,'#576873');
 block(17.68,.33,14.2,.28,.81,10.1,frame);
 block(12.30,.27,21.35,2.60,.64,.72,'#565967');
 return pieces;
}

export function createResidenceHandoff(ui,canvas){
 const shade=document.createElement('div');
 shade.className='residence-handoff';
 shade.setAttribute('aria-hidden','true');
 shade.hidden=true;
 ui.append(shade);
 let frames=0,visibleAt=0,lastFrame=0,timer;
 function reset(){
  window.removeEventListener('forgeax:frame-completed',presented,true);
  clearTimeout(timer);
  shade.hidden=true;
  shade.classList.remove('reveal');
  shade.textContent='';
 }
 function reveal(){
  window.removeEventListener('forgeax:frame-completed',presented,true);
  clearTimeout(timer);
  shade.classList.add('reveal');
  timer=setTimeout(reset,120);
 }
 function presented(event){
  // The DOM can show the new HUD before the browser composites the new camera.
  const frame=event.detail;
  if(frame?.presentation!=='ready'||frame.frameId<=lastFrame)return;
  lastFrame=frame.frameId;
  if(++frames>=3&&performance.now()-visibleAt>=150)reveal();
 }
 return {
  cover(){
   reset();
   frames=0;
   lastFrame=canvas?.forgeaxFrameProgress?.submitted?.frameId??0;
   visibleAt=performance.now();
   shade.hidden=false;
   window.addEventListener('forgeax:frame-completed',presented,true);
   timer=setTimeout(()=>{shade.textContent='场景载入中';},720);
  },
  dispose:reset
 };
}
