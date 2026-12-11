const vital=(cls,label)=>`<div class="vital ${cls}"><span>${label}</span><div class="track"><i></i></div><b></b></div>`;
export function statusMarkup(portrait,profile=true){
  return `<header class="journey-status" aria-label="角色状态">
    <${profile?'button type="button" data-action="profile" aria-label="人物属性"':'div'} class="realm-seal"><img ${portrait?`src="${portrait}"`:''} alt=""></${profile?'button':'div'}>
    <div class="status-core"><small class="day"></small><h2 class="stage"></h2>
    ${vital('hp','气血')}${vital('mp','灵力')}${profile?vital('xp','修为'):''}</div></header>`;
}
