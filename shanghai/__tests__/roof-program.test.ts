import {expect,it} from 'vitest';
import survey from '../urban-profiles.json';
import caps from '../roof-caps.json';
import {profileColumn,urbanProfiles} from '../urban-profiles.ts';

const before:Record<string,number[][]>=survey;
function maxHeight(row:number[]){
 let h=0;
 for(let i=7;i<row.length;i+=7)h=Math.max(h,row[i]!);
 return h;
}

it('recuts the upper storeys in all seven districts within the previous draw and height budgets',()=>{
 const districts=new Map<number,Set<string>>(),blocks=new Set<string>();
 let revised=0,protectedSites=0,solids=0;
 for(const [key,sites] of Object.entries(caps)){
  const plans=urbanProfiles[key]!;
  for(let i=0;i<sites.length;i++){
   const original=before[key]![i]!,row=plans[i]!;
   if(row.length!==original.length||maxHeight(row)!==maxHeight(original))
    throw Error('Changed geometry count or maximum altitude at '+key+'/'+i);
   solids+=(row.length-2)/7;
   if(original.length===2)protectedSites++;
   // This includes the entire surveyed base and any protected site.
   for(let j=0;j<Math.min(9,row.length);j++){
    if(row[j]!==original[j])throw Error('Changed the protected base at '+key+'/'+i);
   }
   if(row.every((n,j)=>n===original[j]))continue;
   revised++;blocks.add(key);
   const zone=row[0]!;
   if(!districts.has(zone))districts.set(zone,new Set());
   districts.get(zone)!.add(row.filter((_,j)=>j>=8&&(j-8)%7===0).join('-'));
  }
 }
 expect(districts.size).toBe(7);
 for(const finishes of districts.values())expect(finishes.size).toBeGreaterThanOrEqual(6);
 expect(revised).toBeGreaterThan(3500);
 expect(blocks.size).toBeGreaterThan(110);
 expect(protectedSites).toBeGreaterThan(600);
 expect(solids).toBeLessThan(18000);
});

it('keeps stepped decks supported, sibling volumes disjoint and exposed top corners registered',()=>{
 for(const [key,sites] of Object.entries(caps)){
  const rows=urbanProfiles[key]!;
  for(let id=0;id<rows.length;id++){
   const row=rows[id]!;
   if(row===before[key]![id])continue;
   const site=sites[id]!,c=Math.cos(site[5]!),s=Math.sin(site[5]!);
   for(let i=9;i<row.length;i+=7){
    const x=row[i]!,z=row[i+1]!,w=row[i+2]!*.5,d=row[i+3]!*.5,y=row[i+4]!,top=row[i+5]!;
    const name=key+'/'+id+'/'+i;
    if(!(top>y&&w>.105&&d>.105&&row[i+6]!>=129&&row[i+6]!<=144))throw Error('Tiny or unregistered solid '+name);
    let supported=false;
    for(let j=2;j<i;j+=7){
     const dx=Math.abs(x-row[j]!),dz=Math.abs(z-row[j+1]!);
     if(y===row[j+5]&&dx+w<=row[j+2]!*.5+.0001&&dz+d<=row[j+3]!*.5+.0001)supported=true;
     if(y<row[j+5]!&&top>row[j+4]!&&dx<w+row[j+2]!*.5&&dz<d+row[j+3]!*.5)
      throw Error('Intersecting upper storeys '+name);
    }
    if(!supported)throw Error('Overhanging '+name);
    for(const sx of [-.96,.96])for(const sz of [-.96,.96]){
     const u=x+w*sx,v=z+d*sz;
     const h=profileColumn(site[0]!+c*u-s*v,site[2]!+s*u+c*v);
     if(h<site[1]!+top-.001)throw Error('Missing walkable corner '+name);
    }
   }
  }
 }
});

// hasLandingFootprint samples eight directions 84 cm from the player.
// A clear disc of radius 85 cm inside a tier is a conservative geometric
// candidate. This test does not assert clearance from traffic or signs.
function roomToLand(row:number[]){
 const radius=.85;
 for(let i=2;i<row.length;i+=7){
  const w=row[i+2]!*.5-radius,d=row[i+3]!*.5-radius;
  if(w<0||d<0)continue;
  // Include both shoulders and all four corner setbacks, not just the centre.
  for(const u of [0,-1,1])for(const v of [0,-1,1]){
   const x=row[i]!+u*w,z=row[i+1]!+v*d;
   let clear=true;
   for(let j=i+7;j<row.length;j+=7){
    const dx=Math.max(0,Math.abs(x-row[j]!)-row[j+2]!*.5);
    const dz=Math.max(0,Math.abs(z-row[j+1]!)-row[j+3]!*.5);
    if(dx*dx+dz*dz<radius*radius){clear=false;break;}
   }
   if(clear)return true;
  }
 }
 return false;
}

it('preserves a landing disc on every previously eligible crown in the survey',()=>{
 let added=0;
 for(const [key,rows] of Object.entries(urbanProfiles))for(let i=0;i<rows.length;i++){
  const old=roomToLand(before[key]![i]!),current=roomToLand(rows[i]!);
  if(old&&!current)throw Error('Lost a clear upper landing at '+key+'/'+i);
  if(!old&&current)added++;
 }
 expect(added).toBeGreaterThan(400);
});
