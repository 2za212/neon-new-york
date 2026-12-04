import fs from 'node:fs';
const src=fs.readFileSync('../七街三室一厅.js','utf8'),first=src.indexOf('  const plaster='),last=src.indexOf('  const floorNumber=');
if(first<0||last<first)throw Error('Apartment source layout changed');
const pieces=[];
function box(x,y,z,w,h,d,color,solid=false,glow=false){pieces.push({position:[x,y,z],scale:[w,h,d],color:'#'+color.toString(16).padStart(6,'0'),solid,glow});}
new Function('box','upstairs',src.slice(first,last))(box,3.06);
fs.writeFileSync('shanghai/home.json',JSON.stringify(pieces));
console.log(pieces.length+' apartment pieces');
