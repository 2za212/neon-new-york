import {it,expect} from 'vitest';
import {buildMaterialSourceCatalog,collectMaterialSources,composeSurfaceSource,materialShaderSourceRoots} from '@forgeax/engine/shader-compiler';
import type {MaterialAsset} from '@forgeax/engine/types';
import {transferredSurface} from '../material-contract.ts';
import productionPack from '../materials.pack.ts';

// Read the real production Pack outputs. The build is pure and has no external
// reads; actual native publication still belongs to the host's cook/play gate.
async function skinnedSurface(){
 const rows=await productionPack.build({packageId:productionPack.packageId} as never);
 if(!rows.ok)throw rows.error;
 return {base:rows.value['material/alpha'] as MaterialAsset,skin:rows.value['material/skinned-alpha'] as MaterialAsset};
}
it('authors a distinct skinned Forward template while preserving the custom Surface slot and shadow pass',async()=>{
 const {base,skin}=await skinnedSurface(),forward=skin.passes!.find(pass=>pass.name==='forward')!,shadow=skin.passes!.find(pass=>pass.name==='shadow-caster')!;
 expect(base.passes!.find(pass=>pass.name==='forward')!.program.module).toBe('forgeax_material::standard');
 expect(forward.program.module).toBe('forgeax_material::pbr-skin');expect(forward.program.moduleSlots?.surface).toBe(transferredSurface);
 expect(shadow.program.module).toBe('forgeax::default-shadow-caster');expect(shadow.program.moduleSlots?.surface).toBe(transferredSurface);
 expect(skin.passes!.every(pass=>(pass.renderState?.tags as Record<string,string>|undefined)?.GeometryVariant==='skinned')).toBe(true);
 expect(forward.renderState?.blend).toEqual(base.passes![0]!.renderState?.blend);expect(forward.renderState?.queue).toBe(3050);
 expect(forward.renderState?.cullMode).toBe('back');expect(forward.renderState?.depthWriteEnabled).toBe(true);
 // This canonical module is the producer's geometry-selection signal; a tag
 // alone leaves the Pack's context at ordinary mesh in SDK 0.4.19.
 expect(skin.passes!.some(pass=>['forgeax::pbr-skin','forgeax_material::pbr-skin'].includes(pass.program.module))).toBe(true);
});
it('composes the real transferred Surface into the engine skin vertex template through the public compiler API',async()=>{
 const engineRoots=materialShaderSourceRoots(),files=await collectMaterialSources([...engineRoots,'shanghai/transferred'],engineRoots);
 const sources=buildMaterialSourceCatalog(files).unwrap();
 const {skin}=await skinnedSurface(),forward=skin.passes!.find(pass=>pass.name==='forward')!;
 const result=composeSurfaceSource({material:'production-transferred-skinned-alpha',pass:forward.name,templateModule:forward.program.module,surfaceModule:forward.program.moduleSlots!.surface,sources,generatedParameters:''}).unwrap();
 expect(result.templateModule).toBe('forgeax_material::pbr-skin');expect(result.surfaceModule).toBe(transferredSurface);
 expect(result.source).toContain('skinTaskBlend');expect(result.source).toContain('in.skinIndex');expect(result.source).toContain('in.skinWeight');
 expect(result.source).toContain('evaluate_surface');expect(result.sourceClosure.length).toBeGreaterThan(1);
},20000);
