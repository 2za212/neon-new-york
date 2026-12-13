import * as T from 'three';
import {Duel,clamp} from './duel.ts';
import {flat,group,mesh,seed,Stones,swatch} from './stone.ts';

const coal='#192133',silk='#29425a',red='#ed3020',gold='#ffb249',white='#ece8df';
export function makeHero(scene:T.Scene,soft:T.Texture){
  const feet=group(scene),pivot=group(feet,0,.63,0),rng=seed(32);
  const jacket=new Stones();
  jacket.box(0,.27,0,.51,.64,.36,coal).box(0,.34,0,.54,.43,.39,silk)
    .box(0,.09,0,.57,.12,.42,'#572e23').box(0,.15,.018,.58,.02,.42,gold)
    .box(0,.13,.232,.12,.12,.058,gold).box(0,.14,.269,.061,.058,.023,coal);
  for(const side of [-1,1]){
    for(let j=0;j<5;j++){
      jacket.box(side*(.135+.014*j),-.02-j*.067,.07+.024*j,.26+.024*j,.077,.35, j===4?gold:coal);
      jacket.box(side*(.19-.034*j),.51-.063*j,.202,.092,.064,.03,j===4?gold:coal);
    }
    jacket.box(side*.245,.37,.18,.052,.39,.042,gold,.65);
  }
  jacket.box(0,.56,0,.62,.167,.5,red).box(0,.51,.246,.52,.06,.061,'#ff5d29');
  jacket.build(pivot);
  const head=group(pivot,0,.85,0),hair=new Stones();
  hair.box(0,.06,0,.64,.67,.61,'#edad82').box(0,.176,.077,.771,.61,.73,white);
  for(const side of [-1,1]){
    hair.box(.174*side,.018,-.315,.079,.14,.04,coal);
    hair.box(.17*side,.046,-.34,.049,.041,.01,'#fffad3');
    hair.box(.37*side,.064,0,.087,.181,.12,'#f3bb87');
    hair.box(.394*side,-.048,0,.038,.113,.048,gold);
    for(let j=0;j<5;j++){
      const h=.26+rng()*.34;
      hair.box(side*(.371+.036*rng()),.335-h*.5,-.299+.153*j,.126,h,.175,j%2?white:'#c3c6d4');
      hair.box(side*(.342+.066*rng()),.37,-.289+.153*j,.129,.143,.173,white);
    }
  }
  for(let i=0;i<11;i++){
    const x=(i-5)*.074,v=.42-Math.abs(x)*.29+rng()*.04,h=.46+rng()*.26;
    hair.box(x,v-h*.5,.364+.066*rng(),.089,h,.154,i%3?'#dfdce1':'#b1b7c9');
    hair.box(x,.42-Math.abs(x)*.2,.064,.093,.113+rng()*.119,.62,white);
    hair.box(x,.16,-.314,.091,.18+rng()*.21,.109,white);
  }
  hair.box(-.081,.479,.213,.32,.2,.28,'#943124').box(-.082,.55,.213,.34,.046,.3,gold);
  for(let j=0;j<5;j++){
    hair.box(-.068-j*.069,.616+.096*Math.sin(j*.96),.222+.07*j,.29-j*.031,.21,.22,white);
  }
  for(let i=0;i<9;i++){
    const x=(i-4)*.081;
    for(let j=0;j<3;j++){
      const h=.113+.023*Math.sin(i);
      hair.box(x-.031*j,.36-j*h,.489+.025*Math.cos(i*j),.081,h+.01,.039,
        ['#faf4ed','#cac8cd','#dad5d9'][(i+j)%3]);
    }
  }
  for(let i=0;i<6;i++)hair.box(.213-i*.096,.53+i*.03,.22,.13,.039,.045,gold);
  hair.build(head);
  const limbs=[-1,1].map(side=>{
    const leg=group(feet,.153*side,.616,0),boot=new Stones();
    boot.box(0,-.21,0,.19,.41,.215,coal).box(0,-.42,0,.217,.26,.24,'#38282a')
      .box(0,-.31,0,.234,.05,.255,gold,.62).box(0,-.538,-.056,.23,.14,.371,coal)
      .box(0,-.596,-.055,.232,.037,.377,'#97623f');boot.build(leg);
    const arm=group(pivot,.356*side,.43,0),sleeve=new Stones();
    sleeve.box(0,-.18,0,.237,.48,.278,silk).box(0,-.43,-.039,.169,.202,.194,'#5d3731');
    for(let j=0;j<3;j++)sleeve.box(side*j*.013,-.056*j,0,.254,.063,.31,j===0?gold:coal);
    sleeve.box(0,-.342,0,.236,.055,.283,gold);sleeve.build(arm);
    return {side,arm,leg};
  });
  const sword=group(limbs[1].arm,0,-.46,-.08),metal=new Stones();
  metal.box(0,0,0,.071,.47,.065,coal).box(0,.19,0,.31,.077,.121,gold,1.45)
    .box(0,.94,0,.105,1.5,.056,'#a2f8ff',2.69).box(.045,.92,.032,.027,1.46,.021,white,3.15)
    .box(0,1.735,0,.056,.095,.046,'#d7ffff',3);
  metal.build(sword);
  const scarf=Array.from({length:15},(_,i)=>mesh(feet,new T.BoxGeometry(.157,.156-i*.005,.055),flat(i===13?gold:i%4===0?'#ff5323':red)));
  const shadow=mesh(scene,new T.PlaneGeometry(2.7,1.63),new T.MeshBasicMaterial({map:soft,color:'#060912',transparent:true,depthWrite:false,opacity:.89}));
  shadow.rotation.x=-Math.PI/2;
  const contact=shadow.clone();contact.scale.set(1.18,1.15,1);scene.add(contact);
  const long=shadow.clone();long.scale.set(.96,3.46,1);scene.add(long);
  const rim=new T.PointLight('#77ddff',2.24,3.94);
  scene.add(rim);
  const echoes=Array.from({length:4},(_,i)=>{
    const echo=feet.clone(),material=new T.MeshBasicMaterial({color:swatch('#44ccff',1.42),transparent:true,opacity:.31-i*.057,blending:T.AdditiveBlending,depthWrite:false});
    echo.traverse(n=>{if(n instanceof T.Mesh)n.material=material;});scene.add(echo);return echo;
  });
  // Trace the actual hand and sleeve positions. Pull only the occluded avatar
  // towards the lens along the same rays, preserving its silhouette and pose.
  // Ground contact, attack origins and gameplay coordinates stay in world space.
  const cast=new T.Raycaster(),point=new T.Vector3(),hits:T.Intersection[]=[];
  const hands=scene.children.filter(node=>node.userData.occludesHero);
  function keepVisible(camera:T.PerspectiveCamera){
    for(const y of [.55,1.41]){
      point.copy(feet.position);point.y+=y;point.sub(camera.position);
      cast.far=point.length()+.1;cast.set(camera.position,point.normalize());
      hits.length=0;cast.intersectObjects(hands,true,hits);
      if(hits.length){
        const fraction=clamp((hits[0].distance-.44)/cast.far,.16,.91);
        feet.scale.setScalar(fraction);
        feet.position.lerp(camera.position,1-fraction);
        return true;
      }
    }
    return false;
  }
  return (t:number,d:Duel,camera:T.PerspectiveCamera)=>{
    feet.scale.setScalar(1);
    const a=d.action,p=a?clamp(a.age/a.duration):0,slash=Math.sin(Math.PI*Math.min(1,p*1.43));
    const side=a?.stage===2?-1:1,run=clamp(Math.hypot(d.vx,d.vz)/7);
    const dash=clamp(d.dash*7),swing=Math.sin(d.stride)*run;
    const fall=d.state==='lost'?clamp((d.pulses.find(e=>e.kind==='lost')?.t??1)*2):0;
    feet.position.set(d.x,.035+.083*Math.abs(swing)+.11*dash+(a?.stage===4?.72*Math.sin(Math.PI*p):0),d.z);
    feet.rotation.y=Math.atan2(d.x,19+d.z)-.13*d.vx*(1-slash)*.56;
    pivot.rotation.x=-.13*run-.23*slash-.44*dash+.4*clamp(d.stunned*8)-.77*fall;
    pivot.position.y=.63+.016*Math.sin(t*3.9)-fall*.35;
    pivot.rotation.z=-d.dx*dash*.66;
    pivot.rotation.y=(a?side*(p<.2?-.85*p*5:-.85+2.02*clamp((p-.2)*3))*(1-clamp((p-.55)*2.2)):0);
    head.rotation.y=-pivot.rotation.y*.72;head.rotation.x=-.21-pivot.rotation.x*.6;
    for(const {leg,arm,side:s} of limbs){
      leg.rotation.x=swing*s*.81+dash*.55*s-.32*fall;
      leg.rotation.z=s*(.142+.17*slash+.16*dash);
      arm.rotation.z=s*(.22+.44*slash);
      arm.rotation.x=s===1?.34+1.16*slash+.15*swing:-.52*swing-.77*slash;
    }
    sword.rotation.set(-.28-.58*slash,0,-1.92+(a?.stage===3?1.85:.58)*slash);
    scarf.forEach((m,i)=>{
      m.position.set(-.24-i*.107,1.17+Math.sin(5*t-.56*i)*(.049+.005*i)+.02*i*run,.26+i*.037+.09*Math.cos(4*t-.4*i));
      m.rotation.z=.44*Math.cos(5*t-.56*i)-.08;m.rotation.y=.34;
    });
    contact.position.set(d.x,.043,d.z+.085);shadow.position.set(d.x,.042,d.z);long.position.set(d.x,.041,d.z+.87);
    rim.position.set(d.x,.91,d.z-.7);rim.intensity=2.15+dash*14+slash*18;
    echoes.forEach((echo,i)=>{
      echo.visible=d.dash>i*.028;
      if(echo.visible){
        const l=(i+1)*Math.min(.83,(.234-d.dash)*7);
        echo.position.copy(feet.position);echo.position.x-=d.dx*l;echo.position.z-=d.dz*l;
        echo.rotation.copy(feet.rotation);echo.scale.setScalar(1-.048*i);
      }
    });
    return keepVisible(camera);
  };
}
