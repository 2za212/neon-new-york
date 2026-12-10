const storageKey = 'nyc.arts.v1';
const forms = [
  {id:'form-1', sword:'水剑气', unarmed:'破冰', detail:'持剑发出三道水刃，徒手施展破冰。'},
  {id:'form-2', sword:'火剑气', unarmed:'引雷', detail:'持剑发出四道火刃，徒手施展引雷。'},
  {id:'form-3', sword:'细剑连刺', unarmed:'落火', detail:'持剑连续突刺，徒手施展落火。'},
];
const descriptions = {
  rift:'向前方敌人突进，穿过目标并斩击。', flare:'向前释放火焰，可瞄准方向。', fist:'向前方敌人突进，连续打击。', gravity:'指定落点，形成范围打击。',
  palm:'出掌推出气浪。', sword:'飞剑出鞘，往返伤敌。', thunder:'在目标区域连续落雷。',
};
export const slotKeys = ['1 / Q','2 / E','3 / R','4'];
export function slotForKey(code) {
  if (/^(?:Digit|Numpad)[1-4]$/.test(code)) return Number(code.at(-1))-1;
  return ['KeyQ','KeyE','KeyR'].indexOf(code);
}
function localStore() {
  try {return globalThis.localStorage;} catch {return null;}
}
export function createArtLoadout(mysticSkills, storage=localStore()) {
  const catalogue = new Map([
    ...forms.map((form,index)=>[form.id,{...form,form:index+1}]),
    ...mysticSkills.map(skill=>[skill.id,{...skill,detail:descriptions[skill.id]}]),
  ]);
  const defaults=['form-1','form-2','rift','thunder'].map(id=>catalogue.has(id)?id:null);
  let slots = defaults;
  try {
    const saved = JSON.parse(storage?.getItem(storageKey) ?? 'null');
    if (Array.isArray(saved) && saved.length===4) {
      slots = saved.map((id,i)=>catalogue.has(id) && saved.indexOf(id)===i ? id : null);
    }
  } catch { /* The initial loadout also works when storage is unavailable. */ }
  let weapon = null;
  const subscribers = new Set();
  function notify(){for(const listener of subscribers)listener();}
  function assign(index,id) {
    if (!Number.isInteger(index) || index<0 || index>3 || (id!==null && !catalogue.has(id))) return false;
    if (slots[index]===id) return false;
    const previous = id===null ? -1 : slots.indexOf(id);
    const next = [...slots];
    if (previous!==-1) next[previous]=next[index];
    next[index]=id;
    slots=next;
    try {storage?.setItem(storageKey,JSON.stringify(slots));} catch { /* Session play remains available. */ }
    notify();
    return true;
  }
  return {
    catalogue,assign,
    skillAt(index){return catalogue.get(slots[index]);},
    title(skill){return skill?.form ? (weapon==='rapier'?skill.sword:skill.unarmed) : skill?.title ?? '空栏';},
    setWeapon(value){
      if(weapon===value)return;
      weapon=value;
      notify();
    },
    get slots(){return [...slots];},
    get weapon(){return weapon;},
    subscribe(listener){subscribers.add(listener);return ()=>subscribers.delete(listener);},
  };
}
