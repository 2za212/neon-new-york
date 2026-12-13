import fs from 'node:fs';
const city=JSON.parse(fs.readFileSync('shanghai/city-map.json')),actor=JSON.parse(fs.readFileSync('shanghai/actors/resident.glb.meta.json')).subAssets;
const scene=actor.find(a=>a.kind==='scene').guid,skin=actor.find(a=>a.kind==='skin').guid,clips=Object.fromEntries(actor.filter(a=>a.kind==='animation-clip').map(a=>[a.name,a.guid]));
const refs=[...actor.filter(a=>a.sourceKey!=='material:M_UniformVoxel_Palette'),...city].map(a=>({$asset:a.guid}));fs.writeFileSync('shanghai/asset-ids.ts','export const actor='+JSON.stringify({scene,skin,clips})+' as const;\nexport const cityMeshes='+JSON.stringify(city)+' as const;\nexport const dependencies='+JSON.stringify(refs)+';\n');
