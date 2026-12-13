import assert from 'node:assert/strict';
import reviewEntryAndLanding from './city-entry-and-landing-play.mjs';
import {reviewMobileAuto,reviewUtilityRoofCamera} from './city-real-light-play.mjs';

export default async function(play){
 const standard=await reviewEntryAndLanding(play);
 assert.equal(standard.city.street.graphics.fullPresentation,true);
 let roof,mobile;
 await play.step('屋顶设备旁镜头避让',async()=>{roof=await reviewUtilityRoofCamera(play);});
 await play.step('移动端自动画质与触屏步行',async()=>{mobile=await reviewMobileAuto(play);});
 return {standard,roof,mobile};
}
