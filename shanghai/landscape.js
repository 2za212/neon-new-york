import './landscape.css';

export const SCREEN_ASPECT=1920/1080;

export function mountLandscape(){
  const shell=document.getElementById('app-shell'),ui=document.getElementById('game-ui');
  const resize=()=>{
    const width=shell.getBoundingClientRect().width;
    if(!width)return;
    // Keep touch controls legible on small landscape displays and scale the full HUD on larger ones.
    const logicalWidth=Math.max(720,Math.min(1920,width));
    ui.style.width=logicalWidth+'px';
    ui.style.height=logicalWidth/SCREEN_ASPECT+'px';
    ui.style.transform='scale('+width/logicalWidth+')';
  };
  const observer=new ResizeObserver(resize);
  resize();observer.observe(shell);window.addEventListener('resize',resize);
  return ()=>{observer.disconnect();window.removeEventListener('resize',resize);for(const key of ['width','height','transform'])ui.style.removeProperty(key);};
}
