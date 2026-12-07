import './home-opening.css';

const wakeSeconds=3.4;
const thoughts=[
 {until:3.1,text:'……已经天亮了。得去七街中学找周老师。'},
 {until:6.6,text:'今天轮到我做觉醒测试。护腕带上，别迟到。'}
];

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

export function createHomeOpening(ui,canvas) {
 const overlay=document.createElement('div');
 overlay.className='home-opening';
 overlay.hidden=true;
 overlay.innerHTML=`
  <svg class="home-lids" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">
   <path></path><path></path>
  </svg>
  <p class="home-thought" aria-live="polite" hidden></p>
  <section class="home-world" role="dialog" aria-modal="true" aria-labelledby="home-world-title" hidden>
   <div class="home-world-card">
    <h1 id="home-world-title">灵气复苏后的上海</h1>
    <p>地球刚进入灵气复苏期，已有少数人自发觉醒。七街中学正在试行面向普通学生的觉醒测试。</p>
    <p>未来的你已成仙帝，却在最终决战中落败。昨夜，他把记录着那场败战的诸天万界系统带回给你。从第一次引气开始，走出另一条修行路。</p>
    <button type="button">起身</button>
   </div>
  </section>`;
 ui.append(overlay);
 const lids=overlay.querySelector('.home-lids');
 const [upper,lower]=lids.querySelectorAll('path');
 const thought=overlay.querySelector('.home-thought');
 const world=overlay.querySelector('.home-world');
 const rise=world.querySelector('button');
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 let phase=null,age=0;

 function drawLids(left,right) {
  upper.setAttribute('d',lidContour(left,right,63,-78,-20));
  lower.setAttribute('d',lidContour(left,right,54,61,120));
 }

 function change(next) {
  phase=next;
  age=0;
  if(next)ui.dataset.opening=next;
  else delete ui.dataset.opening;
  overlay.hidden=!next||next==='leave';
  lids.toggleAttribute('hidden',next!=='wake');
  thought.hidden=next!=='thought';
  world.hidden=next!=='world';
  if(next==='wake'){
   drawLids(0,0);
   lids.style.opacity='1';
  }else canvas.style.removeProperty('filter');
  if(next==='thought')thought.textContent=thoughts[0].text;
  if(next==='world')rise.focus({preventScroll:true});
  if(next==='leave')rise.blur();
 }

 function confirm() {
  if(phase==='world')change('leave');
 }
 rise.onclick=confirm;

 function tick(dt) {
  age+=dt;
  if(phase==='wake'){
   const reduced=reducedMotion.matches;
   if(reduced)lids.style.opacity=String(1-smooth(age,.10,.48));
   else{
    drawLids(lidOpening(age),lidOpening(age-.075));
    const defocus=1-smooth(age,wakeSeconds*.66,wakeSeconds*.98);
    canvas.style.filter=`blur(${(1.3*defocus).toFixed(3)}vmin) brightness(${(1-.19*defocus).toFixed(3)})`;
   }
   if(age>=(reduced?.52:wakeSeconds))change('thought');
  }else if(phase==='thought'){
   const line=thoughts.find(cue=>age<cue.until);
   if(!line)change('world');
   else if(thought.textContent!==line.text)thought.textContent=line.text;
  }
 }

 return {get phase(){return phase;},start:()=>change('wake'),atDoor:()=>change('leave'),tick,confirm,finish:()=>change(null)};
}
