import * as T from 'three';
import {createAttackTelegraph} from './attack-telegraph.js';

const damageNumbersByScene=new WeakMap();
const maxVisibleNumbers=5,numberLifetime=.68;

export function createEnemyReadout(scene,name,height,{crowd=false}={}){
  const root=new T.Group();root.name=name+' · 预警与状态';scene.add(root);
  const warning=createAttackTelegraph(root);
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=80;
  const context=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
  const label=new T.Sprite(new T.SpriteMaterial({map:texture,depthWrite:false}));
  label.scale.set(crowd ? .72 : 2.4,crowd ? .075 : .5,1);root.add(label);
  if(!damageNumbersByScene.has(scene))damageNumbersByScene.set(scene,new Set());
  const activeNumbers=damageNumbersByScene.get(scene);
  let damageCanvas,damageContext,number,remaining=0,amountShown=0,anchorY=0,pinToHit=false,disposed=false;
  function hideNumber(){
    remaining=0;activeNumbers.delete(hideNumber);
    if(number)number.visible=false;
  }
  function hit({amount,kind,killed=false,armored=false}){
    if(disposed||!Number.isFinite(amount)||amount<=0)return;
    if(!number){
      damageCanvas=document.createElement('canvas');damageCanvas.width=192;damageCanvas.height=72;
      damageContext=damageCanvas.getContext('2d');
      const map=new T.CanvasTexture(damageCanvas);map.colorSpace=T.SRGBColorSpace;
      number=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,toneMapped:false}));
      number.name='Damage number';root.add(number);
    }
    // A rapid succession of pellets or slices uses one rolling total above this enemy.
    amountShown=remaining>numberLifetime-.32?amountShown+amount:amount;
    remaining=numberLifetime;pinToHit=true;
    activeNumbers.delete(hideNumber);
    if(activeNumbers.size>=maxVisibleNumbers)activeNumbers.values().next().value();
    activeNumbers.add(hideNumber);
    const rounded=Math.round(amountShown*10)/10;
    const value=rounded===0?'−<0.1':'−'+rounded;
    damageContext.clearRect(0,0,192,72);
    damageContext.font='bold 48px system-ui';damageContext.textAlign='center';damageContext.textBaseline='middle';
    damageContext.lineWidth=6;damageContext.strokeStyle='#102129';damageContext.lineJoin='round';
    damageContext.strokeText(value,96,38);
    damageContext.fillStyle=armored?'#ffc57d':kind==='magic'?'#adf3f0':'#fff2d8';
    damageContext.fillText(value,96,38);number.material.map.needsUpdate=true;
    const size=killed ? .40 : .32;number.scale.set(size*192/72,size,1);
    number.material.opacity=1;number.visible=true;
  }
  let lastLabel='';
  function update(state,dt=0,showWarnings=true){
    const p=state.position;label.position.set(p.x,p.y+height+(crowd ? .18 : .6),p.z);
    if(remaining>0){
      remaining=Math.max(0,remaining-dt);
      if(pinToHit){
        number.position.copy(label.position);anchorY=label.position.y+(crowd ? .23 : .36);pinToHit=false;
      }
      number.position.y=anchorY+.38*(1-remaining/numberLifetime);
      number.material.opacity=Math.min(1,remaining/.18);
      if(!remaining)hideNumber();
    }
    label.visible=state.hp>0&&(!crowd||state.hp<state.maxHP);
    const text=name+'  '+Math.ceil(state.hp)+' / '+state.maxHP;
    if(text!==lastLabel){
      context.clearRect(0,0,384,80);context.fillStyle='#152933e8';context.fillRect(0,0,384,80);
      if(!crowd){context.font='25px system-ui';context.textAlign='center';context.fillStyle='#f1eee3';context.fillText(text,192,33);}
      const y=crowd?16:52,h=crowd?48:10;
      context.fillStyle='#4b6470';context.fillRect(16,y,352,h);context.fillStyle='#df967c';context.fillRect(16,y,352*state.hp/state.maxHP,h);
      texture.needsUpdate=true;lastLabel=text;
    }
    warning.update(state,showWarnings);
  }
  return {update,hit,dispose(){
    if(disposed)return;disposed=true;hideNumber();
    root.removeFromParent();warning.dispose();texture.dispose();label.material.dispose();
    number?.material.map.dispose();number?.material.dispose();
  }};
}

export {createArenaZones} from './field-surfaces.js';
