import * as T from 'three';

const lifetime=.19, spacing=.78, maxEchoes=2;

// Keep one real skinned vertex per coarse surface cell. The original voxel
// body is over 400,000 triangles; its silhouette needs far fewer samples.
function sampleSkin(mesh){
  const geometry=mesh.geometry,positions=geometry.attributes.position;
  if(!geometry.boundingBox)geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox,step=(max.y-min.y)/40;
  if(!(step>0))return [];
  const columns=1+Math.floor((max.x-min.x)/step),rows=1+Math.floor((max.y-min.y)/step);
  const stride=Math.max(1,Math.floor(positions.count/32000)),cells=new Map();
  for(let i=0;i<positions.count;i+=stride){
    const x=Math.floor((positions.getX(i)-min.x)/step);
    const y=Math.floor((positions.getY(i)-min.y)/step);
    const z=Math.floor((positions.getZ(i)-min.z)/step);
    const cell=x+columns*(y+rows*z);
    if(!cells.has(cell))cells.set(cell,i);
  }
  return Array.from(cells.values());
}

export function createRapierAfterimages({actor,body,sword,parent,
  reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')}){
  const group=new T.Group();
  group.name='Rapier dodge afterimages';
  group.userData.excludeFromAO=true;group.matrixAutoUpdate=false;group.visible=false;
  parent.add(group);
  const surfaces=[],blades=[];
  let count=0;
  body.traverse(node=>{
    if(!node.isSkinnedMesh)return;
    const indices=sampleSkin(node);
    surfaces.push({mesh:node,indices});count+=indices.length;
  });
  sword.traverse(node=>{if(node.isMesh)blades.push(node);});
  const palette=new Float32Array(count*3),shade=new T.Color();
  const low=new T.Color(0x679aaa),high=new T.Color(0xbfeadf);
  let index=0;
  for(const {mesh,indices} of surfaces){
    const {normal,position}=mesh.geometry.attributes,{min,max}=mesh.geometry.boundingBox;
    for(const i of indices){
      const elevation=(position.getY(i)-min.y)/(max.y-min.y);
      const top=Math.max(0,normal?.getY(i)??0);
      shade.copy(low).lerp(high,.22+.38*elevation+.32*top).toArray(palette,index);
      index+=3;
    }
  }
  const colors=new T.BufferAttribute(palette,3);
  const slots=[];
  for(let i=0;i<maxEchoes;i++){
    const geometry=new T.BufferGeometry();
    const points=new T.Float32BufferAttribute(new Float32Array(3*count),3);
    points.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position',points);geometry.setAttribute('color',colors);
    const material=new T.PointsMaterial({size:.095,vertexColors:true,transparent:true,depthWrite:false});
    const silhouette=new T.Points(geometry,material);
    silhouette.frustumCulled=false;
    const slot=new T.Group();slot.visible=false;slot.add(silhouette);
    const bladeMaterial=new T.MeshBasicMaterial({color:0xc6f3ea,transparent:true,depthWrite:false});
    const bladeCopies=blades.map(source=>{
      const copy=new T.Mesh(source.geometry,bladeMaterial);
      copy.matrixAutoUpdate=false;slot.add(copy);
      return copy;
    });
    group.add(slot);slots.push({slot,points,material,bladeMaterial,bladeCopies,age:lifetime});
  }
  const stats={active:0,spawned:0,pointsPerEcho:count};
  const last=new T.Vector3(),current=new T.Vector3(),vertex=new T.Vector3();
  let emitting=false;
  function clear(){
    for(const echo of slots){echo.slot.visible=false;echo.age=lifetime;}
    stats.active=0;group.visible=false;emitting=false;
  }
  function begin(){
    clear();stats.spawned=0;
    if(reducedMotion?.matches)return;
    emitting=true;actor.getWorldPosition(last);
  }
  function capture(echo){
    // Update the mesh bind inverse and all animated bones before skinning. Both
    // the captured body and the blade matrix are stored in scene coordinates.
    body.updateWorldMatrix(true,false);body.updateMatrixWorld(true);
    let i=0;
    for(const {mesh,indices} of surfaces){
      for(const k of indices){
        mesh.getVertexPosition(k,vertex).applyMatrix4(mesh.matrixWorld);
        echo.points.setXYZ(i++,vertex.x,vertex.y,vertex.z);
      }
    }
    echo.points.needsUpdate=true;
    echo.bladeCopies.forEach((copy,k)=>{
      copy.matrix.copy(blades[k].matrixWorld);copy.matrixWorldNeedsUpdate=true;
    });
    echo.age=0;echo.slot.visible=true;stats.spawned++;
  }
  function update(dt){
    if(!emitting)return;
    if(reducedMotion?.matches){clear();return;}
    if(!(dt>0))return;
    actor.getWorldPosition(current);
    for(const echo of slots)echo.age+=dt;
    if(stats.spawned<slots.length && current.distanceToSquared(last)>=spacing*spacing){
      capture(slots[stats.spawned]);last.copy(current);
    }
    stats.active=0;
    for(const echo of slots){
      echo.slot.visible=echo.age<lifetime;
      if(!echo.slot.visible)continue;
      const fade=1-echo.age/lifetime;
      echo.material.opacity=.25*fade*fade;echo.bladeMaterial.opacity=.31*fade;
      stats.active++;
    }
    group.visible=stats.active>0;
    if(group.visible){
      parent.updateWorldMatrix(true,false);
      group.matrix.copy(parent.matrixWorld).invert();group.matrixWorldNeedsUpdate=true;
    }
  }
  actor.addEventListener('removed',clear);
  return {begin,update,clear,stats};
}
