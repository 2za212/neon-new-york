import * as T from 'three';

// The transferred logic has no URL/network fallback. The ForgeAX host owns
// the GUID registry and supplies the CPU actor/texture proxies used here.
let provider=null;
const failures=[];
export function configureLegacyAssets(next){
  if(!next?.loadGLTF||!next?.loadJSON)throw new TypeError('Transferred assets require loadGLTF and loadJSON.');
  const previous=provider;provider=next;failures.length=0;
  return ()=>{if(provider===next)provider=previous;};
}
export const legacyAssetOwner=()=>provider;
function call(method,path,owner){
  if(!owner?.[method])throw new Error('Native asset provider has no '+method+': '+path);
  try{return owner[method](path);}
  catch(error){failures.push({method,path,message:error.message});throw error;}
}
async function read(method,path,owner=provider){
  try{return await call(method,path,owner);}
  catch(error){if(!failures.some(value=>value.path===path&&value.message===error.message))failures.push({method,path,message:error.message});throw error;}
}
export const loadNativeGLTF=(path,owner)=>read('loadGLTF',path,owner);
export const loadNativeJSON=path=>read('loadJSON',path);
export const loadNativeTexture=path=>read('loadTexture',path);
export const loadNativeAudio=path=>read('loadAudio',path);
export async function nativeJSONResponse(path,owner){
  const data=await read('loadJSON',path,owner);
  return {ok:true,status:200,json:async()=>data};
}
export function loadNativeTextureSync(path){
  const texture=new T.Texture();texture.name=path;
  Promise.resolve(loadNativeTexture(path)).then(value=>{
    if(!value)return;
    for(const key of ['image','mapping','colorSpace','wrapS','wrapT','anisotropy','format','type','flipY','generateMipmaps'])
      if(value[key]!==undefined)texture[key]=value[key];
    texture.userData={...value.userData};texture.needsUpdate=true;
  }).catch(()=>{});
  return texture;
}
export const legacyAssetDiagnostics=()=>({configured:!!provider,failures:failures.map(value=>({...value}))});
