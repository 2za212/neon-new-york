import './home-opening.css';

const wakeSeconds=3.4;
const thoughtSeconds=3.1;

function smooth(seconds,start,end) {
 const t=Math.min(1,Math.max(0,(seconds-start)/(end-start)));
 return t*t*(3-2*t);
}

// The first peek closes again before the eyes settle on the room.
function lidOpening(seconds) {
 return .26*smooth(seconds,.14,.98)*(1-smooth(seconds,1.18,1.56))+smooth(seconds,1.72,3.19);
}

function lidContour(left,right,closed,travel,outerY) {
 const center=(left+right)*.5;
 const temple=value=>value*(.72+.28*value);
 const y=value=>(closed+travel*value).toFixed(2);
 const l=y(left),r=y(right),mid=y(center*(.67+.33*center)),lt=y(temple(left)),rt=y(temple(right));
 return `M-20 ${outerY}H220V${rt} C189 ${rt} 174 ${r} 149 ${r} S113 ${mid} 100 ${mid} S73 ${l} 51 ${l} S12 ${lt} -20 ${lt}Z`;
}

export function createHomeOpening(ui) {
 const overlay=document.createElement('div');
 overlay.className='home-opening';
 overlay.hidden=true;
 overlay.innerHTML=`
  <svg class="home-lids" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">
   <rect width="200" height="100" fill="#090a0e" opacity=".19"></rect>
   <path></path><path></path>
  </svg>
  <p class="home-thought" aria-live="polite" hidden></p>
  <button class="home-skip" type="button" hidden>跳过开场</button>
  <section class="home-world" role="dialog" aria-modal="true" aria-labelledby="home-world-title" hidden>
   <div class="tide-preamble">
    <small><i></i> 七街里　/　201 室</small>
    <h1 id="home-world-title">赛博修仙传<em>上海篇</em></h1>
    <p>子夜，黄浦江上空亮起一道金环。<br>去七街大厦的天台，寻找灵气的源头。</p>
    <button type="button" aria-label="起身探索">起身探索 <span aria-hidden="true">→</span></button>
    <footer>移动　W A S D　　·　　环视　拖动　　·　　互动　E</footer>
   </div>
  </section>`;
 ui.append(overlay);
 const lids=overlay.querySelector('.home-lids');
 const [upper,lower]=lids.querySelectorAll('path');
 const shade=lids.querySelector('rect');
 const thought=overlay.querySelector('.home-thought');
 const skip=overlay.querySelector('.home-skip');
 const world=overlay.querySelector('.home-world');
 const guide=document.createElement('aside');
 guide.className='home-guide';
 guide.hidden=true;
 guide.innerHTML='<i aria-hidden="true">↑</i><div><strong aria-live="polite"></strong><small></small></div>';
 ui.appendChild(guide);
 const arrow=guide.querySelector('i'),goal=guide.querySelector('strong');
 guide.querySelector('small').textContent=matchMedia('(pointer: coarse)').matches?'左侧摇杆移动 · 滑动转向':'WASD 移动 · 拖动转向';
 function guideExit({x,y,z},yaw,message) {
  // Pass each door before pointing at the next one, including the switchback.
  const [tx,tz,label]=x<-1.95&&z<-.49
    ?(Math.abs(x+2.73)>.43&&z<-1.38?[-2.73,-1.67,'穿过卧室门']: [-2.73,.2,'走进客厅'])
    :x<6.24?[6.65,.43,'穿过客厅，前往楼梯间']
    :x<7.19&&z>-1.33&&y>2.8?[6.65,-1.75,'沿走廊走到尽头']
    :x<7.41&&y>2.8?[7.77,-1.75,'转向下行楼梯']
    :[7.77,5.82,y>.26?'沿楼梯下楼':message.startsWith('街区载入')?message:'穿过单元门'];
  if(goal.textContent!==label)goal.textContent=label;
  arrow.style.transform='rotate('+(Math.atan2(tx-x,z-tz)+yaw)+'rad)';
 }
 const rise=world.querySelector('button');
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 let phase=null,age=0,elapsed=0,thoughtLine='';

 function drawLids(left,right) {
  upper.setAttribute('d',lidContour(left,right,63,-78,-20));
  lower.setAttribute('d',lidContour(left,right,54,61,120));
 }

 function change(next) {
  phase=next;
  age=0;
  if(next)ui.dataset.opening=next;
  else delete ui.dataset.opening;
  guide.hidden=next!=='leave';
  overlay.hidden=!next||next==='leave';
  lids.toggleAttribute('hidden',next!=='wake');
  thought.hidden=next!=='thought';
  skip.hidden=next!=='wake'&&next!=='thought';
  world.hidden=next!=='world';
  if(next==='wake'){
   drawLids(0,0);
   lids.style.opacity='1';
   shade.setAttribute('opacity','.19');
  }
  if(next==='thought')thought.textContent=thoughtLine;
  if(next==='world')rise.focus({preventScroll:true});
  if(next==='leave'){rise.blur();skip.blur();}
 }

 function confirm() {
  if(phase&&phase!=='leave')change('leave');
 }
 rise.onclick=confirm;
 skip.onclick=confirm;

 function tick(dt) {
  age+=dt;elapsed+=dt;
  if(phase==='wake'){
   const reduced=reducedMotion.matches;
   if(reduced)lids.style.opacity=String(1-smooth(age,.10,.48));
   else{
    drawLids(lidOpening(age),lidOpening(age-.075));
    const defocus=1-smooth(age,wakeSeconds*.66,wakeSeconds*.98);
    shade.setAttribute('opacity',String(.19*defocus));
   }
   if(age>=(reduced?.52:wakeSeconds))change('thought');
  }else if(phase==='thought'&&age>=thoughtSeconds){
   change('world');
  }
 }

 function start(line='窗外的光……是从江面升起来的？'){
  elapsed=0;thoughtLine=line;change('wake');
 }
 return {get phase(){return phase;},get drift(){return reducedMotion.matches?1:smooth(0,11,elapsed);},start,guideExit,atDoor:()=>change('leave'),tick,confirm,finish:()=>change(null)};
}
