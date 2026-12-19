// Bundles the Electron main process, the preload and the renderer into dist/.
import { build } from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';

const common = { bundle: true, sourcemap: true, logLevel: 'info' };

await Promise.all([
  build({ ...common, entryPoints: ['src/main/main.ts', 'src/main/preload.ts'], outdir: 'dist', platform: 'node', format: 'cjs', external: ['electron', 'electron-updater'] }),
  build({ ...common, entryPoints: ['src/renderer/renderer.ts'], outdir: 'dist/renderer', platform: 'browser', format: 'iife' }),
]);

mkdirSync('dist/renderer', { recursive: true });
for (const f of ['index.html', 'style.css']) cpSync(`src/renderer/${f}`, `dist/renderer/${f}`);
cpSync('data/portraits', 'dist/portraits', { recursive: true });
