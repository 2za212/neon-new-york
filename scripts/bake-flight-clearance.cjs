// Bake a conservative column height from the shipped city, in 1.5-metre cells at 1/16 metre precision.
const fs = require('node:fs');
const path = require('node:path');
const encodeHeightmap = require('./encode-heightmap.cjs');
const step = 1.5, x = -2202, z = -1353, w = 2936, h = 1938;
const heights = new Uint16Array(w * h);
const city = path.join(__dirname, '../shanghai/city');

for (const name of fs.readdirSync(city).filter(file => file.endsWith('.glb'))) {
 const buf = fs.readFileSync(path.join(city, name));
 const jsonBytes = buf.readUInt32LE(12);
 const doc = JSON.parse(buf.toString('utf8', 20, 20 + jsonBytes));
 const start = 28 + jsonBytes;
 const access = index => {
  const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
  return [start + (view.byteOffset || 0) + (a.byteOffset || 0), a.count, a.componentType];
 };
 for (const mesh of doc.meshes) {
  if (mesh.name.startsWith('tile_moving-')) continue;
  for (const part of mesh.primitives) {
   const [position] = access(part.attributes.POSITION);
   const [index,count,fmt] = access(part.indices);
   const size = fmt === 5123 ? 2 : 4;
   const point = i => position + 12 * (size === 2 ? buf.readUInt16LE(index+i*size) : buf.readUInt32LE(index+i*size));
   for (let i=0;i<count;i+=3) {
    const a=point(i), b=point(i+1), c=point(i+2);
    const ay=buf.readFloatLE(a+4),by=buf.readFloatLE(b+4),cy=buf.readFloatLE(c+4);
    if(Math.max(ay,by,cy)<2.75)continue;
    const ax=buf.readFloatLE(a),az=buf.readFloatLE(a+8),bx=buf.readFloatLE(b),bz=buf.readFloatLE(b+8),cx=buf.readFloatLE(c),cz=buf.readFloatLE(c+8);
    const determinant=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
    if(Math.abs(determinant)<.01)continue;
    const minX=Math.max(0,Math.floor((Math.min(ax,bx,cx)-x)/step)),maxX=Math.min(w-1,Math.floor((Math.max(ax,bx,cx)-x)/step));
    const minZ=Math.max(0,Math.floor((Math.min(az,bz,cz)-z)/step)),maxZ=Math.min(h-1,Math.floor((Math.max(az,bz,cz)-z)/step));
    for(let row=minZ;row<=maxZ;row++)for(let col=minX;col<=maxX;col++){
     const dx=x+(col+.5)*step-cx,dz=z+(row+.5)*step-cz;
     const u=((bz-cz)*dx+(cx-bx)*dz)/determinant;
     const v=((cz-az)*dx+(ax-cx)*dz)/determinant;
     const q=1-u-v;
     if(Math.min(u,v,q)<-.012)continue;
     const elevation=Math.round((u*ay+v*by+q*cy)*16);
     if(elevation>heights[row*w+col])heights[row*w+col]=elevation;
    }
   }
  }
 }
}
const hi=Uint8Array.from(heights,v=>v>>8),lo=Uint8Array.from(heights,v=>v&255);
fs.writeFileSync(path.join(__dirname,'../shanghai/flight-clearance.json'),JSON.stringify({x,z,w,h,step,hi:encodeHeightmap(hi),lo:encodeHeightmap(lo)})+'\n');
