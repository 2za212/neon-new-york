// A three-dimensional lantern fish. Axes in the carving grid run from nose
// to tail (i), up (j) and across the body (k). Carve the whole fish first so
// fins and scales can share faces, then merge exposed coplanar rectangles.
type Triple=[number,number,number];
type Face={origin:Triple;axis:number;side:number;w:number;h:number;style:number};
type XYZ={push(x:number,y:number,z:number):void};
type ST={push(x:number,y:number):void};
export type KoiBuffers={
 position:XYZ&{readonly length:number};normal:XYZ;uv:ST;uv1:ST;indices:number[]
};

const ivory=210,tangerine=211,vermilion=212,apricot=213,gold=214,pearl=215,ink=216,gill=217;
const lengthCells=62;
const silhouettes=new Map<number,Face[]>();

function carve(step:number){
 const sx=64/step,sy=36/step,sz=32/step;
 const shape=[sx,sy,sz],stride=[1,sx,sx*sy],origin=[4,16,16];
 const voxels=new Uint8Array(sx*sy*sz);
 const quant=(p:number,i:number)=>Math.floor((p+origin[i]!)/step);
 function cell(i:number,j:number,k:number,style:number){
  const x=quant(i,0),y=quant(j,1),z=quant(k,2);
  if(x<0||y<0||z<0||x>=sx||y>=sy||z>=sz)throw RangeError('Koi outside carving grid');
  voxels[x+y*sx+z*sx*sy]=style;
 }
 function strip(i:number,j:number,centre:number,half:number,style:number){
  for(let k=centre-half;k<=centre+half;k++)cell(i,j,k,style);
 }
 // Width and depth taper independently. The narrow peduncle rises toward
 // the flaring caudal fin. The two flanks have different vermilion saddles.
 const sections:Triple[]=[
  [-3,1,1],[-4,3,2],[-5,4,4],[-5,5,5],[-6,5,6],[-6,6,6],[-7,6,7],
  [-7,7,7],[-7,7,7],[-7,7,8],[-7,8,8],[-8,8,8],[-8,8,8],[-8,8,8],
  [-8,8,8],[-8,8,8],[-8,8,8],[-8,7,8],[-8,7,7],[-7,7,7],[-7,7,7],
  [-7,6,7],[-7,6,6],[-7,6,6],[-6,5,6],[-6,5,5],[-6,5,5],[-6,4,4],
  [-5,4,4],[-5,4,4],[-4,4,3],[-4,4,3],[-3,4,3],[-2,4,2],[-1,5,2],
  [0,5,2],[1,6,2],[2,6,2],[2,7,2]
 ];
 for(let i=0;i<sections.length;i++){
  const [belly,back,depth]=sections[i]!;
  for(let j=belly;j<=back;j++){
   const ring=(j-(belly+back)/2)/((back-belly)/2+.44);
   const d=Math.max(1,Math.round(depth*Math.sqrt(1-ring*ring)));
   for(let k=-d;k<=d;k++){
    const u=i+(k<0?1:0),v=j+Math.round(.092*k);
    const crown=.95*(i-6)**2+(v-5)**2<39;
    const shoulder=.80*(u+.52*v-18)**2+.63*(v-4)**2<24;
    const saddle=.78*(u-.56*v-27)**2+(v-3)**2<16;
    let style=ivory;
    if(crown||shoulder||saddle||i>=34)style=j>=back-1?apricot:j<1?vermilion:tangerine;
    if((i-9)**2+(j+3)**2<5||(u-23)**2+(v-3)**2<4)style=tangerine;
    if(i<2&&j===-2)style=gill;
    cell(i,j,k,style);
   }
  }
 }
 for(const side of [-1,1]){
  // Raised, square iris in a cut-corner gold bezel. Give the glint its
  // own voxel even on the smaller fish so that the pupil stays readable.
  const mid=step===1?6:6.5;
  for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){
   if(Math.abs(u)+Math.abs(v)>3)continue;
   const style=Math.max(Math.abs(u),Math.abs(v))===2?gold:ink;
   for(let k=4;k<=8;k++)cell(mid+step*u,1+step*v,side*k,style);
  }
  cell(mid-step*(step===1?1:0),1+step*(step===1?1:0),side*8,pearl);
  // A crescent gill cap and the two pectoral fins, swept down and back.
  for(let j=0;j<8;j++){
   const edge=10+Math.round(1.45*Math.sin(.5*j));
   for(let k=7;k<=9;k++)cell(edge,3-j,side*k,j<5?gill:apricot);
  }
  for(let i=0;i<14;i++){
   const count=1+Math.round(3.7*Math.sin(i*.225));
   for(let j=0;j<count;j++){
    const y=-2-Math.round(i*.73)-j;
    const k=side*(8+Math.round(i*.38));
    strip(12+i,y,k,1,i>=12?pearl:j===0?gold:j<3?tangerine:vermilion);
   }
  }
  // The fine barbels arch forward before turning down and back. A short
  // horizontal step joins each vertical drop, avoiding detached beads.
  const curl=[[-1,-2],[-2,-2],[-3,-3],[-3,-5],[-2,-7],[-1,-8],[1,-9],[3,-9],[4,-8]];
  let i=0,j=-2;
  cell(i,j,side*2,gold);
  for(const [tx,ty] of curl as [number,number][]){
   while(i!==tx){i+=Math.sign(tx-i);cell(i,j,side*2,gold);}
   while(j!==ty){j+=Math.sign(ty-j);cell(i,j,side*2,gold);}
  }
 }
 // The dorsal comb and ventral fin are narrow in plan and ribbed in profile.
 for(let i=0;i<17;i++){
  const base=sections[10+i]![1],h=1+Math.round(4*Math.sin(i*.204));
  for(let j=0;j<h;j++)strip(10+i,base+j,0,1,j===h-1||i%4===0?gold:tangerine);
 }
 for(let i=0;i<10;i++){
  const y=sections[22+i]![0];
  for(let j=0;j<1+Math.round(3.8*Math.sin(i*.32));j++)
   strip(22+i,y-j,0,1,i>7?pearl:j<2?vermilion:apricot);
 }
 // Separate lobes bow out in opposing directions in depth. The upper
 // streamer lifts in a shallow S while the lower fork trails below it.
 for(let i=0;i<=21;i++){
  const mid=4+Math.round(i*.34+3.1*Math.sin(i*.157));
  const spread=1+Math.round(4.4*Math.sin(i*.142));
  const depth=Math.round(2.85*Math.sin(i*.20));
  for(let j=-spread;j<=spread;j++){
   const edge=j===spread||j===-spread;
   const style=i>=19?pearl:edge?gold:(j+i+43)%6===0?apricot:j<0?vermilion:tangerine;
   strip(37+i,mid+j,depth,1,style);
  }
 }
 for(let i=0;i<=19;i++){
  const mid=4-Math.round(i*.54+2.8*Math.sin(i*.22));
  const spread=1+Math.round(4.84*Math.sin(i*.164));
  for(let j=0;j<spread;j++){
   const style=i>=17?pearl:j===0||j===spread-1?gold:j===2?vermilion:tangerine;
   strip(37+i,mid-j,-Math.round(2*Math.sin(i*.19)),1,style);
  }
 }
 return skin(voxels,shape,stride,origin,step);
}

function skin(voxels:Uint8Array,shape:number[],stride:number[],offset:number[],step:number){
 const result:Face[]=[];
 const mask=new Uint8Array(64*36);
 for(let axis=0;axis<3;axis++){
  const b=(axis+1)%3,c=(axis+2)%3;
  const D=shape[axis]!,W=shape[b]!,H=shape[c]!;
  const dz=stride[axis]!,dx=stride[b]!,dy=stride[c]!;
  for(const side of [-1,1])for(let z=0;z<D;z++){
   const edge=z+side<0||z+side>=D;
   let filled=false;
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=z*dz+y*dy+x*dx;
    const kind=voxels[i]!;
    if(!kind||(!edge&&voxels[i+side*dz]))continue;
    mask[y*W+x]=kind;filled=true;
   }
   if(!filled)continue;
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const p=y*W+x,style=mask[p]!;
    if(!style)continue;
    let w=1,h=1;
    while(x+w<W&&mask[p+w]===style)w++;
    outer:while(y+h<H){
     for(let u=0;u<w;u++)if(mask[p+h*W+u]!==style)break outer;
     h++;
    }
    for(let v=0;v<h;v++)mask.fill(0,p+v*W,p+v*W+w);
    const origin:Triple=[0,0,0];
    origin[axis]=(z+(side>0?1:0))*step-offset[axis]!-.5;
    origin[b]=x*step-offset[b]!-.5;
    origin[c]=y*step-offset[c]!-.5;
    result.push({origin,axis,side,w:w*step,h:h*step,style});
   }
  }
 }
 return result;
}

// Length is the nominal nose-to-streamer span in metres. The bounding
// envelope of the light motes extends slightly beyond the carved sculpture.
// Yaw 0 faces +X. Increasing yaw turns the head towards +Z.
export function emitKoi(out:KoiBuffers,x:number,y:number,z:number,yaw:number,length:number,phase=0){
 if(!Number.isFinite(length)||length<=0)throw RangeError('Koi length must be positive');
 const step=length>=2.25?1:2;
 let mesh=silhouettes.get(step);
 if(!mesh){mesh=carve(step);silhouettes.set(step,mesh);}
 const {position,normal,uv,uv1,indices}=out;
 const metre=length/lengthCells,co=Math.cos(yaw),si=Math.sin(yaw);
 const normals:Triple[]=[[-co,0,-si],[0,1,0],[si,0,-co]];
 function face(origin:Triple,axis:number,side:number,w:number,h:number,style:number,tag:number){
  const b=(axis+1)%3,c=(axis+2)%3,start=position.length/3;
  const [nx,ny,nz]=normals[axis]!;
  for(let t=0;t<4;t++){
   const u=(t&1)*w,v=(t>>1)*h;
   const i=origin[0]+(b===0?u:c===0?v:0);
   const j=origin[1]+(b===1?u:c===1?v:0);
   const k=origin[2]+(b===2?u:c===2?v:0);
   const a=(27.5-i)*metre,d=k*metre;
   position.push(x+co*a+si*d,y+j*metre,z+si*a-co*d);
   normal.push(side*nx,side*ny,side*nz);
   // Local voxel coords remain continuous across greedy face boundaries.
   uv.push(i,j);uv1.push(style,tag);
  }
  if(side>0)indices.push(start,start+1,start+2,start+2,start+1,start+3);
  else indices.push(start,start+2,start+1,start+2,start+3,start+1);
 }
 for(const f of mesh)face(f.origin,f.axis,f.side,f.w,f.h,f.style,phase);
 // A staggered fan of luminous motes, brighter nearest the tail. Their
 // individual phases drift in the shader, never by rebuilding the mesh.
 const count=step===1?33:9;
 for(let p=0;p<count;p++){
  const t=(p+.5)/count;
  const offset=phase+p*2.39996323;
  const i=-7+t*70;
  const j=(p%2?1:-1)*(10.6+4*Math.sin(1.11*p)**2)+(t>.54?2:0);
  const k=Math.sin(offset)*7.4;
  const size=(.37+.59*(.5+.5*Math.cos(1.73*p)))*step;
  const low:Triple=[i-size*.5,j-size*.5,k-size*.5];
  for(let axis=0;axis<3;axis++){
   face(low,axis,-1,size,size,p%3?218:219,offset);
   low[axis]=low[axis]!+size;
   face(low,axis,1,size,size,p%3?218:219,offset);
   low[axis]=low[axis]!-size;
  }
 }
}
