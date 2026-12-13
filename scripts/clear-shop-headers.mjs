// Measure the installed lettering against each projecting sign's lower rail.
// Leave the bracket tops and flight clearances unchanged. Shorten only
// when a surveyed horizontal shop plate runs behind the foot of the blade.
export function clearShopHeaders(lamps,letters){
 let moved=0;
 for(const [key,rows] of Object.entries(lamps)){
  if(!letters[key])continue;
  const raw=Uint8Array.from(Buffer.from(letters[key],'base64'));
  const triangles=new Float32Array(raw.buffer);
  for(const row of rows){
   const [x,z,nx,nz,b,w,h,id,,flat]=row;
   if(flat||w<=1.31||h<=4.5&&id!==32)continue;
   const half=Math.min(6.73,w*2.72)*.5;
   let clear=b;
   for(let i=0;i<triangles.length;i+=15){
    let top=-Infinity,base=Infinity,min=Infinity,max=-Infinity,side=0;
    for(let j=i;j<i+15;j+=5){
     const dx=triangles[j]-x,dz=triangles[j+2]-z;
     const along=dx*nz-dz*nx,y=triangles[j+1];
     side=Math.max(side,Math.abs(dx*nx+dz*nz));
     min=Math.min(min,along);max=Math.max(max,along);
     top=Math.max(top,y);base=Math.min(base,y);
    }
    if(side>.64||max< -half||min>half||max-min<1.5||top-base>1.34||top-base<.19)continue;
    if(base<b+.06&&top>b-.23&&top+.27<b+.95)clear=Math.max(clear,top+.27);
   }
   if(clear===b)continue;
   row[4]=+clear.toFixed(4);row[6]=+(b+h-row[4]).toFixed(4);moved++;
  }
 }
 return moved;
}
