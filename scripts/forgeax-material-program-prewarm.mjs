import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const supportedVersion='0.4.19';
const modulePath=import.meta.url;

function replaceOnce(source,before,after,label){
 const first=source.indexOf(before);
 if(first<0||source.indexOf(before,first+before.length)>=0)
  throw new Error(`ForgeaX ${supportedVersion} ${label} changed. Review the material program prewarm.`);
 return source.slice(0,first)+after+source.slice(first+before.length);
}

// Populate the SDK's existing byte-owner cache only after verifying a private
// snapshot with native SHA-256. SDK preflight still compares the supplied bytes
// in full. A failed or unavailable native digest leaves its synchronous path.
const shaderHelper=`
async function prewarmMaterialProgramBytes(artifacts) {
  const subtle = globalThis.crypto?.subtle;
  const owners = [];
  if (subtle === void 0) return () => {};
  const distinct = new Map(artifacts.map(({ bytes, digest }) => [digest, bytes]));
  const entries = [...distinct];
  for (let start = 0; start < entries.length; start += 8) {
    await Promise.all(entries.slice(start, start + 8).map(async ([digest, bytes]) => {
      const known = sources.get(digest)?.deref();
      if (known !== void 0 && equalMaterialArtifactBytes(known.bytes, bytes)) {
        owners.push(known);
        return;
      }
      const snapshot = new Uint8Array(bytes);
      let hash;
      try {
        hash = new Uint8Array(await subtle.digest("SHA-256", snapshot));
      } catch {
        return;
      }
      if ("sha256:" + bytesToHex(hash) !== digest) return;
      const owner = { bytes: snapshot, digest, prewarmed: true };
      const ref = new WeakRef(owner);
      sources.set(digest, ref);
      cleanup.register(owner, { key: digest, ref });
      owners.push(owner);
    }));
  }
  return () => { owners.length = 0; };
}
`;

const shaderCacheHit='  if (existing !== void 0 && equalMaterialArtifactBytes(existing.bytes, bytes)) return existing;';
const takeAdmittedBytes=`  if (existing !== void 0 && equalMaterialArtifactBytes(existing.bytes, bytes)) {
    if (existing.prewarmed) {
      // The caller supplied the SDK-owned admission buffer. Drop the private
      // digest snapshot now that full equality has been checked.
      existing.bytes = bytes;
      delete existing.prewarmed;
    }
    return existing;
  }`;
const shaderMethod='  validateMaterialArtifactBytes(identifier, entry) {';
const pointShadowPattern=/@group\s*\(\s*0\s*\)\s*@binding\s*\(\s*5\s*\)\s*var\s+\w+\s*:\s*texture_depth_cube_array\b/u;
const materialSourceMatcher=[
 'function materialShaderSourceMatches(row, pattern) {',
 '  const fragments = fragmentsByRow.get(row);',
 '  return pattern.test(fragments === void 0 ? row.composedWgsl : fragments.join(""));',
 '}',
].join('\n');
const pointShadowSourceMatcher=`
const pointShadowDeclarationPattern = ${JSON.stringify(pointShadowPattern.source)};
const pointShadowTextureToken = "texture_depth_cube_array";
const pointShadowTokenBySource = new WeakMap();

function containsPointShadowTexture(fragments, indices, fragmentHasToken) {
  // Keep only the suffix needed to detect a token spanning any number
  // of fragments. Candidates still pass through the original matcher.
  const overlap = pointShadowTextureToken.length - 1;
  let suffix = "";
  for (let index = 0; index < fragments.length; index++) {
    if (fragmentHasToken[indices[index]]) return true;
    const fragment = fragments[index];
    if (suffix !== "" &&
        (suffix + fragment.slice(0, overlap)).includes(pointShadowTextureToken)) return true;
    suffix = (fragment.length >= overlap ? fragment : suffix + fragment).slice(-overlap);
  }
  return false;
}

function materialShaderSourceMatches(row, pattern) {
  const fragments = fragmentsByRow.get(row);
  if (fragments !== void 0 &&
      pattern.flags === "u" &&
      pattern.source === pointShadowDeclarationPattern &&
      pointShadowTokenBySource.get(fragments) === false) return false;
  return pattern.test(fragments === void 0 ? row.composedWgsl : fragments.join(""));
}
`;

export function patchShaderPrograms(code){
 code=replaceOnce(code,shaderCacheHit,takeAdmittedBytes,'shader byte-owner cache');
 code=replaceOnce(code,'function retainMaterialByteSource(bytes, digest) {',
  shaderHelper+'function retainMaterialByteSource(bytes, digest) {','shader byte-owner helper');
 code=replaceOnce(code,materialSourceMatcher,pointShadowSourceMatcher,'point-shadow source inspection');
 const fragments='  const fragments = [...value.fragments];';
 code=replaceOnce(code,fragments,
  fragments+'\n  const fragmentHasPointShadowToken = fragments.map((fragment) => fragment.includes(pointShadowTextureToken));',
  'shader publication fragment table');
 const blocks='    sourceFragments.set(digest, blocks);';
 code=replaceOnce(code,blocks,
  '    pointShadowTokenBySource.set(blocks, containsPointShadowTexture(blocks, ownedIndices, fragmentHasPointShadowToken));\n'+blocks,
  'shader publication source fragments');
 return replaceOnce(code,shaderMethod,
  '  prewarmMaterialProgramBytes(artifacts) {\n    return prewarmMaterialProgramBytes(artifacts);\n  }\n'+shaderMethod,
  'shader program validation');
}

const installPrograms=`    for (const { material, ready } of prepared) {
      const projection = installMaterialReadyShaders(
        this.shaderRegistry,
        ready,
        this.materialArtifactRegistry
      );
      this.materialPayloadProjections.set(material, projection);
    }`;
const prewarmPrograms=`    for (const { material, ready } of prepared) {
      const release = await this.shaderRegistry.prewarmMaterialProgramBytes?.(
        ready.record.programs.map((program) => program.artifact)
      );
      try {
        if (options.signal?.aborted) return err(assetLoadCancelled(root));
        if (this.#disposed || this.#source !== source)
          return err(new AssetError({
            code: this.#disposed ? "asset-owner-closed" : "asset-write-conflict",
            expected: "the same live asset source until program admission",
            hint: "load from the current asset owner"
          }));
        for (const guid of visited) {
          const current = source.checkCurrent(guid);
          if (!current.ok) return current;
        }
        for (const reference of [
          ...ready.record.refs.parent,
          ...ready.record.refs.textures,
          ...ready.record.refs.samplers,
          ...ready.record.refs.modules
        ]) {
          if (!AssetGuid.parse(reference).ok) continue;
          const current = source.checkCurrent(reference.toLowerCase());
          if (!current.ok) return current;
        }
        if (this.materialPayloadProjections.has(material)) continue;
        const projection = installMaterialReadyShaders(
          this.shaderRegistry,
          ready,
          this.materialArtifactRegistry
        );
        this.materialPayloadProjections.set(material, projection);
      } finally {
        release?.();
      }
    }`;

export function patchAssetProgramAdmission(code){
 code=replaceOnce(code,'  prepareSourcePrograms(source, root, options) {',
  '  async prepareSourcePrograms(source, root, options) {','source program admission');
 for(const guid of ['key3','origin.guid']){
  const statement=`const programs = this.prepareSourcePrograms(source, ${guid}, options);`;
  code=replaceOnce(code,statement,statement.replace('this.','await this.'),`source load ${guid}`);
 }
 return replaceOnce(code,installPrograms,prewarmPrograms,'material program installation');
}

function assertSdkVersion(id,name){
 const {version}=JSON.parse(readFileSync(resolve(dirname(id),'../package.json'),'utf8'));
 if(version!==supportedVersion)throw new Error(`ForgeaX ${name} ${version} needs review before material program prewarm.`);
}

export function materialProgramPrewarmPlugin(){
 return {
  name:'shanghai:forgeax-material-program-prewarm',
  enforce:'pre',
  transform(code,id){
   const path=id.split('?')[0].replaceAll('\\','/');
   for(const [name,patch] of [['engine-shader',patchShaderPrograms],['engine-assets-runtime',patchAssetProgramAdmission]]){
    if(!path.endsWith(`/@forgeax/${name}/dist/index.mjs`))continue;
    assertSdkVersion(path,name);
    return {code:patch(code),map:null};
   }
  }
 };
}

const delivery='    const delivery = wechat === void 0 ? "browser" : "native";\n    const plugins = [';
const browserOnly=`
      ...command === "build" && (options.target ?? "browser") === "browser" ? [shanghaiMaterialProgramPrewarm()] : [],`;
export function patchBuildHost(source){
 const statement=`import { materialProgramPrewarmPlugin as shanghaiMaterialProgramPrewarm } from ${JSON.stringify(modulePath)};\n`;
 const patched=replaceOnce(source,delivery,delivery+browserOnly,'Vite build plugin assembly');
 const offset=patched.startsWith('#!')?patched.indexOf('\n')+1:0;
 return patched.slice(0,offset)+statement+patched.slice(offset);
}

// Node only injects the project-owned Vite transform into the build host.
// Installed SDK files and published distributions remain untouched.
registerHooks({
 load(url,context,nextLoad){
  const loaded=nextLoad(url,context);
  if(!url.includes('/@forgeax/engine-devkit/dist/')||loaded.format!=='module'||!loaded.source)return loaded;
  const source=loaded.source.toString();
  if(!source.includes('async function createViteConfig('))return loaded;
  assertSdkVersion(fileURLToPath(url),'engine-devkit');
  return {...loaded,source:patchBuildHost(source)};
 }
});
