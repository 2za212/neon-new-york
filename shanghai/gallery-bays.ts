// A recessed residential loggia, industrial catwalk or civic lift gallery.
// All offsets are in the oriented coordinates of a surveyed roof edge.
// Model the occupied bay only. Keep its service edge below the roof and
// above doors, and outside the reserved corner, sign and riser strips.
export function gallery(zone:number,seed:number,side:number,y:number,len:number){
 if(y<10.6||len<8.6||seed%7===4)return;
 const civic=zone===2,signal=zone===5,home=zone===0||zone===6;
 if(y>23){
  if(side!==seed%4)return;
 }else if(side%2!==seed%2||side===(seed+2)%4&&seed%3!==0)return;
 const left=-(len*.5)+(y>19&&seed%3===0||y>30?3.12:1.41);
 const right=len*.5-1.46;
 const span=right-left;
 if(span<4.04)return;
 const proportion=home?.56+.18*(seed%3):signal?.35:civic?.61:.94;
 const width=Math.max(3.3,Math.min(span*proportion,home?11.2:signal?5.25:18.54));
 const x=left+(span-width)*((seed>>4)%5)*.25;
 const drop=Math.min(y-5.25,home?6.75:signal?29.4:civic?22.4:9.44);
 const height=home?2.19:signal||civic?drop-1.22:1.81;
 const low=home||!signal&&!civic?Math.max(5.24-y,-3.23-(seed%3)*2.97):-drop;
 const high=low+height;
 const depth=home?.59:signal?.38:civic?.46:.52;
 return {x,width,low,high,depth,style:home?203:civic?204:signal?205:206,tag:zone*128+seed%128};
}
