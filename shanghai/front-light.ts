// Rows follow occupied-fronts and the existing 64-plate street type atlas.
// Only the glazing rebate is available for an illuminated transom. Leave
// shutters, narrow bays and flats alone. Colour IDs also select the spill.
const captions=[
 [42,54,46],[63,62,63],[41,63,41],[60,60,57],[59,57,59],
 [59,59,59],[62,62,62],[45,45,45]
];
const colours=[4,0,2,4,1,3,3,1,4,4];

export function windowLight(kind:number,seed:number,width:number,top:number){
 const tint=kind===1&&seed%2?1:colours[kind]!;
 const sign=width>=2.45&&top>=2.39&&kind<8&&seed%(kind<3?3:kind===5?11:6)===0;
 const label=sign?captions[kind]![Math.floor(seed/3)%3]!+64*tint:-1;
 return {tint,label};
}

// The surround of a shuttered unit stays dark. Never build over a door
// or below the head clearance, including the 14 cm folded hem.
export function awning(kind:number,seed:number,width:number,head:number){
 if(head<2.56||head>4.08||width<2.46||kind>=8||seed%5===3||
    windowLight(kind,seed,width,head).label>=0)return -1;
 const zone=[6,0,2,3,5,1,4,0][kind]!;
 return zone*128+seed%128;
}
