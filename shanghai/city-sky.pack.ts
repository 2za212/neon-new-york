import {definePack} from '@forgeax/engine/pack/source';
import {ok} from '@forgeax/engine/types';
import {cityNightTextures} from './city-night-light.ts';
import {citySkyKey,citySkyPackage} from './city-sky-asset.ts';
import {nightSky} from './night-sky.ts';

export default definePack({
  schemaVersion: '2.0.0',
  packageId: citySkyPackage,
  build: () => ok({[citySkyKey]:nightSky(cityNightTextures().sample)})
});
