import type {AssetRegistry} from '@forgeax/engine/assets-runtime';
import type {AssetGuid} from '@forgeax/engine/pack/guid';

export async function loadStreamedCityMesh(assets:AssetRegistry,guid:AssetGuid){
 // Source-loaded identities are pinned for the registry's lifetime. A streamed
 // tile owns a disposable runtime mesh made from the same published geometry.
 const geometry=(await assets.readMeshGeometry(guid)).unwrap();
 const submeshes=geometry.submeshes.map(section=>({...section,materialSlot:0}));
 return assets.create({...geometry,kind:'mesh',submeshes,materialSlots:[{slotName:'city-surface'}]}).unwrap();
}
