import {registerHooks} from 'node:module';

// ForgeaX 0.4.19 collects a renderer binding snapshot on every game frame.
// Only texture previews consume it. Keep the SDK's receipt and its same-frame
// snapshot semantics, with this compatibility fix applied at host generation.
const observation = [
  '    // Lock the renderer-owned binding projection at the submit boundary. A',
  '    // later inspect() may already describe another frame or a replaced World;',
  '    // resource observation must never pair those facts with this receipt.',
  '    const currentApp = preparedResourceOwner?.app ?? appState.current;',
  '    latestTextureObservation =',
  '      currentApp?.renderer === undefined ||',
  "      typeof currentApp.renderer.inspect !== 'function'",
  '        ? undefined',
  '        : textureRendererObservation(currentApp.renderer.inspect(), preparedResourceOwner?.binding, frame);'
];
const original = observation.join('\n');
const guarded = [
  "    if (resource?.kind === 'texture') {",
  ...observation.map(line => `  ${line}`),
  '    }'
].join('\n');

registerHooks({
  load(url, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (!url.includes('/@forgeax/engine-devkit/dist/') || loaded.format !== 'module' || !loaded.source) return loaded;
    const source = loaded.source.toString();
    if (!source.includes('let latestTextureObservation;')) return loaded;
    if (!source.includes(original)) {
      if (source.includes(guarded)) return loaded;
      throw new Error('ForgeaX texture-preview observation changed. Review the build compatibility fix.');
    }
    return { ...loaded, source: source.replace(original, guarded) };
  }
});
