import {expect,it,vi} from 'vitest';
import {createNativeActorLoader} from '../actors.ts';
import {createTransferredSession} from '../session.js';
import {createInputs} from '../legacy/nyc-controls.js';
import {createArtLoadout} from '../legacy/combat-skills/loadout.js';
import {nativeSourceFixture,testDocument} from './native-session-fixture.js';

vi.mock('@forgeax/engine/scene',async original=>({...await original(),
  worldDespawnScene:(world,root)=>{world.removeTree(root);return {unwrap(){}};},
}));

function keyboard(win){
  win.setTimeout=(...args)=>setTimeout(...args);
  win.clearTimeout=timer=>clearTimeout(timer);
  return (type,code='Digit1',options={})=>{
    const event=Object.assign(new Event(type,{cancelable:true}),{code,...options});
    win.dispatchEvent(event);
    return event.defaultPrevented;
  };
}

it('takes one same-frame tap after swapping arts and closing the bag, while respecting a paused opener',async()=>{
  const native=nativeSourceFixture(),{canvas,document,win}=testDocument(),key=keyboard(win);
  vi.stubGlobal('document',document);vi.stubGlobal('Image',class{});
  vi.stubGlobal('ImageData',class{constructor(data,width,height){Object.assign(this,{data,width,height});}});
  const actors=createNativeActorLoader(native.world,native.assets);
  const s=createTransferredSession({canvas,actors});
  const resume=s.host.querySelector('#resume'),bag=s.host.querySelector('#art-dialog');
  // A native dialog restores its opener on close. A plain canvas without a
  // tabindex cannot accept focus, even if focus() is called synchronously.
  resume.closest=selector=>selector.includes('button')?resume:null;
  resume.focus=()=>{document.activeElement=resume;};
  canvas.focus=()=>{if(canvas.getAttribute('tabindex')!=null)document.activeElement=canvas;};
  bag.close=()=>{bag.open=false;resume.focus();};
  const close=()=>bag.querySelector('[data-art-close]').dispatchEvent(new Event('click'));
  let otherKeys=0;
  const onKey=event=>{if(event.code==='KeyX'&&!event.defaultPrevented)otherKeys++;};
  try{
    await s.enter('practice');
    win.addEventListener('keydown',onKey);
    for(const id of ['palm','sword']){
      key('keydown','KeyB');key('keyup','KeyB');
      expect(bag.open).toBe(true);
      key('keydown','KeyX');key('keyup','KeyX');
      const index=[...s.artLoadout.catalogue.keys()].indexOf(id);
      bag.querySelector('.art-list').children[index].dispatchEvent(new Event('click'));
      expect(s.artLoadout.slots[0]).toBe(id);
      expect(key('keydown')).toBe(false);key('keyup');
      close();
      expect(key('keydown')).toBe(true);key('keyup');
      s.tick(1/60);
      expect(s.getState().combat.mystic.id).toBe(id);
      await s.retry();
    }
    expect(otherKeys).toBe(2);
    key('keydown');key('keydown','Escape',{key:'Escape'});key('keyup');
    s.tick(1/60);
    expect(s.paused).toBe(false);
    expect(s.getState().combat.mystic.id).toBeNull();
    s.setPaused(true);
    key('keydown','KeyB');key('keyup','KeyB');
    expect(bag.open).toBe(true);
    close();
    expect(s.paused).toBe(true);
    document.activeElement=document.body;
    expect(key('keydown')).toBe(false);key('keyup');
    s.setPaused(false);s.tick(1/60);
    expect(s.getState().combat.mystic.id).toBeNull();
    key('keydown');key('keyup');win.dispatchEvent(new Event('blur'));
    expect(s.paused).toBe(true);
    key('keydown','KeyX');key('keyup','KeyX');
    expect(otherKeys).toBe(3);
    s.setPaused(false);s.tick(1/60);
    expect(s.getState().combat.mystic.id).toBeNull();
  }finally{win.removeEventListener('keydown',onKey);s.dispose();actors.dispose();vi.unstubAllGlobals();}
  expect(canvas.getAttribute('tabindex')==null).toBe(true);
  expect(win.listeners.size).toBe(0);
},15000);

it('preserves a complete tap and a held aim across layout changes, but never across cancellation or blur',()=>{
  const {canvas,win,document}=testDocument(),key=keyboard(win);
  const artLoadout=createArtLoadout([{id:'sword',title:'御剑',hold:true}],null);
  artLoadout.assign(0,'sword');
  canvas.setAttribute('tabindex','0');
  vi.useFakeTimers();
  const inputs=createInputs(canvas,{hudRoot:document.body,artLoadout,combatEnabled:true});
  try{
    key('keydown');key('keyup');win.dispatchEvent(new Event('resize'));
    expect(inputs.consume().mystic).toEqual({id:'sword',aimed:false});
    expect(inputs.consume().mystic).toBeNull();
    key('keydown');vi.advanceTimersByTime(209);win.dispatchEvent(new Event('resize'));
    expect(inputs.state.skillAim).toBeNull();
    vi.advanceTimersByTime(1);expect(inputs.state.skillAim).toBe('sword');
    key('keyup');expect(inputs.consume().mystic).toEqual({id:'sword',aimed:true});
    key('keydown');vi.advanceTimersByTime(220);
    expect(inputs.cancelSkill()).toBe(true);key('keyup');
    expect(inputs.consume().mystic).toBeNull();
    key('keydown');key('keyup');win.dispatchEvent(new Event('blur'));
    expect(inputs.consume().mystic).toBeNull();
    key('keydown');document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
    key('keyup');expect(inputs.consume().mystic).toBeNull();
    document.hidden=false;
    const slot=document.createElement('button');
    inputs.bindArtSlot(slot,0);
    slot.dispatchEvent(Object.assign(new Event('pointerdown'),{button:0,pointerId:42}));
    vi.advanceTimersByTime(220);expect(inputs.state.skillAim).toBe('sword');
    slot.dispatchEvent(Object.assign(new Event('pointercancel'),{pointerId:42}));
    expect(inputs.state.skillAim).toBeNull();
    expect(inputs.consume().mystic).toBeNull();
    for(const options of [{ctrlKey:true},{altKey:true},{metaKey:true},{isComposing:true}]){
      expect(key('keydown','Digit1',options)).toBe(false);key('keyup');
    }
    document.activeElement={closest:()=>true};
    expect(key('keydown')).toBe(false);key('keyup');
    expect(inputs.consume().mystic).toBeNull();
    document.activeElement=document.body;
    artLoadout.assign(0,null);expect(key('keydown')).toBe(false);key('keyup');
  }finally{inputs.dispose();vi.useRealTimers();}
  expect(canvas.getAttribute('tabindex')).toBe('0');
});
