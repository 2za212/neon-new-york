// Seven Streets, No. 2. Metres relative to the centre of the surveyed doorway.
// The two suspended lanterns are hung out of the walking line and above the
// existing side of the porch. All the plates batch into the district trim.
type Piece=(x:number,y:number,z:number,w:number,h:number,d:number,finish:number)=>void;
export function decorateQijieli(piece:Piece){
 const enamel=0,brass=1,opal=2,jade=5,porcelain=10,wood=11,seal=12,paper=13,silk=14;
 const soffit=-683.27,wall=-681.11;
 // Stone jambs and a deep, layered lintel.
 for(const side of [-1,1]){
  const x=1.225*side;
  piece(x,-.105,wall,.146,2.35,.203,wood);
  piece(x,.035,wall-.21,.061,2.165,.036,brass);
  for(let j=0;j<3;j++){
   piece(x,-.104+j*.081,wall-.01,.277-j*.038,.078,.28-j*.02,j===1?brass:enamel);
  }
  piece(x,2.086,wall-.058,.241,.094,.216,brass);
  // Only the east return has a recess for a mailbox.
  if(side===1){
   piece(2.395,.249,wall+.074,1.429,.146,.18,wood);
   piece(2.395,.40,wall+.068,1.482,.047,.225,brass);
  }
  // Porch capitals, inlaid gold rails and patterned blue ceramic valance.
  piece(side*4.296,2.462,soffit,.436,.22,.167,enamel);
  for(let k=0;k<3;k++){
   piece(side*(4.211-.093*k),2.331+k*.087,soffit-.011,.464+.18*k,.081,.175,k===1?brass:wood);
  }
  piece(side*2.824,2.513,soffit,2.30,.175,.102,porcelain);
  piece(side*2.824,2.486,soffit-.029,2.32,.027,.111,brass);
  // Lantern brackets sit against the lintel. Full depth returns remain
  // visible when passing them and turning to face the road.
  const cx=side*3.55,cz=soffit+.127;
  piece(cx,2.342,soffit+.018,.048,.208,.067,brass);
  piece(cx,2.277,cz,.307,.073,.283,wood);
  piece(cx,2.237,cz+.045,.398,.043,.373,brass);
  piece(cx,1.687,cz+.045,.386,.55,.373,paper);
  for(let k=0;k<9;k++)piece(cx,1.726+k*.061,cz+.051,.397,.008,.385,wood);
  piece(cx,1.849,cz-.35,.237,.237,.013,seal);
  for(const s of [-1,1])piece(cx+s*.19,1.671,cz-.315,.022,.576,.036,brass);
  piece(cx,1.638,cz+.045,.397,.051,.373,brass);
  piece(cx,1.572,cz,.267,.064,.283,wood);
  piece(cx,1.493,cz-.119,.059,.08,.071,jade);
  for(let k=-2;k<=2;k++)piece(cx+.024*k,1.25+.021*Math.abs(k),cz-.132,.019,.245-.021*Math.abs(k),.038,silk);
 }
 // The canopy projects forward of the nameplate. A separate key strip
 // picks up its edges without obscuring the lettering from a low angle.
 piece(0,2.79,soffit-.041,10.143,.171,.197,wood);
 piece(0,2.936,soffit-.257,10.192,.036,.048,brass);
 piece(0,2.753,soffit-.175,10.154,.033,.143,opal);
 for(let k=-2;k<=2;k++)piece(k*.589,2.796,soffit-.252,.449,.117,.051,porcelain);
}
