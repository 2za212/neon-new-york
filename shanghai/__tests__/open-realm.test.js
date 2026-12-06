import {describe, expect, it} from 'vitest';
import {fresh} from '../cultivation-state.js';
import {CITY_RECIPES, cityRecipeAvailable, neededCityRecipes} from '../city-cultivation.js';
import {goldenQuest, openExpeditions, requireExpedition} from '../golden-route.js';

function role(branch,stage){
 const s=fresh();
 s.stage=stage;
 s.branch=branch;
 s.contract='independent';
 s.flags={chapter:true,goldenBrief:true};
 return s;
}

describe('按大境开放探索',()=>{
 it('领到下江邀请后能先试江心，传承功法仍要自己找',()=>{
  const s=role('river',4);
  expect(goldenQuest(s)).toBe(15);
  expect(openExpeditions(s)).toEqual(['g-sunken','g-grid','g-tide','g-crystal']);
  expect(requireExpedition(s,'g-crystal').stage).toBe(6);
  expect(()=>requireExpedition(s,'g-golden')).toThrow();
  s.wins.push('g-crystal');
  expect(openExpeditions(s)).not.toContain('g-crystal');
  expect(openExpeditions(s)).toContain('g-sunken');
  expect(goldenQuest(s)).toBe(15);
 });
 it('刚结晶可先去塔下，路线仍区分两种传承',()=>{
  const east=role('east',7);
  const river=role('river',7);
  expect(requireExpedition(east,'g-golden').stage).toBe(9);
  expect(openExpeditions(east)).toEqual(['g-viaduct','g-clinic','g-fire','g-metal','g-golden']);
  expect(openExpeditions(river)).toEqual(['g-surf','g-clinic','g-metal','g-dew','g-golden']);
  east.items.starCopper=1;
  expect(openExpeditions(east)).not.toContain('g-metal');
 });
 it('可先在本境制备材料，未登记和跨境的办理仍受限',()=>{
  const s=role('east',4);
  expect(neededCityRecipes(s).map(r=>r.id)).toEqual(['coilEssence']);
  expect(cityRecipeAvailable(s,CITY_RECIPES.find(r=>r.id==='starCopper'))).toBe(false);
  s.flags.goldenBrief=false;
  expect(neededCityRecipes(s)).toEqual([]);
  expect(openExpeditions(s)).toEqual([]);
 });
});
