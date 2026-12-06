import {describe,expect,it} from 'vitest';
import {FIELD_SITES} from '../city-cultivation.js';
import {encounterScene} from '../encounter-scenes.js';
import {EXPEDITIONS} from '../golden-route.js';

describe('遭遇现场文案',()=>{
  it('正式站点、两条传承、旧路线与练习靶都有独立的开场和收场',()=>{
    const ids = new Set([...Object.keys(FIELD_SITES), ...Object.keys(EXPEDITIONS), 'training']);
    const actions = new Set();
    for (const id of ids) {
      const scene = encounterScene(id);
      expect(scene,id).toBeTruthy();
      for (const field of ['title','brief','action','won','lost']) {
        expect(scene[field],id+' '+field).toMatch(/\S/);
      }
      expect(scene.brief.match(/[。！？]/g)?.length,id).toBeLessThanOrEqual(2);
      expect(scene.action,id).not.toMatch(/进入副本|开始战斗/);
      actions.add(scene.action);
    }
    expect(actions.size).toBe(ids.size);
  });

  it('货场说明东门有人待撤和侧门接人的选择，撤回后仍能接人',()=>{
    const field = encounterScene('field');
    expect(field.title).toContain('东侧卸货门');
    expect(field.brief).toContain('亲自去开侧门接人');
    expect(field.action).toContain('掩护撤离');
    expect(field.won).toContain('最后一名装卸工跨出了东门');
    expect(field.lost).toContain('侧门接人');
    expect(encounterScene('duel').brief).toContain('直接找她领签');
  });

  it('只有核心守兽的雇佣选择改变处境和分账，失利时不提前付费',()=>{
    expect(encounterScene('boss').brief).toContain('独领 400');
    const partner = encounterScene('boss',true);
    expect(partner.action).toContain('陈岑');
    expect(partner.brief).toContain('你得另外 200 和灵核');
    expect(partner.lost).toContain('取到核心再结');
    expect(encounterScene('g-sunken').action).toContain('陈岑');
    expect(encounterScene('field',true)).toEqual(encounterScene('field'));
  });

  it('清除采样点后仍需动手采样，东港守护后仍需交记录',()=>{
    expect(encounterScene('island-a').won).toContain('可以采集');
    expect(encounterScene('facility-a').won).toContain('取样');
    expect(encounterScene('facility-b').won).toContain('可以接样');
    expect(encounterScene('g-release').won).toContain('可以交回仓街');
    expect(encounterScene('training').lost).toContain('可以重新开靶');
  });

  it('未知或已清空的遭遇编号没有现场事件',()=>{
    for (const id of [null,undefined,'toString','unknown']) expect(encounterScene(id)).toBeNull();
  });
});
