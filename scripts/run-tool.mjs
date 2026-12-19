// Bundles one TypeScript tool under tools/ and runs it with Node, passing the remaining arguments on.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const [entry, ...args] = process.argv.slice(2);
const outfile = path.join('.cache', 'tools', path.basename(entry, '.ts') + '.cjs');
await build({ entryPoints: [entry], outfile, bundle: true, platform: 'node', format: 'cjs', external: ['sharp', 'pngjs'], logLevel: 'warning' });
const run = spawnSync(process.execPath, [outfile, ...args], { stdio: 'inherit' });
process.exit(run.status ?? 1);
