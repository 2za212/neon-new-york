import assert from 'node:assert/strict';
import reviewResidence from './residence-review.mjs';
import reviewCity from './city-real-light-play.mjs';

export default async function(play) {
 const residence=await reviewResidence(play,{continueTour:true,opening:true,skipIntro:true});
 assert.ok(residence.animated&&residence.exitReached,'Residence walk and exit need visible movement');
 const city=await reviewCity(play);
 return {residence,city};
}
