import {reviewCity} from './city-components-art-play.mjs';
import starter from './starter-qi-play.mjs';

export default async function(play){
 const artwork=await reviewCity(play,{
  street:['food','market','communications','shikumen','warehouse','cold','residence'],
  roofs:['pearl-skyline'],
 });
 await play.page.evaluate(()=>{
  const url=new URL(location.href);
  url.hash='';
  history.replaceState(null,'',url);
 });
 const opening=await starter(play);
 return {views:artwork.views,opening};
}
