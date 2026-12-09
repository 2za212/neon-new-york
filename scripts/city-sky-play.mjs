import {readFileSync} from 'node:fs';
import {reviewCity} from './city-components-art-play.mjs';
import starter from './starter-qi-play.mjs';

const {quay}=JSON.parse(readFileSync(new URL('../shanghai/night-views.json',import.meta.url),'utf8'));

export default async function(play){
 const artwork=await reviewCity(play,{
  street:['market','cold','residence'],
  extraStreet:[
   {...quay,id:'riverwalk-weather',name:'riverwalk-weather'},
   {id:'river-weather',name:'river-weather',label:'黄浦江低空望塔',eye:[245,10,256],target:[20,70,396]},
  ],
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
