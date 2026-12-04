// Footprints and rotation follow the original estuary rim parcels, in world metres.
const key = (x, y, z) => [x,y,z].map(v => Math.round(v * 100)).join(',');
export function harborCabins(rim) {
  const bodies = new Map();
  for (const [i,p] of rim.entries()) {
    if (p.compound || p.kind === '滞洪绿地') continue;
    const c=Math.cos(p.angle), s=Math.sin(p.angle), u=(i%2?1:-1)*p.w*.35, v=-p.d*.33;
    const x=p.x+c*u-s*v, z=p.z+s*u+c*v, ground=p.bank==='far'?.21:-.19;
    bodies.set(key(x, ground+2, z), {x,z,ground,c,s,w:p.w*.16,d:p.d*.20,kind:p.kind,seed:p.seed});
  }
  return {size:bodies.size, take(matrix) {
    const id=key(matrix[12],matrix[13],matrix[14]), p=bodies.get(id);
    if (!p || Math.abs(Math.hypot(matrix[0],matrix[2])-p.w)>.01 || Math.abs(matrix[5]-3.62)>.01) return null;
    bodies.delete(id);
    return p;
  }, remaining:bodies};
}
export function fitCabin(p, box) {
  const W=p.w,D=p.d, edge=D/2, pump=p.kind==='泵闸', freight=p.kind==='货运编组场';
  const wall=pump?'#829c93':freight?'#9a8577':'#9c9081', steel='#566e71', trim='#a5a49a', ink='#253940';
  const doorW=Math.min(W*.38,freight?2.48:1.18), doorX=-W*.22, top=freight?2.65:2.32, bottom=.19;
  const B=(x,y,z,w,h,d,col,style=81)=>box(p,x,y,z,w,h,d,col,style);
  // Solid side walls terminate at a recessed door. The reveal and lintel have actual depth.
  const l=doorX-doorW/2,r=doorX+doorW/2, wallTop=3.81;
  B((l-W/2)/2,2,0,l+W/2,3.62,D,wall);
  B((r+W/2)/2,2,0,W/2-r,3.62,D,wall);
  B(doorX,(top+wallTop)/2,0,doorW,wallTop-top,D,wall);
  B(doorX,(top+bottom)/2,-.19,doorW,top-bottom,D-.38,steel);
  const face=edge-.365;
  B(doorX,(top+bottom)/2,face,doorW-.055,top-bottom-.04,.047,freight?'#728789':'#53797a');
  for(const x of [l,r]) B(x,(top+bottom)/2,edge+.02,.08,top-bottom,.12,trim);
  B(doorX,top+.03,edge+.04,doorW+.16,.09,.16,trim);
  B(doorX,.12,edge+.12,doorW+.24,.23,.68,'#a09e91');
  B(doorX,top+.35,edge+.19,doorW+.64,.11,.77,steel);
  B(doorX,top+.25,edge+.20,.47,.075,.18,'#ffd398',-1);
  if(freight) {
    for(let y=.50;y<top-.1;y+=.23) B(doorX,y,face+.03,doorW-.12,.045,.05,steel);
  } else {
    B(doorX,1.77,face+.04,doorW*.58,.48,.06,ink);
    B(doorX,1.77,face+.08,doorW*.46,.35,.035,'#9ab9b4',-.6);
  }
  B(r-.15,1.09,face+.10,.07,.21,.12,trim);
  // A service window, mullions and projecting sill face the working yard.
  const wx=W*.22, ww=Math.min(W*.3,2.1);
  B(wx,2.14,edge+.025,ww,1.07,.12,ink);
  for(const dir of [-1,1]) B(wx+dir*ww*.235,2.14,edge+.10,ww*.43,.85,.055,dir===1?'#91a59d':'#c2a581',-.52);
  B(wx,1.58,edge+.12,ww+.17,.085,.30,trim);
  // The rear and gable carry their own service equipment at maintenance height.
  B(W*.18,1.56,-edge-.13,1.2,1.28,.3,steel);
  for(let i=0;i<6;i++) B(W*.18,1.1+i*.17,-edge-.30,.99,.056,.08,trim);
  B(-W*.24,1.22,-edge-.12,.63,.89,.23,'#737e76');
  B(-W*.24,1.36,-edge-.25,.40,.15,.034,pump?'#94dbba':'#ebb679',-.85);
  B(-W*.24,.69,-edge-.11,.08,.70,.11,steel);
  for (const sign of [-1,1]) {
    const ex=sign*(W/2+.075);
    B(ex,2.05,0,.17,.92,Math.min(D*.49,2.22),steel);
    for(let k=0;k<5;k++) B(ex+sign*.11,1.73+k*.16,0,.08,.052,Math.min(D*.43,1.99),trim);
    B(ex,.51,-D*.27,.14,.81,.14,pump?'#678f88':steel);
  }
}
