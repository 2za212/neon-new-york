import './home-opening.css';

const wakeSeconds=3.4;
const thoughts=[
 {until:3.1,text:'今天轮到我了……护腕可别落家里。'},
 {until:6.6,text:'得去七街中学了。周老师说在体育馆集合。'}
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
    <h1 id="home-world-title">昨夜</h1>
    <p>灵气刚复苏那会儿，引气台还只在新闻里见过。如今学校体育馆里就有一座。</p>
    <p>昨夜，多年后的我送回了诸天万界系统。我翻到战录末页，那个败下阵来的仙帝，长着我的脸。</p>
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
