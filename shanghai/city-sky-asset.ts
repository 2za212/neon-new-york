import {AssetGuid} from '@forgeax/engine/pack/guid';
import {definePackageId} from '@forgeax/engine/pack/source';

export const citySkyPackage = definePackageId('1ec57429-c654-4ca0-b31a-b90808473ac9');
export const citySkyKey = 'environment/night';
export const citySkyId = AssetGuid.derive(citySkyPackage, citySkyKey);
