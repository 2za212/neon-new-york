import {expect,it} from 'vitest';
import {createArenaUI,spiritCue} from '../legacy/enemy-system/arena-ui.js';
import {createStatusSet} from '../legacy/enemy-system/status.js';
import {testDocument} from './native-session-fixture.js';

function hud(){
  const {document}=testDocument();
  const arts=['form-1','form-2','rift','thunder'].map(art=>({dataset:{art}}));
  document.querySelectorAll=()=>arts;
  const ui=createArenaUI({document,definitions:[]});
  const draw=(boss,extra={})=>{
    ui.setCaveBattle({phase:'boss',hp:90,island:true,position:{x:0,z:0},energy:60,followWindow:.38,
      boss:{phase:'active',maxHP:300,hp:180,orbs:[],fires:[],...boss},...extra});
    const panel=document.body.children.find(n=>n.dataset.spirit==='true');
    return {cue:panel.children[3].textContent,waypoint:panel.children[4].textContent};
  };
  return {draw,buttons:arts.map(a=>a.dataset)};
}

it('keeps the active cast distinct from the next accepted input, even after a mark',()=>{
  const {draw,buttons}=hud();
  const mark={comboMark:{kind:'water',remaining:1.7}};
  const cast={rapier:true,role:'rapier-skill-1',recoveryLeft:.5};
  draw(mark,cast);
  expect(buttons[0].state).toBe('cast');
  expect(buttons[1].state).toBe('');
  draw(mark,{...cast,recoveryLeft:.34});
  expect(buttons[1].state).toBe('link');
  draw(mark,{...cast,recoveryLeft:.22,queuedArt:'form-2'});
  expect(buttons[1].state).toBe('queued');
  draw({...mark,bloodTide:{countered:true,returnImpactAge:0}},{rapier:true});
  expect(buttons.some(b=>b.state==='link')).toBe(false);
});

it('shows a positive shared lightning cooldown, then the cost and the actual near target',()=>{
  const {draw,buttons}=hud();
  draw({},{cooldown:.01});
  expect(buttons[1].caption).toBe('0.1s');
  expect(buttons[3].caption).toBe('0.1s');
  expect(buttons[2].state).toBe('wait');
  draw({},{energy:10,near:true});
  expect(buttons[1].caption).toContain('20');
  expect(buttons[2].state).toBe('');
  draw({},{rapier:true,energy:10});
  expect(buttons[1].state).toBe('');
});

it('shows travel and time together and stops steering after acquiring the next spark',()=>{
  const {draw,buttons}=hud();
  const spark={x:0,z:-8,stage:'ground'};
  const clasp={stage:'closing',total:2,sparks:[{stage:'hit'},spark],progress:.86};
  const state={clasp,duration:10,elapsed:8.76};
  const first=draw(state);
  expect(first.waypoint).toContain('↑');
  expect(first.waypoint).toContain('1.3 秒');
  clasp.linkTarget=spark;
  expect(draw(state).cue).toContain('引燃下一颗');
  expect(buttons[0].state).toBe('link');
  const queued=draw(state,{queuedArt:'form-1'});
  expect(queued.cue).not.toContain('引燃下一颗');
  expect(queued.waypoint).not.toContain('↑');
  const sending=draw(state,{role:'rapier-skill-1',recoveryLeft:.28});
  expect(sending.cue).toContain('引火入阵');
  expect(draw(state).cue).toContain('引燃下一颗');
});

it('keeps short openings and the bound wrist accurate to a tenth from the first frame',()=>{
  const {draw}=hud();
  const wrist={stage:'bound',near:true,duration:3.25,age:0};
  expect(draw({wrist}).waypoint).toContain('3.3 秒');
  expect(draw({opening:{remaining:3.01}}).waypoint).toContain('3.1 秒');
  expect(draw({wrist:{...wrist,age:3.25}}).waypoint).not.toContain('秒');
});

it('only calls a vault in the predicted crossing window',()=>{
  const cue=(vaultCue,touch=false)=>spiritCue({wrist:{stage:'sweep'}},{vaultCue},[],touch);
  expect(cue('clear')).not.toContain('起跳');
  expect(cue('over')).not.toContain('起跳');
  expect(cue('brace')).toContain('提防低扫');
  expect(cue('jump')).toContain('空格起跳');
  expect(cue('jump',true)).not.toContain('空格');
});

it('identifies the actual retinue hit on defeat even while the palms are closing',()=>{
  const {document}=testDocument();
  const ui=createArenaUI({document,definitions:[]});
  const causes={ClawPounce:'扑击',AcidSpit:'喷吐',BurstShot:'三连射',StunBaton:'电击',
    AcidPool:'酸池',Bleeding:'流血',Corrosion:'腐蚀',clasp:'火种'};
  for(const [defeatSkill,label] of Object.entries(causes)){
    ui.setCaveBattle({phase:'boss',island:true,hp:0,energy:40,boss:{clasp:{stage:'closing'}},defeatSkill});
    const result=document.body.children.find(n=>n.dataset.result==='lost');
    expect(result.children[3].textContent).toContain(label);
  }
});

it('reports independent status IDs without changing tick damage or the source object',()=>{
  const effects=createStatusSet(),source={x:2,z:1},ticks=[];
  effects.add('Bleeding',.25,1,2,source);
  effects.add('Corrosion',1,1,3,source);
  effects.add('Slow',1,.5);
  effects.tick(.5,(amount,from,id)=>{
    expect(from).toBe(source);
    ticks.push([amount,id]);
  });
  expect(ticks).toEqual([[.5,'Bleeding'],[1.5,'Corrosion']]);
});
