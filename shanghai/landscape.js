import './landscape.css';

const DEFAULT_ASPECT=1920/1080;
export let SCREEN_ASPECT=DEFAULT_ASPECT;

export function mountLandscape(){
  const shell=document.getElementById('app-shell'),ui=document.getElementById('game-ui');
  let previousWidth=0,previousHeight=0;
  const resize=()=>{
    const {width,height}=shell.getBoundingClientRect();
    if(!width||!height||width===previousWidth&&height===previousHeight)return;
    previousWidth=width;previousHeight=height;
    SCREEN_ASPECT=width/height;
    // Use CSS pixel sizes on compact screens so tap targets stay usable.
    const logicalWidth=Math.min(1920,width);
    ui.style.width=logicalWidth+'px';
    ui.style.height=logicalWidth/SCREEN_ASPECT+'px';
    ui.style.transform='scale('+width/logicalWidth+')';
  };
  const observer=new ResizeObserver(resize);
  resize();observer.observe(shell);
  return ()=>{
    observer.disconnect();SCREEN_ASPECT=DEFAULT_ASPECT;
    for(const key of ['width','height','transform'])ui.style.removeProperty(key);
  };
}
