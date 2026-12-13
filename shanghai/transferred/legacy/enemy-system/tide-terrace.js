import * as T from 'three';

// One rigid batch per finish. Shapes are built outside the playable rectangle.
// Negative Z is the end of the practice court and the freight line.
export function dressTerrace(scene,freight=false){
  const palette={
    stone:['#314063'], jade:['#225476'], blue:['#16213e'], brass:['#a06140'],
    shade:['#192b51',.17],far:['#463659',.24],window:['#678edd',.53],
    peach:['#ff9051',1.84], ivory:['#ffde90',1.62], lantern:['#ff3a53',1.9],
    cyan:['#1ceaf5',1.75], plum:['#922859',.32], cherry:['#f35f85',.58]
  };
  let seed=freight?47:291;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const group=new T.Group();group.name=freight?'浦江 · 灯火码头':'七街大厦 · 问星台';
  scene.add(group);
  const batches=new Map(),unit=new T.BoxGeometry(),tau=2*Math.PI;
  function box(key,x,y,z,w,h,d,roll=0,yaw=0){
    if(!batches.has(key))batches.set(key,{positions:[],normals:[],index:[]});
    const g=batches.get(key),offset=g.positions.length/3;
    const a=Math.cos(roll),b=Math.sin(roll),c=Math.cos(yaw),s=Math.sin(yaw);
    const {position,normal}=unit.attributes;
    for(let i=0;i<position.count;i++){
      const u=position.getX(i)*w,v=position.getY(i)*h,r=position.getZ(i)*d,t=u*a-v*b;
      g.positions.push(x+t*c+r*s,y+u*b+v*a,z+r*c-t*s);
      const m=normal.getX(i),n=normal.getY(i),k=normal.getZ(i),l=m*a-n*b;
      g.normals.push(l*c+k*s,m*b+n*a,k*c-l*s);
    }
    for(const id of unit.index.array)g.index.push(id+offset);
  }
  const origin=freight?-21:0;
  for(let tier=0;tier<2;tier++){
    const count=tier?51:32;
    for(let i=0;i<count;i++){
      const a=(i+.31)*tau/count,radius=43+30*tier+random()*11;
      const x=radius*Math.sin(a),z=origin-radius*Math.cos(a)*(freight?1.72:1);
      const w=3.2+random()*4,h=(.37+random()*.62)*(tier?39:23);
      if(!freight&&Math.abs(x)<13&&z<0)continue;
      const mat=tier?'far':'shade';
      box(mat,x,h*.5-1,z,w,h+2,w*.88);
      box('blue',x,h+.69,z,w*.8,1.39,w*.68);
      box(i%3?'window':'lantern',x,h+.05,z,w+.12,.135,w*.88+.12);
      if(i%3===1){
        box('blue',x,h+2,z,.22,4,.22);box('lantern',x,h+4.1,z,.24,.27,.24);
      }
      const side=Math.abs(z-origin)>Math.abs(x),sx=x<0?1:-1,sz=z<origin?1:-1;
      for(let j=2;j<h-1;j+=1.36){
        if(random()<.37)continue;
        const light=random()<.14?'peach':'window',stop=random()<.3;
        box(light,x+(side?(stop?w*.18:0):sx*w*.503),j,z+(side?sz*w*.443:0),side?w*(stop?.37:.82):.092,.17,side?.081:w*.69);
      }
      if(!tier&&i%4!==0)box(i%3?'cyan':'lantern',x+sx*w*.498,h*.54,z+sz*w*.439,.15,h*.74,.15);
    }
  }
  if(freight){
    for(const z of [-6,-28]){
      for(const side of [-1,1]){
        const x=side*5.36;
        box('cyan',x,3.04,z+.77,.114,5.85,.08);
        for(let j=0;j<5;j++)box('peach',side*(6+j*.63),4.21,z+.69,.27,.72,.1,-side*.41);
        box('shade',side*9.2,8.9,z,1.23,7.7,1.52);
        box('lantern',side*9.2,13.02,z,.49,.63,.55);
        for(let i=0;i<7;i++)box('ivory',side*9.2,6.7+i*.86,z+.82,.84,.1,.12);
      }
      box('blue',0,11.8,z,21,1.1,1.1);
      box('peach',0,11.58,z+.64,21,.18,.09);
      box('cyan',0,6.32,z+.89,9.87,.082,.12);
    }
  }
  if(!freight){
    // A paired, graduated astrolabe behind the three eaves of the north gate.
    const cy=12.56;
    for(let i=0;i<96;i++){
      const a=i*tau/96,c=Math.cos(a),s=Math.sin(a);
      for(const [r,t,m] of [[6.42,.45,'brass'],[6.23,.142,'ivory'],[7.95,.078,'peach'],[5.47,.079,'cyan']]){
        if(r===5.47&&i%12<3)continue;
        box(m,r*c,cy+r*s,-31.4+r*.021,t,r*.066,.13,a);
      }
      if(i%2===0)box(i%6?'peach':'ivory',7.12*c,cy+7.12*s,-31,.25+(i%6===0?.6:0),i%6?.064:.18,.17,a);
    }
    for(let i=0;i<3;i++){
      const l=13.3-3*i,y=6.94+i*1.37;
      box('blue',0,y-.59,-27,l-2,1.7,2.1);
      box('brass',0,y-.38,-25.87,l-2.2,.16,.18);
      box('jade',0,y,-27,l,.31,3.75);
      box('peach',0,y-.15,-25.07,l,.088,.12);
      for(const sign of [-1,1])for(let j=0;j<4;j++){
        const h=y+.083*j*j;
        box('blue',(l*.5+j*.49)*sign,h,-27,.54,.33,3.72);
        box('ivory',(l*.5+j*.49)*sign,h-.15,-25.08,.5,.064,.14);
      }
      for(let k=-3;k<=3;k++)box(k?'peach':'lantern',k*(l-3)/7,y-.91,-25.85,.34,.56,.16);
    }
    for(let side=0;side<4;side++){
      const phi=side*Math.PI/2,c=Math.cos(phi),s=Math.sin(phi),radius=side%2?23.29:26.26;
      const put=(key,u,y,z,w,h,d)=>box(key,u*c-z*s,y,1.5-u*s-z*c,w,h,d,0,phi);
      for(let i=-4;i<=4;i++){
        const u=i*5;
        put('blue',u,1.31,radius-.331,4.99,2.32,.12);
        put('jade',u,1.49,radius-.432,4.62,1.69,.111);
        put('brass',u,2.35,radius-.452,4.86,.16,.17);
        put(i%2?'peach':'cyan',u,.32,radius-.46,4.72,.067,.18);
        put('blue',u,2.47,radius+.63,.77,5.26,.87);
        put('brass',u,4.37,radius+.55,.91,.28,1.05);
        put('jade',u,5.21,radius+.57,1.71,.26,1.98);
        put('ivory',u,5.08,radius+.58,1.59,.075,1.94);
        put('lantern',u,4.72,radius+.58,.62,.52,.92);
        if(i===0||Math.abs(i)===4)continue;
        if(i%2===0){
          for(let k=0;k<4;k++)put('blue',u+k*.48,3.18+k*.86,radius+2.8,.77,1.39,.76);
          for(let k=0;k<33;k++){
            const a=random()*tau,r=3.05*Math.sqrt(random());
            put(k%4?'plum':'cherry',u+1+Math.cos(a)*r,6.47+random()*1.59-.32*r,radius+3.44+Math.sin(a)*r*.8,.91+random()*.87,.51+random()*.51,1.28);
          }
        }
      }
    }
    for(const x of [-7,7]){
      for(const side of [-1,1]){
        box('brass',x+side*1.17,.92,-1.5,.12,1.84,3.71);
        box('jade',x,.97,-1.5+1.82*side,2.21,1.49,.08);
        for(let i=-2;i<=2;i++)box(i?'stone':'peach',x+i*.38,1.09,-1.5+1.88*side,.135,i?.92:1.3,.054);
      }
      box('cyan',x,1.86,-1.5,2.68,.046,3.66);
    }
  }else{
    for(const sign of [-1,1])for(const z of [-8,-34,-61]){
      const x=sign*25.6;
      box('blue',x,9,z,1.75,19,2.2);
      for(let i=-1;i<=1;i++)box('brass',x+i*.23,18.93+i*.44,z,13,1,.87);
      box('peach',x,18.41,z,12.74,.095,.98);
      box('lantern',x,20.7,z,.36,1,.36);
      for(let i=0;i<4;i++)box('cyan',x-sign*.91,5+i*2,z,.12,1.56,.23);
    }
  }
  unit.dispose();
  for(const [key,g] of batches){
    const [color,power]=palette[key],geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(g.positions,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(g.normals,3));
    geometry.setIndex(g.index);
    const mat=new T.MeshStandardMaterial({color,roughness:.64,metalness:.16,emissive:color,emissiveIntensity:power??.036});
    const mesh=new T.Mesh(geometry,mat);mesh.name='江城 · '+key;group.add(mesh);
  }
  return group;
}
