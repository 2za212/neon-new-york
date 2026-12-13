import {definePackageId} from '@forgeax/engine/pack/source';
import {AssetGuid} from '@forgeax/engine/pack/guid';
export const packageId=definePackageId('8f477248-b669-4a9c-ada8-bfb5a49ecd32');
export const names=['facades','river','reflection','sky','street-cast','district-trim'] as const;
export const surfaceId=(name:typeof names[number])=>AssetGuid.derive(packageId,'material/'+name);
export const surfaceRefs=names.map(n=>({$asset:AssetGuid.format(surfaceId(n))}));
