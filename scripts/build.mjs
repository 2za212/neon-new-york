import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {prepareCelShaders} from './prepare-cel-shaders.mjs';

// Use the installed ForgeaX shader templates and checked-in city assets.
await prepareCelShaders();
const root = fileURLToPath(new URL('../', import.meta.url));
const cli = fileURLToPath(new URL('../node_modules/@forgeax/engine/dist/bin/forgeax.mjs', import.meta.url));
const result = spawnSync(process.execPath, [cli, 'project', 'build', '--json'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_OPTIONS: '--max-old-space-size=8192',
    FORGEAX_EXECUTION_WORKERS: '{"engine":false,"render":false,"kernels":false}'
  }
});
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
