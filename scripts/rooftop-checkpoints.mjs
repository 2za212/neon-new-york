import {SITES} from '../shanghai/city-cultivation.js';
import {roofSite} from '../shanghai/rooftop-site.js';
const {x,z}=SITES.terrace;
export const sitOnTerrace=[
 {type:'leaveHome'},{type:'cityMove',id:'terrace',x,z},{type:'cityVisit',id:'terrace',x,z},{type:'ascendRoof'},
 {type:'roofMove',x:roofSite.cushion[0],z:roofSite.cushion[1]},{type:'sitOnRoof'}
];
export const arriveAtTraining=[...sitOnTerrace,{type:'awake'},{type:'roofMove',x,z},{type:'descendRoof'},
 {type:'cityMove',id:'school',x:SITES.school.x,z:SITES.school.z},{type:'cityVisit',id:'school',x:SITES.school.x,z:SITES.school.z},{type:'travel',id:'school'}];
