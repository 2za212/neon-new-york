import * as T from 'three';
import {spiritUnits} from './island-vitality.js';

const clamp=T.MathUtils.clamp;
const ease=T.MathUtils.smoothstep;
const marks={
  counter:'破势',thunder:'截掌',tideReturn:'逆潮',wristBreak:'破印',rift:'贯心',
  sparkBreak:'破掌',emberBreak:'断浪',steam:'相激',shatter:'霜裂',iceBurst:'破冰',
};

// The readout carries the series total. Only the actual strike determines
// how far to displace the lens and how much light to release into the scene.
export function impactRank(hit){
  if(!hit?.amount)return 0;
  if(hit.amount>=24||hit.reaction==='rift'||hit.reaction==='wristBreak'||
     hit.reaction==='counter'||hit.reaction==='sparkBreak'||hit.reaction==='tideReturn')return 3;
  if(hit.finisher||hit.amount>=12||marks[hit.reaction])return 2;
  return hit.amount>=6?1:0;
}

const palette={
  frost:['#c4fbff','#49c8f9','#122842'],water:['#bbffff','#49d8f7','#0a3044'],
  fire:['#ffe1a0','#ff8746','#531c16'],spark:['#ffd8bf','#fa8fa4','#522237'],
  gold:['#ffe59e','#ffac45','#481919'],
};
const page=384;
function print(c,amount,kind,stamp){
  const [lit,edge,shadow]=palette[kind];
  // The atlas and native sprite use opposite V axes. Paint in normal
  // canvas coordinates once and restore the context before the next cut.
  c.save();
  c.translate(0,page);c.scale(1,-1);
  c.translate(192,192);c.rotate(-.068);
  const word='−'+spiritUnits(amount);
  const max=stamp?268:300;
  const cx=stamp?-21:0;
  c.font='italic 900 176px "Times New Roman", "Noto Serif", serif';
  c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
  const width=Math.min(max,c.measureText(word).width);
  if(stamp){
    // A dry brush under the heavy cut. Leave whitespace through the
    // ragged ends so that foliage and the weapon trail still show through.
    const left=cx-width*.5,right=cx+width*.54;
    for(let i=0;i<9;i++){
      const y=6+i*7;
      c.fillStyle=i%3?'#190e14ab':'#281014c9';
      c.beginPath();c.moveTo(left-29+24*Math.cos(i*7),y+23);
      c.lineTo(right+32*Math.sin(i*4.5),y-42);
      c.lineTo(right+13,y-25);c.lineTo(left+31,y+31);c.closePath();c.fill();
    }
    // Vertical cinnabar seal identifies a real reaction, not a critical
    // chance. Even a lethal overkill shows only the HP actually removed.
    c.save();c.translate(144,3);c.rotate(.14);
    c.fillStyle='#431517';c.fillRect(-27,-51,56,108);
    c.fillStyle='#b8301e';c.fillRect(-26,-51,52,103);
    c.strokeStyle='#ffdd99';c.lineWidth=2.4;c.strokeRect(-22,-47,44,95);
    c.font='bold 39px KaiTi, STKaiti, "Noto Serif SC", serif';
    c.fillStyle='#fff1bd';c.fillText(stamp[0],0,-19,40);c.fillText(stamp[1],0,23,40);
    c.restore();
  }
  const grad=c.createLinearGradient(0,-65,0,73);
  grad.addColorStop(0,'#fffaf0');grad.addColorStop(.37,'#fffdec');
  grad.addColorStop(.62,lit);grad.addColorStop(1,edge);
  c.strokeStyle='#071322ed';c.lineWidth=stamp?23:20;
  c.strokeText(word,cx,7,max);
  c.strokeStyle=shadow;c.lineWidth=stamp?16:14;c.strokeText(word,cx,0,max);
  c.strokeStyle=edge;c.lineWidth=3;c.strokeText(word,cx,0,max);
  c.fillStyle=grad;c.fillText(word,cx,-2,max);
  c.restore();
}

export function createDamageReadout({glow,show,paint}){
  const label=glow('灵台 · 伤害','#ffffff',8,8,null,false,true);
  label.material.depthTest=false;label.userData.nativeOverlay=true;label.renderOrder=15;
  const point=new T.Vector3(),screen=new T.Vector3(),player=new T.Vector3();
  let stamp='',printed='',last,texture,live=false;
  let rise=0,height=0,wrist=false;
  function write(amount,kind){
    const value=kind+'/'+amount+'/'+stamp;
    if(printed===value)return;
    if(!texture){
      texture=paint(page,c=>print(c,amount,kind,stamp));
      label.material.map=texture;
    }else{
      const c=texture.image.getContext('2d');
      c.clearRect(0,0,page,page);
      print(c,amount,kind,stamp);texture.needsUpdate=true;
    }
    printed=value;
  }
  function hide(){live=false;label.visible=false;}
  function reset(){last=null;stamp='';hide();}
  function draw(state,hit,at,age,reduced){
    if(!hit?.amount||age<0||age>1.05)return;
    const amount=hit.displayAmount??hit.amount,rank=impactRank(hit);
    if(!last||last.at!==hit.at||last.serial!==state.hitSerial){
      // Keep the breach stamp while the remaining ticks of that very
      // same blade arrive. A different series never inherits the seal.
      const follow=last&&hit.hitCount>1&&last.index+1===hit.hitCount&&
        amount===last.amount+hit.amount&&hit.at>=last.at&&hit.at-last.at<.65;
      stamp=marks[hit.reaction]||(follow?stamp:'');
      if(!stamp&&hit.atWrist&&state.wristBroken&&amount>=32)stamp='破印';
      last={at:hit.at,serial:state.hitSerial,index:hit.hitCount,amount};
    }
    const heavy=rank===3||amount>=24;
    const hold=heavy?1.04:rank===2?.87:.71;
    if(age>=hold)return;
    write(amount,heavy?'gold':palette[hit.kind]?hit.kind:hit.kind==='lightning'?'frost':'gold');
    // Accelerate off the point of contact, settle for reading, then drift.
    // Numeric size is expressed as a fraction of the live viewport height.
    const presses=Math.min(3,Math.max(0,(hit.hitCount??1)-1));
    const pop=reduced?0:(.18+.08*rank)*Math.exp(-age*12)*Math.cos(22*age);
    height=(heavy?.246:[.132,.155,.19][rank]+.009*presses)*(1+pop);
    rise=reduced?.07:.036+.057*ease(age,0,.18)+.065*ease(age,.33,hold);
    wrist=!!hit.atWrist;point.copy(at);
    label.scale.setScalar(height*(wrist?7:53));
    label.material.rotation=reduced?0:-.085*Math.exp(-age*14);
    const offset=wrist?.117:1;
    screen.copy(at);screen.x+=offset*8;screen.y+=offset*(6+8*rise);screen.z+=3*offset;
    show(label,screen,1-ease(age,hold-.19,hold));
    live=label.visible;
  }
  function frame(camera,feet){
    if(!live||!camera.isPerspectiveCamera)return;
    screen.copy(point).project(camera);
    const outside=screen.z>1||screen.z< -1||Math.abs(screen.x)>1.09||Math.abs(screen.y)>1.09;
    label.visible=!outside;
    if(outside)return;
    const aspect=camera.aspect,width=1.23,scale=Math.min(height,aspect*.42/width);
    const ratio=scale*width/aspect;
    const yLimit=.66-.49*scale,xLimit=1-1.04*ratio;
    let side=1;
    // Clamped hands are often in the foreground. Move the tally away
    // from the character's silhouette, leaving the wrist and floor readable.
    if(wrist&&feet){
      player.copy(feet).project(camera);
      side=player.x>screen.x?-1:1;
    }
    if(Math.abs(screen.x+ratio*1.29*side)>xLimit)side=-side;
    screen.x=clamp(screen.x+side*(ratio*1.18+.034),-xLimit,xLimit);
    screen.y=clamp(screen.y+rise*2,-.56,yLimit);
    const z=screen.z;
    label.position.copy(screen).unproject(camera);
    screen.y+=2*scale;screen.z=z;
    label.scale.setScalar(screen.unproject(camera).distanceTo(label.position));
    label.scale.x*=width;
  }
  return {draw,frame,hide,reset,dispose(){texture?.dispose();}};
}

// A hot blade edge and two curling wakes, grown outwards on the plane of
// contact. A heavy break gets its own short clock so a later three-point
// tick cannot interrupt its stroke or drag the cut over the floor.
export function createImpactWake(root,streaks){
  const hot=streaks(root,68,'灵台 · 刃光'),wake=streaks(root,110,'灵台 · 裂帛');
  const origin=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
  const tip=new T.Vector3(),tail=new T.Vector3();
  let at=-Infinity,scale=1,angle=0,ink='',wrist=false;
  function reset(){
    at=-Infinity;hot.begin('#fff7d8');wake.begin('#ffb255');hot.end();wake.end();
  }
  function draw(state,point,slope,hue,reduced){
    const hit=state.lastBossHit;
    const rank=impactRank(hit);
    const age=state.time-hit.at;
    if(rank>=2&&age>=0&&age<.51&&hit.at!==at&&(rank===3||hit.at-at>.31)){
      at=hit.at;angle=slope;ink=hue;wrist=!!hit.atWrist;
      scale=(wrist?.105:1)*(rank===3?1:.63);
      origin.copy(point);
    }
    if(!wrist&&!hit.atWrist)origin.copy(point);
    const t=state.time-at;
    hot.begin('#fff1ca',1.82);wake.begin(ink||'#ffb455',1.68);
    if(t>=0&&t<.51&&!reduced){
      const u=t/.51;
      const reach=(.34+.66*ease(t,0,.104))*(1+.26*u);
      const length=11.6*scale*reach;
      const density=scale*(1-ease(u,.08,.95));
      const co=Math.cos(angle),si=Math.sin(angle);
      function stroke(v,x,y,z){
        v.set(origin.x+length*(co*x-si*y),origin.y+length*(si*x+co*y),origin.z+scale*z);
        if(wrist)v.y=Math.max(.12,v.y);
      }
      for(const sign of [-1,1]){
        const slope=sign>0?.116:-.072;
        for(let i=0;i<=13;i++){
          const f=i/13;
          const x=sign*f;
          const bend=slope*(2*f-f*f);
          stroke(b,x,bend,.76+f);
          stroke(tip,x,bend+sign*(.01+.17*f*f+.25*u*f),.74+2.4*f);
          if(i){
            const weight=density*(1-f**2);
            hot.add(a,b,.37*weight*(1-ease(u,0,.45)));
            wake.add(a,b,.67*weight);
            if(i>2&&i!==11)wake.add(tail,tip,.19*weight);
          }
          a.copy(b);tail.copy(tip);
        }
        // Broken trailing filaments accelerate away from the central
        // split. They are never drawn over a strike that missed.
        for(let i=0;i<8;i++){
          const f=(i+.5)/8,seed=Math.sin(i*71+sign*8);
          const x=sign*(.12+.64*f+(.49+.17*seed)*Math.sqrt(u));
          const y=seed*(.048+.46*u)+slope;
          stroke(a,x,y,1+f*4);stroke(b,x-sign*(.12+.05*seed),.73*y,.87+f*3.9);
          hot.add(a,b,density*(.074+.045*seed));
        }
      }
    }
    hot.end();wake.end();
  }
  return {draw,reset};
}
