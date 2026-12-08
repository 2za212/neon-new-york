import {cornerHud} from './journey-hud.js';
import {mountStick} from './gamepad.js';

const combatActions = [
  ['KeyJ','J','基础攻击','blade'], ['KeyQ','Q','绝技','bolt'],
  ['KeyK','K','游身步','dash'], ['KeyR','R','震灵','star'],
  ['Digit1','1','回血','health'], ['Digit2','2','回灵','mana'],
  ['Digit3','3','道具3','mana'], ['Digit4','4','道具4','mana'], ['Digit5','5','道具5','mana']
];

export function bindControl(button, code, input, cancel = () => input(code,false)) {
  let owner = null;
  function start(id) {
    if (owner !== null) return;
    owner = id;
    button.dataset.held = '';
    input(code, true);
  }
  function finish(id, canceled = false) {
    if (owner === null || owner !== id) return;
    owner = null;
    delete button.dataset.held;
    if (canceled) cancel(code);
    else input(code, false);
  }
  button.onpointerdown = event => {
    if (event.button !== 0 || owner !== null) return;
    button.setPointerCapture(event.pointerId);
    start(event.pointerId);
  };
  button.onpointerup = event => finish(event.pointerId);
  button.onpointercancel = button.onlostpointercapture = event => finish(event.pointerId,true);
  button.onblur = () => { if (typeof owner === 'string') finish(owner,true); };
  function activationKey(event) {
    if (event.code !== 'Space' && event.code !== 'Enter') return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }
  button.onkeydown = event => { if (activationKey(event)) start(event.code); };
  button.onkeyup = event => { if (activationKey(event)) finish(event.code); };
  // Assistive technology can activate a button without sending pointer or key events.
  button.onclick = event => {
    if (event.detail === 0 && owner === null && !event.pointerType) {
      start('activate');
      finish('activate');
    }
  };
}

export function createCultivationHud(input, cancel) {
  const root = document.createElement('section');
  root.id = 'cultivation';
  root.className = 'scroll-hud';
  root.hidden = true;
  root.innerHTML = `
    ${cornerHud()}
    <section class="journey-card" aria-label="任务追踪">
      <div class="task-heading">
      <strong class="task-title-only" hidden></strong>
      <button class="task-toggle" aria-expanded="false" aria-controls="cultivation-task-detail">
        <i class="quest-mark" aria-hidden="true"></i><span><strong class="title"></strong></span><i class="caret" aria-hidden="true"></i>
      </button>
      <button type="button" class="plan-link" data-action="plan" aria-label="修行打算" hidden>打算</button>
      </div>
      <div class="shift-message" role="status" hidden></div>
      <div id="cultivation-task-detail" hidden><p></p><div class="choices"></div></div>
      <div class="track hold" hidden><i></i></div>
    </section>
    <div class="notice" role="status"></div>
    <section class="enemy" aria-label="敌人状态" hidden></section>
    <output class="rift-progress" hidden></output>
    <div class="pad" role="group" aria-label="移动摇杆"></div>
    <div class="action-wheel" role="group" aria-label="角色操作">
      <button type="button" class="orb touch-interact" aria-label="互动"><i class="glyph spark" aria-hidden="true"></i><span>互动</span><small></small></button>
      <div class="combat-dock" aria-label="招式与补给" hidden></div>
    </div>
    <div class="modal scroll" role="dialog" aria-modal="true" aria-labelledby="cultivation-dialog-title" tabindex="-1" hidden></div>
    <div class="ceremony" hidden></div>`;

  const stick = mountStick(root.querySelector('.pad'));
  const toggle = root.querySelector('.task-toggle');
  const detail = root.querySelector('#cultivation-task-detail');
  if (matchMedia('(min-width: 1000px) and (pointer:fine)').matches) {
    detail.hidden = false;
    toggle.setAttribute('aria-expanded','true');
  }
  toggle.onclick = () => {
    detail.hidden = !detail.hidden;
    toggle.setAttribute('aria-expanded',String(!detail.hidden));
  };
  bindControl(root.querySelector('.touch-interact'),'KeyE',input);

  const dock = root.querySelector('.combat-dock');
  const controls = combatActions.map(([code,key,name,icon]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'orb';
    button.dataset.code = code;
    button.setAttribute('aria-label',name);
    button.title = name+' ('+key+')';
    button.innerHTML = `<i class="glyph ${icon}" aria-hidden="true"></i><span></span><small></small>`;
    bindControl(button,code,input,cancel);
    dock.append(button);
    return {button,title:button.querySelector('span'),value:button.querySelector('small')};
  });

  function setCombat(actions) {
    dock.hidden = !actions;
    if (!actions) return;
    for (let i = 0; i < controls.length; i++) {
      const {button,title,value} = controls[i], action = actions[i];
      button.hidden = !action;
      if (!action) continue;
      if (button.getAttribute('aria-label') !== action.name) button.setAttribute('aria-label',action.name);
      setText(title,action.name);
      setText(value,action.value);
      button.classList.toggle('is-ready',action.ready);
    }
  }
  return {root,stick,setCombat};
}

export function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

export function setMeter(element, ratio) {
  const value = Math.round(Math.max(0,Math.min(1,ratio))*100)+'%';
  if (element.style.width !== value) element.style.width = value;
}
