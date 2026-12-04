import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Use the checked-in opening and city assets for a reproducible standalone build.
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
