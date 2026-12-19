// npm run bench: timings of buildTemplates and recognizeArmy on the 4K fixtures (median of several runs after a warm-up).
import { readCount } from '../src/core/digits';
import { cellRect, locateGrid } from '../src/core/locate';
import { recognizeArmy } from '../src/core/recognize';
import { loadTable, loadTemplates, readPng, screenshot } from './fixtureIo';
import path from 'node:path';
import { buildTemplates } from '../src/core/recognize';

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
const time = (f: () => void, runs: number) => {
  f();
  const t: number[] = [];
  for (let i = 0; i < runs; i++) {
    const s = performance.now();
    f();
    t.push(performance.now() - s);
  }
  return median(t);
};

const table = loadTable();
const images = table.troops.map((t) => ({ troopId: t.id, image: readPng(path.join(process.cwd(), 'data/portraits', `${t.portrait}.png`)) }));
console.log(`buildTemplates (77 portraits, decoded PNG in memory): ${time(() => buildTemplates(images), 9).toFixed(1)} ms`);

const templates = loadTemplates();
const frames = [1, 4, 9].map(screenshot);
for (const [k, frame] of frames.entries()) {
  const total = time(() => recognizeArmy(frame, templates), 9);
  const locate = time(() => locateGrid(frame), 9);
  const grid = locateGrid(frame)!;
  const digits = time(() => {
    for (let s = 0; s < 8; s++) {
      const r = cellRect(grid, s);
      readCount(frame, r.x, r.y, grid.scale);
    }
  }, 9);
  console.log(`frame ${[1, 4, 9][k]}: recognizeArmy ${total.toFixed(1)} ms = locate ${locate.toFixed(1)} + digits ${digits.toFixed(1)} + portrait match ${(total - locate - digits).toFixed(1)}`);
}
