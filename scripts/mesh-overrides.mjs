import fs from 'node:fs';
import {AssetGuid} from '@forgeax/engine/pack/guid';
const tileNamespace=AssetGuid.parse('8f477248-b669-4a9c-ada8-bfb5a49ecd32').value;
export function keepActiveOverrides(file) {
 const meta=JSON.parse(fs.readFileSync(file,'utf8'));
 const sources=new Set(meta.sourceOverrideDescriptors?.map(item=>item.sourceKey));
 for(const key of Object.keys(meta.sourceOverrides||{}))if(!sources.has(key))delete meta.sourceOverrides[key];
 // A chunk can change when neighbouring tiles grow. Its mesh identity belongs to the tile.
 for(const item of meta.subAssets)if(item.kind==='mesh')item.guid=AssetGuid.format(AssetGuid.derive(tileNamespace,'city/'+item.name));
 fs.writeFileSync(file,JSON.stringify(meta,null,2)+'\n');
 return meta;
}


