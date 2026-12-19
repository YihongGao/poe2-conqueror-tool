// Loads PNGs and the portrait templates for the dev tools and tests (devDependency pngjs, never the runtime).
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { buildTemplates } from '../src/core/recognize';
import type { EnemyArmy, TroopTable } from '../src/core/types';

const root = process.cwd();
export const readPng = (file: string) => PNG.sync.read(fs.readFileSync(file));
const SHOTS = path.join(root, 'fixtures/screenshots');
const stem = (n: number) => path.join(SHOTS, `army-${String(n).padStart(2, '0')}`);
export const screenshot = (n: number) => readPng(`${stem(n)}.png`);
/** The numbers of every screenshot that has a truth file, ascending. */
export const fixtureNumbers = (): number[] =>
  fs.readdirSync(SHOTS).flatMap((f) => /^army-(\d+)\.json$/.exec(f)?.[1] ?? []).map(Number).sort((a, b) => a - b);
const truth = (n: number) => JSON.parse(fs.readFileSync(`${stem(n)}.json`, 'utf8')) as { army: EnemyArmy; minPower: number; siege: boolean };
export const truthArmy = (n: number) => truth(n).army;
/** The 需求 box under the panel: the least 戰力 our side needs to attack, and whether a Siege Weapon is required. */
export const truthRequirement = (n: number) => ({ minPower: truth(n).minPower, siege: truth(n).siege });

export function loadTable(): TroopTable {
  return JSON.parse(fs.readFileSync(path.join(root, 'data/troops.json'), 'utf8')) as TroopTable;
}

export function loadTemplates() {
  return buildTemplates(loadTable().troops.map((t) => ({ troopId: t.id, image: readPng(path.join(root, 'data/portraits', `${t.portrait}.png`)) })));
}
