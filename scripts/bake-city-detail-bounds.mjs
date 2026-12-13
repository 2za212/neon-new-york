import fs from 'node:fs';

const project=new URL('../',import.meta.url);
const sources=['components','relief','voxel'];
const bounds={};
for(const kind of sources){
 const folder=new URL('shanghai/city-'+kind+'/',project);
 for(const file of fs.readdirSync(folder).filter(name=>/^bank-\d+\.glb$/.test(name))){
  const path=new URL(file,folder);
  const fd=fs.openSync(path,'r');
  let document;
  try{
   const header=Buffer.alloc(20);
   fs.readSync(fd,header,0,20,0);
   if(header.toString('ascii',0,4)!=='glTF'||header.toString('ascii',16,20)!=='JSON')
    throw Error('Unexpected city mesh bank: '+path.pathname);
   const json=Buffer.alloc(header.readUInt32LE(12));
   fs.readSync(fd,json,0,json.length,20);
   document=JSON.parse(json);
  }finally{fs.closeSync(fd);}
  for(const mesh of document.meshes){
   const [primitive,...extra]=mesh.primitives;
   if(!primitive||extra.length||bounds[mesh.name])throw Error('Invalid detail cell: '+mesh.name);
   const position=document.accessors[primitive.attributes.POSITION];
   const count=document.accessors[primitive.indices].count/3;
   if(!position.min||!position.max||!Number.isInteger(count))throw Error('No geometry bounds for '+mesh.name);
   // Round outwards to keep the table small while conservatively covering eaves.
   bounds[mesh.name]=[...position.min.map(Math.floor),...position.max.map(Math.ceil),count];
  }
 }
}
const rows=Object.keys(bounds).sort().map(key=>JSON.stringify(key)+':'+JSON.stringify(bounds[key]));
fs.writeFileSync(new URL('shanghai/architecture-cell-bounds.json',project),'{\n'+rows.join(',\n')+'\n}\n');
console.log('Baked 3D bounds for '+rows.length+' architectural detail cells');
