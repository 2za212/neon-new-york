import {slotKeys} from './loadout.js';

export function createArtLoadoutUI({loadout,inputs,canvas,enabled,canOpen,isPaused,setPaused,document:injectedDocument}) {
  const doc=injectedDocument??canvas.ownerDocument;
  const bar=doc.querySelector('#art-bar'),dialog=doc.querySelector('#art-dialog');
  const menuOpen=doc.createElement('button');
  menuOpen.type='button';
  menuOpen.id='art-menu-open';
  menuOpen.textContent='功法背包 · B';
  menuOpen.setAttribute('aria-haspopup','dialog');
  menuOpen.setAttribute('aria-controls',dialog.id);
  doc.querySelector('#resume').after(menuOpen);
  menuOpen.hidden=!enabled;
  bar.hidden=!enabled;

  const picker=dialog.querySelector('.art-picker'),list=dialog.querySelector('.art-list');
  const feedback=dialog.querySelector('.art-status'),clear=dialog.querySelector('[data-art-clear]');
  let selected=0,wasPaused=false;
  const pickButtons=[],entries=[],cleanup=[];let disposed=false;
  const listen=(node,type,handler)=>{node.addEventListener(type,handler);cleanup.push(()=>node.removeEventListener(type,handler));};
  function buttonIn(container,handler) {
    const node=doc.createElement('button');
    node.type='button';
    node.addEventListener('click',handler);
    container.append(node);
    return node;
  }
  function labeledButton(button) {
    const label=doc.createElement('small'),name=doc.createElement('strong');
    button.append(label,name);
    return {button,label,name};
  }
  for(const [index,key] of slotKeys.entries()){
    const cast=doc.createElement('button');
    cast.type='button';cast.className='orb is-ready';cast.dataset.code='Digit'+(index+1);
    bar.querySelector('[data-art-slots]').append(cast);
    inputs.bindArtSlot(cast,index);
    const choose=buttonIn(picker,()=>{
      selected=index;
      feedback.textContent='';
      refresh();
    });
    const entry=labeledButton(choose);
    entry.label.textContent=key;
    pickButtons.push(entry);
  }
  for(const skill of loadout.catalogue.values()){
    const button=buttonIn(list,()=>{
      if(!loadout.assign(selected,skill.id))return;
      feedback.textContent='栏位 '+(selected+1)+' 已装备'+loadout.title(skill);
    });
    const item=labeledButton(button);
    const detail=doc.createElement('span');
    detail.textContent=skill.detail;
    button.append(detail);
    entries.push({...item,skill});
  }
  function refresh(){
    const slots=loadout.slots;
    doc.querySelector('#art-count').textContent=(loadout.weapon==='rapier'?'持剑':'徒手')+'　·　已携带 '+slots.filter(Boolean).length+' / 4';
    for(const [i,{button,name}] of pickButtons.entries()){
      name.textContent=loadout.title(loadout.skillAt(i));
      button.setAttribute('aria-pressed',String(i===selected));
    }
    for(const {button,label,name,skill} of entries){
      const slot=slots.indexOf(skill.id);
      name.textContent=loadout.title(skill);
      label.textContent=slot>=0?'栏位 '+(slot+1):skill.form?'武器招式':skill.hold?'可长按瞄准':'点按施放';
      button.dataset.equipped=String(slot>=0);
      button.setAttribute('aria-pressed',String(slot===selected));
    }
    clear.disabled=!slots[selected];
  }
  const unsubscribe=loadout.subscribe(refresh);
  refresh();

  function open(){
    if(!enabled||dialog.open||!canOpen())return;
    wasPaused=isPaused();
    setPaused(true);
    feedback.textContent='';
    refresh();
    dialog.showModal();
    pickButtons[selected].button.focus({preventScroll:true});
  }
  function close(){
    if(!dialog.open)return;
    dialog.close();
    setPaused(wasPaused);
    if(wasPaused)menuOpen.focus({preventScroll:true});
  }
  listen(clear,'click',()=>{
    if(loadout.assign(selected,null))feedback.textContent='栏位 '+(selected+1)+' 已卸下';
  });
  listen(dialog.querySelector('[data-art-close]'),'click',close);
  listen(dialog,'cancel',event=>{event.preventDefault();close();});
  menuOpen.addEventListener('click',open);
  const opener=bar.querySelector('[data-art-open]');if(opener)listen(opener,'click',open);
  const onKey=event=>{
    if(disposed)return;
    if(event.isComposing||event.ctrlKey||event.metaKey||event.altKey)return;
    const toggle=event.code==='KeyB';
    if(dialog.open){
      // Gameplay input is suspended by the session. Keep unrelated shortcuts
      // and native keyboard navigation available to the focused control.
      if(!toggle&&event.key!=='Escape')return;
      event.stopImmediatePropagation();
      event.preventDefault();
      if(!event.repeat)close();
      return;
    }
    if(!toggle||event.repeat||!enabled||!doc.querySelector('#loading').hidden||
       event.target?.closest?.('input,textarea,select,[contenteditable="true"]')||!canOpen())return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open();
  };
  doc.defaultView.addEventListener('keydown',onKey,true);
  return {open,close,get opened(){return dialog.open;},dispose(){if(disposed)return;disposed=true;if(dialog.open)dialog.close();doc.defaultView.removeEventListener('keydown',onKey,true);unsubscribe?.();cleanup.splice(0).forEach(remove=>remove());menuOpen.remove();bar.querySelector('[data-art-slots]').replaceChildren();picker.replaceChildren();list.replaceChildren();}};
}
