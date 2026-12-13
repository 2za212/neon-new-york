import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {createDamageReadout,impactRank} from '../legacy/enemy-system/island-damage.js';
import {createIslandFeedback} from '../legacy/enemy-system/island-feedback.js';
import {testDocument} from './native-session-fixture.js';

function fixture(){
  const label=new T.Sprite(new T.SpriteMaterial());
  const canvas=testDocument().document.createElement('canvas'),ctx=canvas.getContext('2d');
  const text=[],texture=new T.CanvasTexture(canvas),dispose=vi.spyOn(texture,'dispose');
  ctx.fillText=word=>text.push(word);canvas.getContext=()=>ctx;
  const readout=createDamageReadout({
    glow:()=>label,show(node,at,alpha){node.position.copy(at);node.visible=alpha>0;},
    paint(size,render){canvas.width=canvas.height=size;render(ctx);return texture;},
  });
  const point=new T.Vector3();
  const hit=(at,serial,amount,extra={},age=.13,reduced=false)=>{
    const data={at,kind:'water',amount,...extra};
    readout.hide();readout.draw({hitSerial:serial},data,point,age,reduced);
  };
  return {point,label,text,dispose,readout,hit,texture};
}

it('keeps the rolling damage and its real break on one surface across the entire blade series',()=>{
  const {hit,text,readout,texture,dispose}=fixture();
  const first={kind:'fire',hitCount:1,displayAmount:43,reaction:'wristBreak',atWrist:true};
  hit(1,1,43,first);
  expect(text).toEqual(['破','印','−4300']);
  const version=texture.version;
  hit(1,1,43,first,.22);
  expect(texture.version).toBe(version);
  hit(1.18,2,3,{kind:'fire',hitCount:2,displayAmount:46,atWrist:true});
  expect(text.slice(-3)).toEqual(['破','印','−4600']);
  hit(1.35,3,8,{kind:'fire',hitCount:3,displayAmount:54,finisher:true,atWrist:true});
  expect(text.slice(-3)).toEqual(['破','印','−5400']);
  const next=text.length;
  readout.reset();
  hit(.02,1,3,{kind:'water',hitCount:1,displayAmount:3});
  expect(text.slice(next)).toEqual(['−300']);
  expect(texture.version).toBeGreaterThan(version);
  readout.dispose();expect(dispose).toHaveBeenCalledTimes(1);
});

it('keeps the projected readout legible from the near wrist to the distant heart and inside the HUD',()=>{
  const {point,hit,readout,label}=fixture();
  const feet=new T.Vector3(2,-1,-7);
  const sample=(depth,aspect,amount)=>{
    const cam=new T.PerspectiveCamera(65,aspect);
    cam.updateMatrixWorld();
    point.set(0,0,-depth);
    hit(1,1,amount,{atWrist:depth<20});
    readout.frame(cam,feet);
    const pos=label.position.clone().project(cam);
    const h=label.position.clone().add(new T.Vector3(0,label.scale.y*.5,0)).project(cam).y-pos.y;
    expect(pos.x+h*(label.scale.x/label.scale.y)/aspect).toBeLessThan(1);
    expect(pos.x-h*(label.scale.x/label.scale.y)/aspect).toBeGreaterThan(-1);
    expect(pos.y+h).toBeLessThan(.78);
    if(depth<20)expect(pos.x).toBeLessThan(0);
    return h;
  };
  const near=sample(8,16/9,32);
  expect(near).toBeCloseTo(sample(64,16/9,32),4);
  expect(near).toBeGreaterThan(.2);
  expect(near).toBeGreaterThan(sample(13,16/9,3)*1.65);
  expect(sample(55,.49,31)).toBeLessThan(.22);
  point.z=9;
  hit(3,2,3);
  readout.frame(new T.PerspectiveCamera(62,1.6),feet);
  expect(label.visible).toBe(false);
  readout.dispose();
});

it('reserves the strike for confirmed damage, preserves its direction and holds through a small follow-up',()=>{
  vi.stubGlobal('document',testDocument().document);
  const scene=new T.Scene(),avatar={group:new T.Group()},fx=createIslandFeedback(scene,avatar);
  const core=new T.Vector3(0,12,-40),feet=new T.Vector3(0,0,8);
  const beam=scene.getObjectByName('灵台 · 裂帛');
  const strike={kind:'fire',at:1,amount:43,atWrist:true,x:1,y:.8,z:3,reaction:'wristBreak'};
  function draw(time,lastBossHit,reduced=false){
    fx.draw(time,feet,null,{phase:'active',time,origin:core,orbs:[],targets:[],flash:0,
      lastBossHit,hitSerial:lastBossHit===strike?1:2},{core,left:core,right:core,eyes:core},reduced);
  }
  try{
    expect(impactRank(strike)).toBe(3);
    draw(.94);expect(beam.visible).toBe(false);
    draw(1.08,strike);expect(beam.count).toBeGreaterThan(20);
    const next={kind:'fire',at:1.1,amount:3,displayAmount:46,hitCount:2};
    draw(1.13,next);
    expect(beam.count).toBeGreaterThan(20);
    const tx=new T.Matrix4();
    for(let i=0;i<beam.count;i++){
      beam.getMatrixAt(i,tx);
      expect(new T.Vector3().setFromMatrixPosition(tx).distanceTo(strike)).toBeLessThan(2);
    }
    draw(1.14,next,true);expect(beam.visible).toBe(false);
    draw(1.64,next);expect(beam.visible).toBe(false);
    fx.reset();
    expect(scene.getObjectByName('灵台 · 伤害').visible).toBe(false);
  }finally{fx.dispose();vi.unstubAllGlobals();}
});
