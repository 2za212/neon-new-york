// Hardware fitted to the measured front planes of the existing cabinets, in metres.
export function shopFixtures() {
  const position=[],color=[],index=[];
  function mount(x,y,z,nx,nz){
    const length=Math.hypot(nx,nz);nx/=length;nz/=length;
    const pt=([u,v,d])=>[x+u*nz+d*nx,y+v,z-u*nx+d*nz];
    function face(points,hex,light=1){
      const base=position.length/3;
      const tint=[1,3,5].map(k=>(parseInt(hex.slice(k,k+2),16)/255)**2.2*light);
      for(const p of points){position.push(...pt(p));color.push(...tint);}
      for(let k=1;k<points.length-1;k++)index.push(base,base+k,base+k+1);
    }
    function box(u,v,d,w,h,t,hex){
      const p=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(([a,b,c])=>[u+a*w/2,v+b*h/2,d+c*t/2]);
      for(const [ids,light] of [[[4,5,6,7],.87],[[0,3,2,1],.61],[[0,4,7,3],.65],[[1,2,6,5],.73],[[3,7,6,2],1],[[0,1,5,4],.53]])face(ids.map(i=>p[i]),hex,light);
    }
    function dial(u,v,d,outer,inner,hex){
      for(let k=0;k<16;k++){const a=k*Math.PI/8,b=(k+1)*Math.PI/8;
        const point=(r,t)=>[u+r*Math.cos(t),v+r*Math.sin(t),d];
        face([point(outer,a),point(outer,b),point(inner,b),point(inner,a)],hex,.81+.15*Math.sin(a));}
    }
    return {box,dial};
  }
  // Telecom cable head, slide-out rack modules and a reachable reader beside the service door.
  const rack=mount(101.67,2.26,66.85,-.225,.974);
  rack.box(0,0,.045,3.18,.80,.13,'#53626c');
  for(const u of [-.97,0,.97]){
    rack.box(u,0,.115,.88,.66,.05,'#232e36');
    for(const v of [-.21,0,.21]){
      rack.box(u,v,.155,.77,.13,.06,'#798788');
      rack.box(u-.20,v,.192,.24,.05,.025,'#273b46');
      for(let i=0;i<3;i++)rack.box(u+.14+i*.084,v,.196,.036,.038,.025,i===1?'#e9b376':'#9fd0bf');
    }
  }
  const reader=mount(103.04,1.24,65.36,-.225,.974);
  reader.box(0,0,.11,.34,.60,.22,'#495e68');reader.box(0,.13,.23,.24,.154,.027,'#8ad7c5');
  for(let i=0;i<6;i++)reader.box((i%3-1)*.067,-.04-Math.floor(i/3)*.085,.23,.046,.04,.03,'#c9bc9d');
  const washer=mount(129.03,1.03,-203.72,-.156,.988);
  washer.dial(0,-.04,.084,.36,.006,'#344e56');
  washer.dial(0,-.04,.095,.30,.21,'#52747c');
  washer.dial(0,-.04,.104,.37,.304,'#c4c9bd');
  washer.box(.275,-.045,.13,.08,.125,.052,'#9fa89f');
  washer.box(0,.46,.065,.69,.182,.088,'#51686d');
  washer.box(-.155,.46,.116,.21,.076,.028,'#9ae0ce');
  washer.dial(.077,.46,.119,.056,.004,'#d5cbb2');
  washer.box(.25,.46,.121,.094,.033,.025,'#242f37');
  // Keep the middle doors clear. All four market counters sit behind the original glass.
  const market=mount(-97.067085,0,61.877826,.325568,.945519);
  const B=market.box;
  for(const [stall,x] of [-9.2,-4.8,4.9,9.4].entries()){
    const z=11.04, fish=stall===0||stall===2;
    for(const leg of [-1.2,1.2])for(const side of [-.34,.34])B(x+leg,.38,z+side,.09,.72,.09,'#566563');
    B(x,.73,z,2.78,.12,.95,fish?'#889e9b':'#986e50');
    B(x,.46,z+.42,2.68,.44,.07,fish?'#596d72':'#866749');
    for(let j=0;j<3;j++){
      const cx=x+(j-1)*.87;
      B(cx,.84,z,.80,.14,.76,fish?'#adc4bf':'#665441');
      B(cx,.94,z+.36,.80,.12,.045,fish?'#849d9c':'#a78259');
      B(cx,.94,z-.36,.80,.12,.045,'#716957');
      for(const edge of [-.39,.39])B(cx+edge,.94,z,.042,.12,.72,'#8a8068');
      if(fish){
        for(let k=0;k<3;k++){const u=cx-.22+k*.22;B(u,.944,z,.12,.088,.44,'#7c9290');B(u,.978,z-.04,.075,.042,.30,'#455f64');B(u,.94,z-.24,.15,.040,.11,'#667f81');}
      }else{
        const colors=stall===1?['#ac6250','#b78a54','#839554']:['#8c9e63','#798b51','#b69a60'];
        for(let k=0;k<9;k++){const u=cx+((k%3)-1)*.205,v=z+(Math.floor(k/3)-1)*.194;
          B(u,.952+(k===4?.055:0),v,.154,.14,.152,colors[j]);}
      }
      B(cx+.22,1.085,z+.35,.25,.16,.025,'#d2c69c');
      B(cx+.22,1.095,z+.369,.14,.022,.012,'#675b48');
    }
  }
  // The workshop's machine, cutting mat, fabric bolts and thread sit on a shared worktop.
  const tailor=mount(54.90630,0,-66.04238,-.121869,.992546),T=tailor.box;
  for(const x of [-5.2,4.8]){
    const z=6.88;
    for(const u of [-1.16,1.16])for(const v of [-.33,.33])T(x+u,.405,z+v,.084,.80,.084,'#556464');
    T(x,.835,z,2.62,.11,.88,'#a99172');
    T(x+.56,.901,z+.04,.89,.02,.58,'#507b75');
    T(x-.49,.926,z,.73,.072,.40,'#87938d');
    T(x-.72,1.15,z,.16,.43,.23,'#667b78');
    T(x-.47,1.33,z,.62,.15,.23,'#8fa49d');
    T(x-.21,1.21,z,.12,.25,.16,'#91a49b');
    T(x-.21,1.025,z,.022,.13,.019,'#c4c0ac');
    tailor.dial(x-.72,1.18,z+.127,.131,.070,'#bdbaa4');
    for(const [i,col] of ['#b17166','#657e8c','#bb9b73'].entries()){
      T(x+.60,.918+.050*i,z-.06,.76-.09*i,.048,.38,col);
      T(x+.93-i*.135,1.00,z+.27,.080,.19,.080,col);
    }
  }
  return {position,color,index};
}
