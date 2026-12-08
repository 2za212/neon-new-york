import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {keepActiveOverrides} from './mesh-overrides.mjs';

const cooked=process.argv[2];
if(!cooked)throw Error('Usage: node scripts/import-city-components.mjs <cooked assets>');

function meshes(metadata){
 return new Map(metadata.subAssets.filter(asset=>asset.kind==='mesh').map(asset=>[asset.name,asset.guid]));
}
const manifest=[];
const names=new Set();
const newFolder='city-components';
for(const folder of ['city','city-near','city-relief','city-voxel',newFolder]){
 const source=path.join(cooked,folder);
 if(!fs.existsSync(source))continue;
 const target=path.join('shanghai',folder);
 fs.mkdirSync(target,{recursive:true});
 const files=fs.readdirSync(source).filter(name=>/^bank-\d+\.glb$/.test(name)).sort();
 for(const name of files){
  const file=path.join(target,name);
  const meta=file+'.meta.json';
  const exists=fs.existsSync(meta);
  const previous=exists?meshes(JSON.parse(fs.readFileSync(meta,'utf8'))):undefined;
  const input=path.join(source,name);
  const same=exists&&fs.existsSync(file)&&fs.statSync(input).size===fs.statSync(file).size&&
   fs.readFileSync(input).equals(fs.readFileSync(file));
  let updated=previous;
  if(!same){
   fs.copyFileSync(input,file);
   const job=spawnSync(process.execPath,['node_modules/@forgeax/engine/dist/bin/forgeax.mjs','asset','import',file,'--root','.','--json'],{encoding:'utf8'});
   if(job.status!==0)throw Error(job.error?.message||job.stderr||job.stdout);
   updated=meshes(keepActiveOverrides(meta));
  }
  if(folder!==newFolder)assert.deepEqual(updated,previous,`Existing mesh IDs changed in ${file}`);
  else for(const [key,guid] of updated){
   assert.ok(/^component_-?\d+_-?\d+$/.test(key)&&!names.has(key),`Invalid component cell ${key}`);
   names.add(key);
   manifest.push({key,guid});
  }
 }
 console.log(`${folder} · ${files.length} banks`);
}
assert.ok(manifest.length,'No building components were imported');
fs.writeFileSync('shanghai/building-component-map.json',JSON.stringify(manifest)+'\n');
for(const file of ['flight-clearance.json','city-district-bytes.json'])fs.copyFileSync(path.join(cooked,file),path.join('shanghai',file));
const signs='shanghai/city/signs.glb';
const signMeta=signs+'.meta.json';
const metadata=()=>JSON.parse(fs.readFileSync(signMeta,'utf8')).subAssets;
const inherited=metadata().filter(asset=>asset.kind!=='mesh');
fs.copyFileSync(path.join(cooked,'city','signs.glb'),signs);
const signImport=spawnSync(process.execPath,['node_modules/@forgeax/engine/dist/bin/forgeax.mjs','asset','import',signs,'--root','.','--json'],{encoding:'utf8'});
if(signImport.status!==0)throw Error(signImport.error?.message||signImport.stderr||signImport.stdout);
const finalAssets=keepActiveOverrides(signMeta).subAssets;
for(const asset of inherited){
 assert.ok(finalAssets.some(after=>after.kind===asset.kind&&after.sourceKey===asset.sourceKey&&after.guid===asset.guid),`Lost signage asset ${asset.sourceKey}`);
}
console.log(`${manifest.length} building component cells`);
