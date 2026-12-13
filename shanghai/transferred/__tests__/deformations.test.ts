import {describe,it,expect} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import * as ts from 'typescript';
import * as T from 'three';
import {deformTransferredGeometry,classifyTransferredVertex} from '../deformations.ts';
import type {LegacyMaterial,LegacyNode} from '../bridge.ts';
import {lane,type GeometryLike} from '../bridge-geometry.ts';

// The island now renders the six old point emitters as jade instances.
// Keep the imported point contracts under test for older scene assets.
const pointContracts={
 'avatar-currents':'float sourceY=mix(-7.+3.*sin(arc),30.+12.*seed.y,above);',
 'rite-splash':'float za=2.*seed.y-1.,a=6.28318*seed.x,rr=sqrt(1.-za*za);',
 'rite-hand-dust':'uniform float noiseSeed,breakup;',
 'rite-clasp-blast':'float outward=(1.-exp(-age*5.));',
 'rite-tide-spray':'attribute vec4 seed; vec3 wall(float a,float u);',
 'rite-ward-fragments':'float scatter=smoothstep(.32,.95,p);',
};
function inventory(){
 const root=join(dirname(fileURLToPath(import.meta.url)),'../legacy'),rows:{file:string;vertex:string}[]=[],unresolved:string[]=[];
 const walk=(directory:string):string[]=>readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(join(directory,entry.name)):entry.name.endsWith('.js')?[join(directory,entry.name)]:[]);
 for(const file of walk(root)){
  const text=readFileSync(file,'utf8'),source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),variables=new Map<string,ts.Expression>();
  let shaderVertexArgument:number|undefined;
  function collect(node:ts.Node){
   if(ts.isVariableDeclaration(node)&&ts.isIdentifier(node.name)&&node.initializer)variables.set(node.name.text,node.initializer);
   if(ts.isFunctionDeclaration(node)&&node.name?.text==='shader'){
    const index=node.parameters.findIndex(parameter=>/vert/i.test(parameter.name.getText(source)));if(index>=0)shaderVertexArgument=index;
   }
   ts.forEachChild(node,collect);
  }collect(source);
  function strings(expression:ts.Expression,depth=0):string[]{
   if(depth>20)return [];
   if(ts.isStringLiteral(expression)||ts.isNoSubstitutionTemplateLiteral(expression))return [expression.text];
   if(ts.isNumericLiteral(expression))return [expression.text];
   if(ts.isParenthesizedExpression(expression))return strings(expression.expression,depth+1);
   if(ts.isIdentifier(expression)){const value=variables.get(expression.text);return value?strings(value,depth+1):[];}
   if(ts.isConditionalExpression(expression))return [...strings(expression.whenTrue,depth+1),...strings(expression.whenFalse,depth+1)];
   if(ts.isBinaryExpression(expression)&&expression.operatorToken.kind===ts.SyntaxKind.PlusToken){const a=strings(expression.left,depth+1),b=strings(expression.right,depth+1);return a.flatMap(left=>b.map(right=>left+right));}
   if(ts.isTemplateExpression(expression)){
    let parts=[expression.head.text];for(const span of expression.templateSpans){const values=strings(span.expression,depth+1);if(!values.length)return [];parts=parts.flatMap(part=>values.map(value=>part+value+span.literal.text));}return parts;
   }
   if(ts.isPropertyAccessExpression(expression)&&ts.isIdentifier(expression.expression)){
    const object=variables.get(expression.expression.text);if(object&&ts.isObjectLiteralExpression(object)){
     const property=object.properties.find(property=>ts.isPropertyAssignment(property)&&property.name.getText(source)===expression.name.text);
     if(property&&ts.isPropertyAssignment(property))return strings(property.initializer,depth+1);
    }
   }
   return [];
  }
  function inspect(node:ts.Node){
   let expression:ts.Expression|undefined;
   if(ts.isPropertyAssignment(node)&&node.name.getText(source)==='vertexShader')expression=node.initializer;
   if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='shader'&&shaderVertexArgument!==undefined)expression=node.arguments[shaderVertexArgument];
   if(expression){const results=strings(expression);if(!results.length)unresolved.push(file+': '+expression.getText(source).slice(0,80));for(const vertex of results)rows.push({file,vertex});}
   ts.forEachChild(node,inspect);
  }inspect(source);
 }
 return {rows,unresolved};
}
const stock=()=>{
 const geometry=new T.PlaneGeometry(1,1,2,2),count=geometry.attributes.position!.count;
 geometry.setAttribute('seed',new T.Float32BufferAttribute(new Float32Array(count*4).fill(.3),4));
 for(const key of ['other','tint'])geometry.setAttribute(key,new T.Float32BufferAttribute(new Float32Array(count*3).fill(.2),3));
 for(const key of ['widthSide','edgeSide','bolt','strength','fade'])geometry.setAttribute(key,new T.Float32BufferAttribute(new Float32Array(count).fill(.5),1));
 geometry.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array([1,2,3,0]),4));geometry.setAttribute('cloud',new T.InstancedBufferAttribute(new Float32Array([2,3,.4]),3));
 return geometry;
};
function apply(material:LegacyMaterial,geometry:T.BufferGeometry=stock(),points=false){
 const camera=new T.PerspectiveCamera(60,1.6,.1,500);camera.position.set(0,2,8);camera.lookAt(0,1,0);camera.updateMatrixWorld();
 const node=points?new T.Points(geometry):new T.Mesh(geometry);node.updateMatrixWorld();
 return {result:deformTransferredGeometry(material,geometry as unknown as GeometryLike,node as unknown as LegacyNode,camera as unknown as LegacyNode,{instanceIndex:0}),node,camera};
}
describe('legacy shader CPU deformation',()=>{
 it('recognizes every authored vertex contract in the copied source closure',()=>{
  const {rows,unresolved}=inventory();expect(unresolved).toEqual([]);
  expect(rows.length).toBeGreaterThanOrEqual(46);
  expect(rows.filter(r=>/cave-spirit-(?:avatar|rites-effects)\.js$/.test(r.file)&&r.vertex.includes('gl_PointSize'))).toEqual([]);
  const unknown:string[]=[];for(const row of rows){try{classifyTransferredVertex({isShaderMaterial:true,vertexShader:row.vertex});}catch{unknown.push(row.file+'\n'+row.vertex);}}
  expect(unknown).toEqual([]);
 });
 it('runs every recognized deformation family with finite copied positions and finite baked channels',()=>{
  const families=new Map<string,string>();for(const row of inventory().rows){const material={isShaderMaterial:true,vertexShader:row.vertex};try{families.set(classifyTransferredVertex(material),row.vertex);}catch{}}
  for(const [name,signature] of Object.entries(pointContracts)){
   const vertexShader=signature+' gl_PointSize=1.;';
   expect(classifyTransferredVertex({isShaderMaterial:true,vertexShader})).toBe(name);
   families.set(name,vertexShader);
  }
  expect(families.size).toBeGreaterThanOrEqual(27);
  for(const [family,vertexShader]of families){
   const geometry=stock(),before=geometry.attributes.position!.array.slice(),uniforms=Object.fromEntries(['clock','time','t','uTime','p','rise','fill','uForm','uFade','opacity','r','width','energy','wave','coreRadius','spread','rangeLeft','strength'].map(key=>[key,{value:key==='rangeLeft'?10:.5}]));
   const material={isShaderMaterial:true,vertexShader,uniforms};const {result}=apply(material,geometry,vertexShader.includes('gl_PointSize'));
   expect(geometry.attributes.position!.array).toEqual(before);
   if(!['identity','native-skin','bridge-owned'].includes(family)){
    expect(result,family).toBeDefined();for(const key of ['position','uv1','color']){const data=result?.attributes[key];if(data)for(let i=0;i<data.count;i++)for(let c=0;c<data.itemSize;c++)expect(Number.isFinite(lane(data,i,c)),family+'/'+key).toBe(true);}
   }
  }
 });
 // Reference position, crest and flow at u=.25 v=1 from the original
 // per-vertex calculation, including both forms of the unbound wake.
 it.each([
  [false,1,1,[-.60395509,.96351236,-.10797666,.61358571,3.575]],
  [true,1,1,[-.67664909,1.06166005,-.21785824,.80692852,3.3125]],
  [false,0,0,[-.82952338,.83885026,-.74577856,.99098170,3.95]],
  [true,1,0,[-.76255536,1.11268973,-.33092022,.18472883,3.875]],
 ] as const)('reads the flight direction once and preserves the wave (fire %s, traced %s, authored %s)',(fire,traced,authored,expected)=>{
  const geometry=new T.PlaneGeometry(2,2,fire?96:72,12);
  let reads=0;
  const uniforms={clock:{value:.4},spread:{value:.8},traced:{value:traced},authored:{value:authored},strokeFraction:{value:.7},
   arcDepth:{value:.6},rangeLeft:{value:8},casterFront:{value:.3},casterSide:{value:-.2},
   flightDirection:{get value(){reads++;return new T.Vector3(.6,0,.8);}},gravityUp:{value:new T.Vector3(0,1,0)},
   rangeDirection:{value:new T.Vector3(0,0,1)},sideDirection:{value:new T.Vector3(1,0,0)}};
  const material={isShaderMaterial:true,vertexShader:'remainingRange flightDirection',uniforms,defines:fire?{FIRE:1}:{}};
  const result=apply(material,geometry).result!,i=fire?24:18;
  const sample=[...Array.from({length:3},(_,j)=>lane(result.attributes.position!,i,j)),lane(result.attributes.uv1!,i,0),lane(result.attributes.uv1!,i,1)];
  sample.forEach((value,index)=>expect(value).toBeCloseTo(expected[index]!,6));
  expect(reads).toBe(1);
  uniforms.clock.value+=.5;
  const next=apply(material,geometry).result!;
  expect(reads).toBe(2);
  expect(lane(next.attributes.uv1!,i,1)).not.toEqual(sample[4]);
 });
 it('preserves exact wave range/body clipping metres and separate water/fire curl',()=>{
  const geometry=stock(),U={clock:{value:.4},spread:{value:.8},traced:{value:1},authored:{value:1},strokeFraction:{value:.7},rangeLeft:{value:8},casterFront:{value:.3},casterSide:{value:-.2},
   flightDirection:{value:new T.Vector3(0,0,1)},gravityUp:{value:new T.Vector3(0,1,0)},rangeDirection:{value:new T.Vector3(0,0,1)},sideDirection:{value:new T.Vector3(1,0,0)}};
  const material={isShaderMaterial:true,vertexShader:'remainingRange flightDirection',uniforms:U};
  const water=apply(material,geometry).result!,fire=apply({...material,defines:{FIRE:1}} as LegacyMaterial,geometry).result!;
  expect(water.attributes.position!.array).not.toEqual(fire.attributes.position!.array);
  for(let i=0;i<geometry.attributes.position!.count;i++){
   expect(lane(water.attributes.color!,i,0)).toBeCloseTo(lane(water.attributes.position!,i,2)-.3);
   expect(lane(water.attributes.color!,i,1)).toBeCloseTo(lane(water.attributes.position!,i,0)+.2);
   expect(lane(water.attributes.color!,i,2)).toBeCloseTo(8-lane(water.attributes.position!,i,2));
  }
 });
 it('bakes sprite pixel diameter and visibility envelope independently of world-unit geometry',()=>{
  const vertex=pointContracts['rite-splash']+' gl_PointSize=clamp(240./max(1.,-mv.z),1.5,13.);';
  const {result,node}=apply({isShaderMaterial:true,vertexShader:vertex,uniforms:{p:{value:.3}}},stock(),true);
  expect(node.userData.nativePointSize).toBe(1);expect(node.userData.nativePointSizeUnits).toBe('pixels');
  for(let i=0;i<result!.attributes.uv1!.count;i++){
   expect(lane(result!.attributes.uv1!,i,0)).toBeGreaterThanOrEqual(1.5);expect(lane(result!.attributes.uv1!,i,0)).toBeLessThanOrEqual(13);
   expect(lane(result!.attributes.color!,i,0)).toBeGreaterThan(0);
  }
 });
 it('keeps source instance channels immutable while building a cloud in camera-facing world space',()=>{
  const vertex=inventory().rows.find(row=>row.vertex.includes('attribute vec4 origin;attribute vec3 cloud'))!.vertex,geometry=stock();
  const before=geometry.attributes.origin!.array.slice();
  const result=apply({isShaderMaterial:true,vertexShader:vertex,uniforms:{uTime:{value:2},uAnchor:{value:new T.Vector3(3,4,5)}}},geometry).result!;
  expect(geometry.attributes.origin!.array).toEqual(before);expect(lane(result.attributes.uv1!,0,0)).toBeCloseTo(.4);
  expect(lane(result.attributes.position!,0,0)).not.toBe(lane(geometry.attributes.position as unknown as import('../bridge-geometry.ts').AttributeLike,0,0));
 });
 it('keeps nativeWorldSpace sparks at authored global points under translated rotated scaled parents',()=>{
  const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([120.25,2,-78.5,-10,6,4,0,0,0],3));
  const colours=new T.Float32BufferAttribute([1,.2,.1,.4,.8,1,.1,1,.6],3);geometry.setAttribute('color',colours);
  const before=geometry.attributes.position!.array.slice(),material=new T.PointsMaterial({size:.045,vertexColors:true});
  const sparks=new T.Points(geometry,material);sparks.userData.nativeWorldSpace=true;sparks.position.set(.25,.5,-.2);sparks.scale.set(.75,1.2,.6);
  const parent=new T.Group(),pivot=new T.Group();parent.position.set(17,-3,29);parent.rotation.set(.3,.7,-.4);parent.scale.set(2,.5,1.7);
  pivot.rotation.set(-.2,.4,.1);parent.add(pivot);pivot.add(sparks);const camera=new T.PerspectiveCamera();camera.updateMatrixWorld();
  let previous:Float32Array|undefined;
  for(const secondFrame of [false,true]){
   if(secondFrame){parent.position.set(-40,6,80);parent.rotation.set(.5,-1.1,.2);parent.scale.set(-1.4,1.7,.8);}
   parent.updateMatrixWorld(true);
   const result=deformTransferredGeometry(material as unknown as LegacyMaterial,geometry as unknown as GeometryLike,sparks as unknown as LegacyNode,camera as unknown as LegacyNode)!;
   expect(result).toBeDefined();expect(result.attributes.position).not.toBe(geometry.attributes.position);expect(result.attributes.color).toBe(colours);
   const adjusted=result.attributes.position!;
   for(let i=0;i<adjusted.count;i++){
    const rendered=new T.Vector3(lane(adjusted,i,0),lane(adjusted,i,1),lane(adjusted,i,2)).applyMatrix4(sparks.matrixWorld);
    const authored=new T.Vector3().fromArray(before,i*3);expect(rendered.distanceTo(authored)).toBeLessThan(.0001);
   }
   const current=adjusted.array as Float32Array;if(previous)expect(current).not.toEqual(previous);previous=current.slice();
   expect(geometry.attributes.position!.array).toEqual(before);expect(sparks.userData.nativeWorldSpace).toBe(true);
  }
 });
 it('rejects an unclassified position mutation instead of flattening the custom effect',()=>{
  expect(()=>classifyTransferredVertex({isShaderMaterial:true,name:'unknown ripple',vertexShader:'void main(){vec3 p=position;p.x+=sin(position.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}'})).toThrow('native-vertex-contract-unresolved');
 });
});
