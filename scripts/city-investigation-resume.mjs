import playGolden from './golden-play.mjs';
import {resolve} from 'node:path';
export default play=>playGolden(play,{lightning:true,coop:false,cityMaterials:true,continueFile:resolve('artifacts/全城修行验收/调查线筑基接续.json')});