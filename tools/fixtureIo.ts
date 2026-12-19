// Loads PNGs and the portrait templates for the dev tools and tests (devDependency pngjs, never the runtime).
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { buildTemplates } from '../src/core/recognize';
import type { TroopTable } from '../src/core/types';

const root = process.cwd();
export const readPng = (file: string) => PNG.sync.read(fs.readFileSync(file));
export const screenshot = (n: number) => readPng(path.join(root, `fixtures/screenshots/army-${String(n).padStart(2, '0')}.png`));

export function loadTable(): TroopTable {
  return JSON.parse(fs.readFileSync(path.join(root, 'data/troops.json'), 'utf8')) as TroopTable;
}

export function loadTemplates() {
  return buildTemplates(loadTable().troops.map((t) => ({ troopId: t.id, image: readPng(path.join(root, 'data/portraits', `${t.portrait}.png`)) })));
}
