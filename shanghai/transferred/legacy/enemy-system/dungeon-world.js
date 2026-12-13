import {dressTerrace} from './tide-terrace.js';
import * as T from 'three';
import {dungeonName,dungeonSectors,powerStations} from './dungeon.js';
import {buildDungeonDistrict,districtBounds} from './dungeon-district.js';
import {createCitySky} from '../nyc-sky.js';
import {createDungeonPursuit} from './dungeon-pursuit.js';

/** Industrial dungeon map only; wave triggers and victory belong to the caller. */
export function createDungeonWorld(cityMaterials){
  const scene=new T.Scene();scene.userData.court=true;dressTerrace(scene,true);scene.name=dungeonName;
  scene.background=new T.Color('#443555');scene.fog=new T.FogExp2('#443555',.0072);
  const sky=createCitySky();
  sky.setNight(true);sky.setQuality('low');scene.add(sky.object);
  scene.environment=cityMaterials?.glass?.envMap??null;scene.environmentIntensity=.55;
  const colliders=[],walkSurfaces=[];
  const bounds={...districtBounds};
  const spawn=new T.Vector3(0,0,14),enemySpawn=new T.Vector3(0,0,6.5);
  const fieldPosition=new T.Vector3(4,0,-43),chamberPosition=new T.Vector3(-13.5,0,-51);
  const materials={
    floor:new T.MeshStandardMaterial({color:'#64727a',roughness:.91}),
    concrete:new T.MeshStandardMaterial({color:'#8b9b9c',roughness:.86}),
    dark:new T.MeshStandardMaterial({color:'#263943',roughness:.73,metalness:.18}),
    steel:new T.MeshStandardMaterial({color:'#536b74',roughness:.67,metalness:.28}),
    rust:new T.MeshStandardMaterial({color:'#956b48',roughness:.82}),
    gate:new T.MeshStandardMaterial({color:'#a17b42',roughness:.72,metalness:.25}),
    mint:new T.MeshBasicMaterial({color:'#78e2d2'}),
    amber:new T.MeshBasicMaterial({color:'#efbe71'}),
    red:new T.MeshBasicMaterial({color:'#ef7067'}),
    unlit:new T.MeshBasicMaterial({color:'#40565d'}),
  };
  const cube=new T.BoxGeometry(1,1,1);
  const fixtures=[];
  function box(mat,x,y,z,sx,sy,sz,solid=false,parent=scene,name=''){
    const mesh=new T.Mesh(cube,materials[mat]);
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=!['mint','amber','red','unlit'].includes(mat);parent.add(mesh);
    if(solid){
      const collider=new T.Box3(new T.Vector3(x-sx/2,y-sy/2,z-sz/2),new T.Vector3(x+sx/2,y+sy/2,z+sz/2));
      collider.userData={name:name||mat};colliders.push(collider);
      fixtures.push({name:name||mat,collider});
    }
    return mesh;
  }
  function label(parent,text,x,y,z,width,colour='#dcebe9'){
    // Real geometry arrows/number plates remain visible in Node and no-canvas contexts.
    if(typeof document==='undefined')return;
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=128;
    const context=canvas.getContext('2d');if(!context)return;
    context.fillStyle='#1a303bea';context.fillRect(0,0,1024,128);
    context.strokeStyle=colour;context.lineWidth=4;context.strokeRect(3,3,1018,122);
    context.font='bold 48px system-ui';context.fillStyle=colour;context.textAlign='center';context.textBaseline='middle';
    context.fillText(text,512,66,990);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    const sprite=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false}));
    sprite.name=text;sprite.position.set(x,y,z);sprite.scale.set(width,width/8,1);parent.add(sprite);
  }
  function collider(name,x,y,z,w,h,d){
    const box=new T.Box3(new T.Vector3(x-w/2,y-h/2,z-d/2),new T.Vector3(x+w/2,y+h/2,z+d/2));
    box.userData={name};colliders.push(box);fixtures.push({name,collider:box});
  }
  const updateStreet=buildDungeonDistrict(scene,cityMaterials,collider,walkSurfaces);
  const stages=dungeonSectors.map(({name,triggerZ,spawns},index)=>({name,triggerZ,index,
    enemySpawns:spawns.map(({position:{x,y,z}})=>new T.Vector3(x,y,z))}));
  const stageVisuals=stages.map(stage=>{
    const group=new T.Group();group.name=stage.name;scene.add(group);
    const signZ=stage.triggerZ+.5;
    const signX=8.0;
    box('steel',signX,1.5,signZ,.18,3,.22,false,group);
    box('dark',signX,2.9,signZ,3.25,.58,.24,false,group);
    label(group,stage.name,signX,2.9,signZ+.16,3);
    const lamps=[];
    for(let i=0;i<=stage.index;i++)lamps.push(box('unlit',signX+(i-stage.index/2)*.3,3.27,signZ,.17,.12,.24,false,group));
    const line=box('unlit',0,.024,stage.triggerZ,5.4,.025,.09,false,group);
    return {group,line,lamps};
  });

  // Masonry abutments meet the street boundary, even where the side alleys widen.
  const gates=[-6,-28].map((z,index)=>{
    const group=new T.Group();group.name=`推进闸${index+1}`;scene.add(group);
    const leaf=new T.Group();leaf.name='升降门';leaf.position.set(0,2.7,z);group.add(leaf);
    const half=4.7;
    box('steel',0,0,0,half*2,5.4,.55,false,leaf,'升降闸板');
    for(const y of [-2.05,2.05])box('gate',0,y,.31,half*2,.30,.08,false,leaf);
    for(const x of [-3,0,3])box('dark',x,0,.31,.09,5.1,.08,false,leaf);
    for(let y=-1.65;y<2;y+=.44)box('dark',0,y,.3,half*2,.055,.09,false,leaf);
    for(const side of [-1,1]){
      const outer=18.5,width=outer-half;
      box('dark',side*(half+width/2),2.62,z,width,5.24,.9,true,scene,'推进闸砖石桥台');
      box('gate',side*(half+width/2),4.83,z+.48,width,.24,.12);
      for(let xx=half+.35;xx<outer;xx+=2.7)box('steel',side*xx,2.5,z+.48,.36,4.95,.24);
      box('steel',side*(half+.18),3.05,z,.66,6.1,1.3,true,scene,'推进闸侧机架');
    }
    box('dark',0,6.1,z,2*half+1,.45,1.3);
    const lamp=box('red',0,5.82,z+.7,2.8,.16,.12);
    const threshold=box('red',0,.025,z+.65,half*2-.6,.025,.10);
    label(scene,index?'北闸  /  双路供电':'南闸  /  卸货检查',0,5.05,z+.65,4.8,'#efbe71');
    const collider=new T.Box3(new T.Vector3(-half,0,z-.275),new T.Vector3(half,5.4,z+.275));
    collider.userData={name:`推进闸${index+1}`,gate:index};
    return {index,z,half,group,leaf,lamp,threshold,collider,closed:false};
  });
  const finish=new T.Group();finish.name='回收通道结算区';scene.add(finish);
  finish.position.z=-12;
  box('dark',0,.018,-49.5,8,.025,3,false,finish);
  const finishLamps=[];
  for(const x of [-4.4,4.4]){
    box('dark',x,2,-49.5,.4,4,.5,false,finish);
    finishLamps.push(box('unlit',x,2.05,-49.5,.44,3.6,.54,false,finish));
  }
  const finishBar=box('unlit',0,4.05,-49.5,9,.18,.55,false,finish);finishLamps.push(finishBar);
  const completedSign=new T.Group();completedSign.name='清理完成';completedSign.visible=false;finish.add(completedSign);
  label(finish,'03 / 北侧货运站',0,3.25,-50,5.5);
  label(completedSign,'回收通道 · 清理完成',0,4.95,-49.5,9,'#78e2d2');

  const conduit=new T.Group(),chamber=new T.Group();
  conduit.name='地脉导管';conduit.position.copy(fieldPosition);
  chamber.name='抽取舱测试点';chamber.position.copy(chamberPosition);scene.add(conduit,chamber);
  box('dark',0,.04,0,1.8,.08,1.8,false,conduit);
  box('mint',0,.1,0,.55,.05,.55,false,conduit);
  const ring=new T.Mesh(new T.RingGeometry(1.1,1.24,12),materials.mint);
  ring.rotation.x=-Math.PI/2;ring.position.y=.025;conduit.add(ring);
  label(conduit,'导管 · E 停用',0,.8,0,3.2,'#78e2d2');
  for(const side of [-1,1]){
    box('amber',side*1.3,.035,0,.08,.04,2.6,false,chamber);
    box('amber',0,.035,side*1.3,2.6,.04,.08,false,chamber);
  }
  label(chamber,'抽取舱',0,.8,0,3.2,'#efbe71');
  function setScenario(type){conduit.visible=type==='RampantMutant';chamber.visible=type==='Overseer';}
  setScenario(null);

  const pads=powerStations.map(({name,x,z},index)=>{
    const group=new T.Group();group.name=name+'踏板';scene.add(group);
    box('dark',x,.060,z,2.44,.12,2.44,false,group);
    const lights=[];
    for(const side of [-1,1]){
      lights.push(box('unlit',x+side*1.08,.132,z,.13,.06,2.27,false,group));
      lights.push(box('unlit',x,.132,z+side*1.08,2.27,.06,.13,false,group));
    }
    for(let j=0;j<=index;j++)lights.push(box('unlit',x+(j-index/2)*.43,.145,z,.19,.07,1.04,false,group));
    return {group,lights};
  });
  function setPower(progress){
    pads.forEach(({group,lights},i)=>{
      const state=i<progress?'on':i===progress?'next':'off';
      group.userData.state=state;
      for(const light of lights)light.material=state==='on'?materials.mint:state==='next'?materials.amber:materials.unlit;
    });
  }
  let stageState={index:0,cleared:false,complete:false};
  function setStage(index,cleared=false){
    if(!Number.isInteger(index)||index<0||index>=stages.length)throw new RangeError('Dungeon stage must be0,1 or2');
    stageState={index,cleared:!!cleared,complete:index===2&&!!cleared};
    setPower(index>1||(index===1&&cleared)?2:-1);
    for(const gate of gates){
      gate.closed=!(index>gate.index||(index===gate.index&&cleared));
      const at=colliders.indexOf(gate.collider);
      if(gate.closed&&at<0)colliders.push(gate.collider);
      else if(!gate.closed&&at>=0)colliders.splice(at,1);
      gate.leaf.position.y=gate.closed?2.7:8.2;
      gate.lamp.material=gate.threshold.material=gate.closed?materials.red:materials.mint;
      gate.group.userData.closed=gate.closed;
    }
    for(let i=0;i<stageVisuals.length;i++){
      const visual=stageVisuals[i],done=i<index||(i===index&&cleared);
      const mat=done?materials.mint:(i===index?materials.amber:materials.unlit);
      visual.line.material=mat;for(const lamp of visual.lamps)lamp.material=mat;
      visual.group.userData={stage:i,active:i===index&&!cleared,cleared:done};
    }
    for(const lamp of finishLamps)lamp.material=stageState.complete?materials.mint:materials.unlit;
    completedSign.visible=stageState.complete;finish.userData.complete=stageState.complete;
    scene.userData.dungeonStage={...stageState};
    return {...stageState};
  }
  setStage(0,false);

  const hemi=new T.HemisphereLight('#bfdaee','#766257',1.18);scene.add(hemi);
  const key=new T.DirectionalLight('#bdd2e4',1.20);key.position.set(-20,46,18);key.target.position.set(0,0,-18);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-46,right:46,top:55,bottom:-55,near:.5,far:136});
  key.shadow.bias=-.00025;key.shadow.normalBias=.025;scene.add(key,key.target);
  // Keep a fixed number of street-lamp uniforms as the player crosses rooms.
  const sources=[
    [-6.6,4.7,8,'#ffbd80',105],[6.7,4.7,6,'#aedbe0',82],[0,5.6,-5,'#ffd3a0',145],
    [-15,3.55,-13,'#ffba7c',125],[15,3.55,-22,'#a3e2da',130],[0,5.6,-27,'#ffcc97',160],
    [-11,6.1,-39,'#abcfe9',190],[11,5.2,-45,'#efc198',225],
    [-8,7.1,-58,'#efac76',305],[4.6,7.1,-59,'#a9dfec',215],
  ];
  const lamps=Array.from({length:4},()=>{
    const light=new T.PointLight(0xffffff,100,22,2);scene.add(light);return light;
  });
  const lastLight=new T.Vector3(Infinity,0,Infinity);
  let skyTime=80;
  function updateDetail(position,dt=0){
    updateStreet(position);skyTime+=dt;sky.update(dt,skyTime);
    if(lastLight.distanceToSquared(position)<2.25)return;
    lastLight.copy(position);
    const distance=([x,,z])=>(position.x-x)**2+(position.z-z)**2;
    const nearest=sources.slice().sort((a,b)=>distance(a)-distance(b));
    lamps.forEach((light,i)=>{
      const [x,y,z,color,power]=nearest[i];
      light.position.set(x,y,z);light.color.set(color);light.intensity=power;
    });
  }
  updateDetail(spawn);
  function ground(x,z,limit=Infinity){
    let y=0;
    for(const s of walkSurfaces)if(s.y<=limit+.001&&x>=s.minX&&x<=s.maxX&&z>=s.minZ&&z<=s.maxZ)y=Math.max(y,s.y);
    return y;
  }
  return {scene,colliders,cameraColliders:colliders,walkSurfaces,spawn,bounds,materials,
    pursuitWaypoint:createDungeonPursuit({bounds,colliders}),
    enemySpawn,fieldPosition,chamberPosition,setScenario,
    reinforcementEntry:new T.Vector3(-4.5,0,-21),
    spawnFacing:new T.Vector3(0,0,-1),spawnHeading:Math.PI,
    stages,gates,fixtures,setStage,setPower,updateDetail,getStage:()=>({...stageState}),
    ground,isPlayable:(x,z)=>x>bounds.minX&&x<bounds.maxX&&z>bounds.minZ&&z<bounds.maxZ,
    solidsNear:()=>colliders,
  };
}
