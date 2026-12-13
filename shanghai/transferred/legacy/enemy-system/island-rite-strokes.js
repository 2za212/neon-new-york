import * as T from 'three';

const turn=Math.PI*2;
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ink={
  jade:'#176362',malachite:'#29a490',teal:'#71dfb6',spray:'#c1ffe5',obsidian:'#0b2632',fault:'#ffd87c',
  iron:'#32212b',brass:'#af5a25',gold:'#ffad31',sun:'#fff0aa',
  patina:'#286065',celadon:'#54b8a3',bronze:'#825136',gilt:'#e4ac58',
  wine:'#681a2e',blood:'#b33037',foam:'#e05d49',rose:'#fc4968',pearl:'#ffd6ad',
};
const palette=Object.fromEntries(Object.entries(ink).map(([k,v])=>[k,new T.Color(v)]));
palette.sun.multiplyScalar(1.9);palette.pearl.multiplyScalar(1.42);
palette.fault.multiplyScalar(2.35);palette.spray.multiplyScalar(1.32);

// Both the native flame and its solid jade setting use the same pivot.
// Leave the target at its real height and clear the player's feet up close.
export function emberSize(fire,surge,player){
  if(fire.stage==='flying')return .68;
  const near=player?smooth(1.25,4.7,distance(player,fire)):1;
  const focus=fire.key===surge?.target?.key;
  const incoming=fire.shielded&&fire.key===surge?.fireKey;
  return (.55+.45*near)*(focus?1.04:incoming?.91:fire.shielded?.62:.75);
}

// One batched stream for the local runes and one for the two distant
// breakers. Never make a scene object for an individual chip, stroke or wave.
function blocks(root,name,capacity){
  const g=new T.BoxGeometry(),n=g.getAttribute('normal'),rgb=[];
  for(let i=0;i<n.count;i++){
    const k=.68+.46*n.getY(i)+.16*n.getZ(i)-.24*n.getX(i);
    rgb.push(k,k,k);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const mesh=new T.InstancedMesh(g,new T.MeshBasicMaterial({vertexColors:true}),capacity);
  mesh.name=name;mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(mesh);
  const item=new T.Object3D();
  function block(color,x,y,z,width,height,depth,yaw=0,pitch=0,roll=0){
    if(mesh.count>=capacity||width<.001||height<.001||depth<.001)return;
    item.position.set(x,y,z);item.scale.set(width,height,depth);
    item.rotation.set(pitch,yaw,roll,'YXZ');item.updateMatrix();
    mesh.setMatrixAt(mesh.count,item.matrix);
    mesh.setColorAt(mesh.count++,palette[color]);
  }
  return {block,clear(){mesh.count=0;mesh.visible=false;},finish(){
    if(!mesh.count)return;
    mesh.visible=true;mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  }};
}

function groundTarget(clasp,player){
  if(clasp?.stage!=='closing')return null;
  if(clasp.linkTarget?.stage==='ground')return clasp.linkTarget;
  if(!player)return null;
  let best=null,near=Infinity;
  for(const spark of clasp.sparks){
    if(spark.stage!=='ground')continue;
    const d=distance(spark,player);
    if(d<near){near=d;best=spark;}
  }
  return best;
}

// The offshore sheet and the voxel spindrift share a clock and radius.
// Its lip curls before the inner surge breaks across the island.
export function outerSurge(event,time){
  const rise=event.stage==='rising'?smooth(0,.87,event.progress):1;
  const collapse=event.stage==='rising'?0:event.stage==='breaking'?smooth(.04,.94,event.progress):1;
  return {time:time*.74+4.9,rise,extent:1.67-rise*.13-collapse*.053,height:.63*(1-collapse)};
}

export function createRiteStrokes(root,layout){
  const guide=blocks(root,'神念 · 追种与凝印',200);
  const crests=blocks(root,'血海 · 两重崩浪',336);
  const box=guide.block,sea=crests.block;
  const a=new T.Vector3(),b=new T.Vector3(),aim=new T.Object3D();
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;

  function path(start,end,radius,color,time){
    const d=distance(start,end)-radius;
    if(d<=0)return;
    const yaw=Math.atan2(end.x-start.x,end.z-start.z),x=Math.sin(yaw),z=Math.cos(yaw);
    // The first gold notch stays at the player's feet even if the seed
    // itself is behind the camera. Every other mark stops at its pickup rim.
    const reach=Math.min(10,d),steps=Math.max(1,Math.floor(reach/1.48));
    for(let i=0;i<steps;i++){
      const u=steps===1?0:i/(steps-1),s=Math.min(.96,d*.57)+Math.max(0,reach-1.22)*u;
      const pulse=!reduced&&((time*3-i+12)%6)<1;
      const w=i===0?1.2:.82;
      for(const side of [-1,1]){
        const px=start.x+x*s+z*side*.17*w,pz=start.z+z*s-x*side*.17*w;
        const angle=yaw-side*.84;
        box('iron',px,.079,pz,.157*w,.038,.6*w,angle);
        box(i===0||pulse?'sun':color,px,.115,pz,.083*w,.042,.49*w,angle);
      }
    }
  }

  function seal(e,time){
    const {x,z,radius:r}=e.seed;
    const hold=e.absorbed?1:e.hold??0;
    const alive=e.stage==='impact'?1-smooth(.69,1,e.progress):1;
    const arc=2*r*Math.tan(Math.PI/24);
    for(let j=0;j<24;j++){
      const angle=j*turn/24,c=Math.cos(angle),s=Math.sin(angle);
      const px=x+c*r,pz=z+s*r,lit=j<hold*24;
      box(lit?'bronze':'obsidian',px,.069,pz,.146*alive,.044,arc,-angle);
      box(lit?'sun':'teal',px,.099,pz,(lit?.073:.052)*alive,.026,arc-.052,-angle);
      if(j%3!==0)continue;
      // Three overlapping jade petals. The broad faces tilt inward like a
      // lotus cup, so the scalloped rim is legible even from ground level.
      const curl=smooth(j/24,(j+3)/24,hold),fold=smooth(.83,1,hold);
      const tilt=-.78+.41*curl-.64*fold,yaw=Math.PI/2-angle;
      const h=.19+.046*curl-.089*fold,d=r-.05;
      for(const side of [-1,1]){
        box(lit?'gilt':'malachite',x+c*d-s*side*.27,.144-fold*.035,z+s*d+c*side*.27,
          .33,.28,.093*alive,yaw+side*.37,tilt-.34,side*.67);
      }
      box(lit?'bronze':'patina',x+c*d,h,z+s*d,.392,.392,.111*alive,yaw,tilt,.785);
      box(lit?'gold':'celadon',x+c*d,h+.012,z+s*d,.289,.289,.128*alive,yaw,tilt,.785);
      box(lit?'sun':'spray',x+c*d,h+.025,z+s*d,.046,.269,.142*alive,yaw,tilt);
    }
    if(!e.primed&&!e.countered)return;
    // A completed ward locks eight notches inward. They shrink into the
    // source when the return is launched, while the protective rim stays up.
    const draw=e.countered?smooth(0,.28,e.returnAge):0;
    if(draw>=1)return;
    for(let j=0;j<8;j++){
      const angle=j*turn/8,rad=r*(.74-.48*draw);
      box('sun',x+Math.cos(angle)*rad,.12,z+Math.sin(angle)*rad,.53*(1-draw),.038,.064,-angle);
    }
  }

  function sparkTrail(s){
    const point=(p,u)=>{
      p.lerpVectors(s.from,s.to,u);p.y+=6*Math.sin(Math.PI*u);
    };
    // This is the very same lifted path as the seeking spark in the fight.
    // Sampling earlier positions prevents a straight tail crossing the hand.
    a.copy(s);
    for(let i=1;i<=9;i++){
      const t=Math.max(0,s.progress-i*.024);
      point(b,t);
      const size=(1-i/10)**1.3*(.17+s.progress*.4);
      aim.position.copy(a);aim.lookAt(b);
      const rot=aim.rotation.reorder('YXZ');
      const span=a.distanceTo(b);
      a.lerp(b,.5);
      box(i<=2?'pearl':i<=6?'rose':'blood',a.x,a.y,a.z,size*.56,size,span*.97,rot.y,rot.x,rot.z);
      if(t<=0)break;
      a.copy(b);
    }
  }

  function sparks(c,target,time){
    for(const s of c.sparks){
      if(s.stage==='seeking'){sparkTrail(s);continue;}
      if(c.stage!=='closing'||s.stage!=='ground')continue;
      const marked=s.key===target?.key,linked=marked&&c.linkTarget!=null;
      const count=marked?8:4;
      for(let i=0;i<count;i++){
        const angle=turn*i/count,cs=Math.cos(angle),sn=Math.sin(angle),r=1.5;
        const x=s.x+r*cs,z=s.z+r*sn;
        box('iron',x,.086,z,.14,.055,.67,-angle);
        box(marked?'sun':'rose',x,.135,z,.082,.056,.59,-angle);
        if(linked&&i%2===0){
          const h=.37+.095*Math.sin(4*time);
          box('gold',x,.11+h*.5,z,.066,h,.138,-angle);
          box('sun',x,.13+h,z,.118,.112,.118,-angle+.78);
        }
      }
      // A bronze lotus stays on the ground as long as its flame is available.
      box('iron',s.x,.123,s.z,.57,.183,.57,.785);
      box('brass',s.x,.24,s.z,.45,.095,.45);
      box('wine',s.x,.31,s.z,.49,.083,.49,.785);
      for(let i=0;i<6;i++){
        const angle=i*turn/6+.23,cs=Math.cos(angle),sn=Math.sin(angle);
        box('brass',s.x+cs*.305,.279,s.z+sn*.305,.094,.365,.231,-angle,0,-.77);
        box(linked?'gold':'rose',s.x+cs*.401,.417,s.z+sn*.401,.072,.108,.135,-angle,0,-.51);
      }
    }
  }

  function waves(e,time){
    const wave=outerSurge(e,time);
    const {center,width,depth}=layout;
    if(wave.height<.01||wave.rise<.025)return;
    const t=wave.time,lift=smooth(0,.96,wave.rise),growth=.025+.975*lift;
    const force=lift*wave.height;
    // Sample the same spiral as the native tide deformer. Submerged water is
    // translucent. Only stepped flecks and curling spray are solid voxels.
    for(let i=0;i<112;i++){
      const a=i*turn/112,cs=Math.cos(a),sn=Math.sin(a);
      const rim=.94+.029*Math.sin(3*a)+.034*Math.sin(5*a)+.016*Math.cos(9*a);
      const crest=.48*Math.sin(11*a+t*.52)+.31*Math.cos(18*a-t*.79)+.21*Math.sin(31*a+t);
      const phase=(.5+.5*Math.sin(i*7.13+t*2.1));
      const u=.84+.12*phase;
      const twist=u*(1.62+2.02*lift+.19*crest)+.035*Math.sin(19*a+7*u-t)*u;
      const out=growth*((11.4+2*crest)*Math.sin(twist)+.38*Math.sin(46*a+u*5+t*.8)*u);
      const h=((12.4+3.4*crest)*growth*(1-Math.cos(twist))-.23)*wave.height;
      const x=center.x+cs*(width*.5*wave.extent*rim+out);
      const z=center.z+sn*(depth*.5*wave.extent*rim+out);
      const yaw=Math.atan2(-depth*cs,-width*sn);
      const slope=.39*Math.sin(11*a+t*.52),span=force*(1.48+1.15*phase);
      sea(i%3?'blood':'wine',x,h,z,span*1.4,force*.67,span*.6,yaw,.33+phase*.4,slope);
      const drift=force*(.8+phase*2.3),leap=force*Math.sin(Math.PI*phase);
      sea(i%4?'foam':'blood',x-cs*drift,h+leap*.83,z-sn*drift,
        span*.73,force*.39,force*.54,yaw,.42+phase,slope);
      const chip=force*(.28+.45*phase);
      sea(i%7?'blood':'pearl',x-cs*drift*1.64,h+leap*2.1,z-sn*drift*1.64,
        chip,chip*.75,chip*.84,yaw,phase*3.2,slope*3.6);
    }
  }

  // The shell protects a cold flame. Once its wave has left, the four
  // plates fall open to reveal a cut gold core, even during the next wave.
  function castEmbers(state,time){
    const {player,surge}=state;
    for(const fire of state.fires??[]){
      if(fire.stage==='flying')continue;
      const {x,y,z,shielded}=fire;
      const active=shielded&&surge?.fireKey===fire.key;
      const selected=!shielded&&surge?.target?.key===fire.key;
      const w=emberSize(fire,surge,player);
      const phase=(fire.order??0)*1.71;
      const breath=reduced?0:Math.sin(time*4.3+phase)*.032;
      const fuel=active?fire.progress:0;
      const body=shielded?'malachite':selected?'fault':'gold';
      const scar=shielded?'jade':selected?'sun':'brass';
      // A continuous stepped foot, bronze fillets and an overhanging lip.
      // The seat reaches the flame even when its width contracts up close.
      const turnBase=phase*.12;
      box('obsidian',x,.055,z,1.08*w,.129,1.08*w,turnBase);
      box('patina',x,.142,z,.993*w,.085,.993*w,turnBase);
      box('gilt',x,.192,z,.916*w,.032,.916*w,turnBase);
      box('jade',x,.276,z,.768*w,.165,.768*w,turnBase);
      box('bronze',x,.365,z,.843*w,.059,.843*w,turnBase);
      box('obsidian',x,.418,z,1.036*w,.091,1.036*w,turnBase);
      box('gilt',x,.472,z,1.047*w,.036,1.047*w,turnBase);
      box('patina',x,.539,z,.814*w,.127,.814*w,turnBase);
      box(body,x,y-.077+breath,z,.341*w,.55,.341*w,turnBase+.78);
      box(scar,x+.076*w,y+.21*w+breath,z,.196*w,.18*w,.198*w,turnBase+.78);
      for(let j=0;j<4;j++){
        const a=j*turn/4-turnBase,cs=Math.cos(a),sn=Math.sin(a),yaw=Math.PI/2-a;
        const d=(shielded?.397-.049*fuel:.466)*w;
        const h=shielded?.693-.067*fuel:.57;
        const tilt=shielded?-.29-.39*fuel:.97;
        const px=x+cs*d,pz=z+sn*d;
        // The brass key in each foot echoes the central vein of the
        // overlapping jade scales. Their tips open away from a broken core.
        box('gilt',x+cs*.382*w,.274,z+sn*.382*w,.108*w,.108*w,.048*w,yaw,0,.785);
        box('obsidian',px,h,pz,.538*w,.538*w,.122*w,yaw,tilt,.785);
        box(shielded?'jade':'bronze',px,h+.017,pz,.433*w,.433*w,.145*w,yaw,tilt,.785);
        box(shielded?'celadon':'gilt',px,h+.041,pz,.272*w,.272*w,.16*w,yaw,tilt,.785);
        box(active?'spray':shielded?'teal':selected?'fault':'gold',px,h+.051,pz,
          .053*w,.296*w,.183*w,yaw,tilt);
      }
      if(!shielded){
        // Splintered dark facets exposing gold along the slanted fracture.
        for(const side of [-1,1]){
          box('obsidian',x+side*w*.139,y+side*.072*w+breath,z,.164*w,.376*w,.364*w,0,0,-.36);
          box('jade',x,y+side*.122*w+breath,z+side*w*.141,.357*w,.109*w,.122*w,0,0,.26);
        }
      }
      if(selected||active){
        for(let j=0;j<3;j++){
          const f=(time*(active?1.16:.78)+j/3+phase)%1;
          const a=phase+2.1*j+f*1.65,d=w*(active?.7-.45*f:.20+.17*f);
          const h=y+w*(active?.79-f*.96:.3+.61*f);
          const size=w*(.033+.043*Math.sin(Math.PI*f));
          box(active?'teal':'fault',x+Math.cos(a)*d,h,z+Math.sin(a)*d,size,size*1.6,size,a);
        }
      }
    }
  }

  function guideSurge(state,time){
    const {surge,player}=state;
    if(!surge||!player)return;
    const punish=surge.stage==='punish';
    const target=punish?surge.target:surge.point;
    if(!target)return;
    if(surge.target){
      const core=surge.target;
      if(punish)path(player,core,1.24,'gold',time);
      // Open brass corners on the attackable fire. No other ember carries
      // the same mark and the guide vanishes as soon as the target breaks.
      for(let i=0;i<4;i++){
        const a=i*turn/4,c=Math.cos(a),s=Math.sin(a);
        const x=core.x+1.08*c,z=core.z+1.08*s;
        box('brass',x,.102,z,.145,.081,.69,-a);
        box('sun',x,.156,z,.076,.045,.55,-a);
        box('gold',x,.284,z,.076,.28,.086,-a);
      }
      if(punish)return;
    }
    if(surge.stage==='charge'){
      const gather=smooth(.04,1.38,surge.eta);
      for(let i=0;i<8;i++){
        const angle=i*turn/8,cs=Math.cos(angle),sn=Math.sin(angle),r=.54+gather*.95;
        box('jade',target.x+cs*r,.086,target.z+sn*r,.47,.056,.12,-angle);
        box('spray',target.x+cs*r,.125,target.z+sn*r,.27,.027,.062,-angle);
      }
    }
    if(!surge.jumpNow)return;
    // Short ascending notches at the feet indicate a vertical escape even
    // when the wave approaches from behind. Never obscure the character.
    const angle=Math.atan2(target.x-player.x,target.z-player.z);
    const cs=Math.cos(angle),sn=Math.sin(angle);
    for(const side of [-1,1]){
      for(let i=0;i<3;i++){
        const r=.92-i*.068;
        box(i===2?'sun':'gold',player.x+cs*r*side,.093+.117*i,player.z-sn*r*side,
          .094,.049,.49-i*.11,angle);
      }
    }
  }

  function update(state){
    guide.clear();crests.clear();
    const {bloodTide:e,clasp:c,player}=state;
    const time=reduced?0:state.time;
    const target=groundTarget(c,player);
    if(e){
      if(player&&!e.absorbed&&e.stage!=='impact')path(player,e.seed,e.seed.radius,'gold',time);
      seal(e,time);waves(e,time);
    }
    if(c){
      if(player&&target)path(player,target,1.5,c.linkTarget?'gold':'rose',time);
      sparks(c,target,time);
    }
    if(!e&&!c)guideSurge(state,time);
    castEmbers(state,time);
    guide.finish();crests.finish();
    return target?.key;
  }
  return {update};
}
