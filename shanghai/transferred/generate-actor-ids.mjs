// Run after `forgeax asset import`; source .meta.json owns every identity.
import fs from 'node:fs';
import path from 'node:path';
const here=path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/,'$1'));
const folder=path.join(here,'actors'),read=file=>JSON.parse(fs.readFileSync(path.join(folder,file),'utf8'));
const definitions={},gltfs={},textures={},audio={},references=new Set();
const sourceNames=new Map(read('player.sources.json').map(row=>[row.key,row]));
for(const file of ['player','CyberRat','HoundKing','Nemesis','OldZhuo','RecyclingBoss','ThunderSpider','sword','sword-preview','effects/circle_slash']){
 const meta=read(file+'.glb.meta.json'),sub=meta.subAssets,scene=sub.find(s=>s.kind==='scene');
 if(!scene)throw Error('Missing native scene '+file);
 for(const item of sub)references.add(item.guid);
 const clips=sub.filter(s=>s.kind==='animation-clip').map(s=>({guid:s.guid,name:sourceNames.get(s.name)?.name??s.name,key:s.name}));
 definitions[file]={scene:scene.guid,clips};
 if(file==='player'){
  for(const clip of clips){const row=sourceNames.get(clip.key);gltfs[row.path.slice(2)]={actor:file,clip:clip.key};}
 }else if(file==='sword')gltfs['ue-rapier/sword.glb']={actor:file};
 else if(file==='sword-preview')gltfs['combat-skills/sword-preview.glb']={actor:file};
 else if(file==='effects/circle_slash')gltfs['ue-rapier/effects/circle_slash.glb']={actor:file};
 else gltfs['enemy-system/assets/'+file+'.glb']={actor:file};
}
for(const file of fs.readdirSync(path.join(folder,'effects')).filter(f=>f.endsWith('.png.meta.json')||f.endsWith('.wav.meta.json'))){
 const meta=read('effects/'+file),asset=meta.subAssets.find(s=>s.kind==='texture'||s.kind==='audio');
 if(!asset)throw Error('Missing source subasset '+file);
 references.add(asset.guid);(asset.kind==='texture'?textures:audio)['ue-rapier/effects/'+file.slice(0,-10)]=asset.guid;
}
for(const file of fs.readdirSync(path.join(folder,'fulton')).filter(f=>f.endsWith('.png.meta.json'))){
 const meta=read('fulton/'+file),asset=meta.subAssets.find(s=>s.kind==='texture');
 if(!asset)throw Error('Missing Fulton texture subasset '+file);
 references.add(asset.guid);textures['city-surfaces/fulton/'+file.slice(0,-10)]=asset.guid;
}
const out='// Generated from actor source Meta by generate-actor-ids.mjs; do not invent GUIDs.\n'+
 'export const actorAssets = '+JSON.stringify(definitions,null,2)+' as const;\n'+
 'export const actorGLTFPaths = '+JSON.stringify(gltfs,null,2)+' as const;\n'+
 'export const actorTexturePaths = '+JSON.stringify(textures,null,2)+' as const;\n'+
 'export const actorAudioPaths = '+JSON.stringify(audio,null,2)+' as const;\n'+
 'export const actorDependencies = '+JSON.stringify([...references].sort().map(guid=>({$asset:guid})),null,2)+';\n';
fs.writeFileSync(path.join(here,'assets-ids.ts'),out);
console.log(JSON.stringify({actors:Object.keys(definitions).length,clips:Object.values(definitions).reduce((n,d)=>n+d.clips.length,0),textures:Object.keys(textures).length,audio:Object.keys(audio).length,dependencies:references.size}));
