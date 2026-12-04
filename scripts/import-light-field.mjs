import fs from 'node:fs';
// Encode nonempty spans of the surveyed street lights without paying for empty sea texels.
const {waterfrontLight:field,districtNight:usage}=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const rgba=Buffer.from(field.data,'base64'),chunks=[];
const count=field.width*field.height;
function lit(i){return rgba[i*4]||rgba[i*4+1]||rgba[i*4+2];}
for(let i=0;i<count;){
 if(!lit(i)){i++;continue;}
 const start=i;while(i<count&&lit(i)&&i-start<65535)i++;
 const header=Buffer.alloc(6);header.writeUInt32LE(start);header.writeUInt16LE(i-start,4);chunks.push(header);
 const rgb=Buffer.alloc((i-start)*3);for(let j=start;j<i;j++)rgba.copy(rgb,(j-start)*3,j*4,j*4+3);
 chunks.push(rgb);
}
const district=Buffer.from(usage.data,'base64'),activity=Buffer.alloc(usage.width*usage.height);
for(let i=0;i<activity.length;i++)activity[i]=district[i*4];
fs.writeFileSync('shanghai/quay-irradiance.json',JSON.stringify({width:field.width,height:field.height,district:{width:usage.width,height:usage.height,activity:activity.toString('base64')},spans:Buffer.concat(chunks).toString('base64')}));

