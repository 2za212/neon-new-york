import * as T from 'three';

// Both hands share one static shell cut from the original ground imprint.
// Give the thenar, heel and knuckles depth. Emit only exposed faces so there
// are no internal translucent walls when viewed along the closing palms.
export function carvePalm(shape) {
  const contour=shape.getPoints(12),sx=1/22,sy=1/27,centre=.041;
  const field=new Map();
  const key=(i,j)=>i+128*j;
  const lobe=(x,y,rx,ry)=>Math.sqrt(Math.max(0,1-(x/rx)**2-(y/ry)**2));
  const fingers=[
    [-.43,-.34,-1.02,.16,.145],[-.36,.15,-.51,.89,.129],
    [-.09,.19,-.115,1.17,.136],[.19,.17,.298,1.045,.139],[.448,.08,.704,.731,.119],
  ];
  for(let j=-27;j<33;j++){
    const y=(j+.5)*sy,spans=[];
    for(let k=0;k<contour.length;k++){
      const a=contour[k],b=contour[(k+1)%contour.length];
      if((a.y>y)!==(b.y>y))spans.push(a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y));
    }
    spans.sort((a,b)=>a-b);
    for(let s=0;s<spans.length;s+=2){
      for(let i=Math.ceil(spans[s]/sx-.5);(i+.5)*sx<spans[s+1];i++){
        const x=(i+.5)*sx;
        const thumb=lobe(x+.33+(y+.37)*.31,y+.37,.274,.436);
        const heel=lobe(x-.29,y+.41,.326,.451);
        let relief=.088*lobe(x,y+.23,.647,.78)+.092*thumb+.059*heel+.084*lobe(x,y+.81,.42,.233);
        for(const [ax,ay,bx,by,r] of fingers){
          const dx=bx-ax,dy=by-ay;
          const t=((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy);
          if(t<-.2||t>1.07)continue;
          const off=((x-ax)*dy-(y-ay)*dx)/Math.hypot(dx,dy);
          const joint=Math.min(Math.abs(t-.37),Math.abs(t-.71));
          const bulge=.124+.044*lobe(t,0,.225,1)-.038*lobe(joint,0,.054,1);
          relief=Math.max(relief,bulge*lobe(off,Math.max(0,t-.87),r,.21));
        }
        field.set(key(i,j),{i,j,h:.062+.021*Math.round(relief/.021)});
      }
    }
  }
  const positions=[],indices=[],uv=[];
  function face(a,b,c,d){
    const n=positions.length/3;
    positions.push(...a,...b,...c,...d);
    uv.push(0,0,1,0,1,1,0,1);
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  for(const {i,j,h} of field.values()){
    const x=i*sx,y=j*sy,r=(i+1)*sx,t=(j+1)*sy;
    const front=centre+h,back=centre-h;
    face([x,y,front],[r,y,front],[r,t,front],[x,t,front]);
    face([x,t,back],[r,t,back],[r,y,back],[x,y,back]);
    function edge(ax,ay,bx,by,other){
      const side=(lo,hi)=>face([ax,ay,lo],[bx,by,lo],[bx,by,hi],[ax,ay,hi]);
      if(!other)side(back,front);
      else if(other.h<h){side(centre+other.h,front);side(back,centre-other.h);}
    }
    edge(x,y,r,y,field.get(key(i,j-1)));
    edge(r,y,r,t,field.get(key(i+1,j)));
    edge(r,t,x,t,field.get(key(i,j+1)));
    edge(x,t,x,y,field.get(key(i-1,j)));
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
  return geo;
}
