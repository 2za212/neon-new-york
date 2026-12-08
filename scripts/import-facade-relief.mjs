import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {keepActiveOverrides} from './mesh-overrides.mjs';

const voxel=process.argv.includes('--voxel');
const folder=voxel?'shanghai/city-voxel':'shanghai/city-relief';
const pattern=voxel?/^voxel_-?\d+_-?\d+$/:/^relief_-?\d+_-?\d+$/;
const manifest=voxel?'shanghai/voxel-frontage-map.json':'shanghai/facade-relief-map.json';
const entries=[];
const keys=new Set();
for(const name of fs.readdirSync(folder).filter(name=>/^bank-\d+\.glb$/.test(name)).sort()){
  const file=path.join(folder,name);
  const job=spawnSync(process.execPath,['node_modules/@forgeax/engine/dist/bin/forgeax.mjs','asset','import',file,'--root','.','--json'],{encoding:'utf8'});
  if(job.status!==0)throw Error(job.error?.message||job.stderr||job.stdout);
  const metadata=keepActiveOverrides(file+'.meta.json');
  for(const asset of metadata.subAssets){
    if(asset.kind!=='mesh')continue;
    if(!pattern.test(asset.name)||keys.has(asset.name))throw Error('Invalid wall tile '+asset.name);
    keys.add(asset.name);
    entries.push({key:asset.name,guid:asset.guid});
  }
}
if(!entries.length)throw Error('No surveyed exterior meshes were imported');
fs.writeFileSync(manifest,JSON.stringify(entries)+'\n');
console.log('Imported '+entries.length+' exterior mesh tiles');
