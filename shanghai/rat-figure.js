const clamp = t => Math.max(0, Math.min(1, t));
function ease(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}

// Local +Z is the bite direction, shared with the locked attack and its ground warning.
export function ratFigure(r) {
  const parts = [];
  let index, ox, oy, oz, sinYaw, cosYaw, sy, cy;

  function box(x,y,z,w,h,d,color,lit=false,qx=0,qy=0,qz=0,qw=1) {
    const id = parts[index] ?? (parts[index] = r.model('cube',color,lit));
    index++;
    r.pose(id,[ox+cosYaw*x+sinYaw*z,oy+y,oz-sinYaw*x+cosYaw*z],
      [cy*qx+sy*qz,cy*qy+sy*qw,cy*qz-sy*qx,cy*qw-sy*qy],[w,h,d]);
  }

  // Orient the long axis of a voxel between two joints.
  function bone(x1,y1,z1,x2,y2,z2,width,depth,color) {
    const dx=x2-x1, dy=y2-y1, dz=z2-z1, length=Math.hypot(dx,dy,dz);
    const qw=length+dy, norm=Math.hypot(dz,dx,qw);
    box((x1+x2)/2,(y1+y2)/2,(z1+z2)/2,width,length,depth,color,false,
      norm ? dz/norm : 1,0,norm ? -dx/norm : 0,norm ? qw/norm : 0);
  }

  return (x,y,z,yaw=0,action) => {
    ox=x; oy=y; oz=z;
    sinYaw=Math.sin(yaw); cosYaw=Math.cos(yaw); sy=Math.sin(yaw/2); cy=Math.cos(yaw/2);
    index=0;
    const phase=action?.phase, time=action?.time ?? 0;
    const charge=phase==='gather'||phase==='plant' ? ease(time/((action.duration||.9)*.68))
      : phase==='strike' ? 1-ease(time/.08) : 0;
    const reach=phase==='strike' ? ease(time/.08)*(1-.25*ease((time-.25)/.15))
      : phase==='recover' ? .75*(1-ease(time/.26)) : 0;
    const leap=phase==='strike' ? .15*Math.sin(Math.PI*clamp(time/.4)) : 0;
    const stride=phase==='approach' ? Math.sin(time*8) : 0;
    const hip=.48+.07*charge+leap, shoulder=.61-.20*charge+.07*reach+leap;
    const neckZ=.33-.16*charge+.13*reach;
    const head=shoulder+.095, headZ=neckZ+.30+.08*reach;

    // Narrow waist and raised haunch behind a broader, mobile shoulder.
    box(0,hip,-.44-.09*charge,.62,.48,.70,'#706e58');
    bone(0,hip,-.48,0,shoulder,neckZ,.60,.43,'#545d4e');
    box(0,shoulder,neckZ-.07,.76,.48,.56,'#606b58');
    box(0,head,headZ,.65,.32,.43,'#767864');
    box(0,head-.025,headZ+.25,.38,.19,.37,'#a29879');
    box(0,head-.02,headZ+.44,.27,.14,.12,'#373c35');

    const spread=.23+.09*charge+.045*reach, chin=head-.21-.065*charge;
    for (const side of [-1,1]) {
      // Tilt a diamond into the skull, leaving a pointed ear and its inset copper face above it.
      const earY=head+.19-.045*charge, earZ=headZ-.08-.07*charge;
      const pitch=-.24-.70*charge, roll=-side*.82;
      const sp=Math.sin(pitch/2), cp=Math.cos(pitch/2), sr=Math.sin(roll/2), cr=Math.cos(roll/2);
      const earRotation=[sp*cr,-sp*sr,cp*sr,cp*cr];
      box(side*.23,earY,earZ,.30,.42,.15,'#484c40',false,...earRotation);
      box(side*.23,earY-.01-Math.sin(pitch)*.076,earZ+Math.cos(pitch)*.076,
        .17,.27,.018,'#b08a6e',false,...earRotation);
      box(side*.27,head+.065,headZ+.194,.125,.09,.11,'#f4b65c',true);

      // Each half of the lower jaw carries its own forward-curving incisor.
      bone(side*.19,head-.12,headZ+.01,side*spread,chin,headZ+.49,.145,.14,'#886753');
      bone(side*spread,chin,headZ+.47,side*(spread+.045),chin+.19,headZ+.58,.13,.13,'#eed9a6');
      bone(side*(spread+.045),chin+.17,headZ+.57,side*(spread+.03),chin+.34,headZ+.63,.078,.075,'#f4e6be');

      const foreX=side*(.40+.09*charge), foreZ=.45-.10*charge+.11*side*stride+.57*reach;
      const pawY=.095+.06*Math.max(0,side*stride)+.18*reach+leap;
      bone(side*.29,shoulder-.04,neckZ-.02,foreX,pawY,foreZ,.17,.18,'#606652');
      box(foreX,pawY,foreZ+.08,.235,.14,.26,'#82795f');
      for (const toe of [-1,1]) box(foreX+toe*.072,pawY-.02,foreZ+.24,.065,.065,.17,'#b2a386');
      const heelZ=-.54-.11*side*stride-.28*reach+.07*charge;
      bone(side*.23,hip,-.48,side*.36,.15+leap,heelZ,.25,.26,'#686e58');
      box(side*.36,.095+leap,heelZ+.08,.20,.14,.30,'#867f68');
    }
    bone(0,hip-.01,-.70,0,.35+.13*charge+leap,-1.08,.16,.16,'#746e56');
    bone(0,.35+.13*charge+leap,-1.08,.12+.06*stride,.26+.24*charge+leap,-1.48,.095,.095,'#938568');
  };
}
