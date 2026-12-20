// npm run glyphs: cuts the digit glyphs out of the fixture screenshots, labels them from the truth files
// (fixtures/screenshots/*.json), averages them per digit and font size into src/core/glyphs.json and reports how
// well templates built WITHOUT a screenshot read that screenshot (leave-one-screenshot-out).
//
// The glyphs come from every number the recognizer reads, cut the way it cuts them: the enemy cell counts, the 需求
// number and the roster counts. Each resolution draws them at its own pixel size, and a 9 px digit at 1080p is not a
// 17 px digit scaled down, so glyphs are grouped by their height and each group gets its own template per digit.
// Each client language draws its numbers in its own font (the English client's is a serif), so the groups are per
// font too: a truth file's `client` names it, 繁中 (tw) when absent.
import fs from 'node:fs';
import { centreUnit, GLYPH_H, GLYPH_W, readCount, readDigits, templatesFrom, type CountReading } from '../src/core/digits';
import { cellRect, locateGrid } from '../src/core/locate';
import { requirementBox } from '../src/core/recognize';
import { readRoster } from '../src/core/roster';
import { fixtureNumbers, loadTemplates, readPng, screenshot, truthArmy, truthRequirement } from './fixtureIo';

interface Sample {
  /** The screenshot it came from, e.g. "army-13". */
  shot: string;
  /** The game client's language, which picks the font. */
  font: string;
  digit: number;
  px: number;
  feature: Float32Array;
}

const samples: Sample[] = [];
const add = (shot: string, value: number, r: CountReading, where: string): void => {
  const digits = String(value);
  if (r.glyphs.length !== digits.length) throw new Error(`${shot} ${where}: ${r.glyphs.length} glyphs for "${digits}"`);
  const font = clientOf(shot);
  r.glyphs.forEach((feature, i) => samples.push({ shot, font, digit: Number(digits[i]), px: r.height, feature }));
};
const clientOf = (shot: string): string =>
  (JSON.parse(fs.readFileSync(`fixtures/screenshots/${shot}.json`, 'utf8')) as { client?: string }).client ?? 'tw';

for (const n of fixtureNumbers()) {
  const shot = `army-${String(n).padStart(2, '0')}`;
  const frame = screenshot(n);
  const grid = locateGrid(frame);
  if (!grid) throw new Error(`${shot}: grid not found`);
  truthArmy(n).forEach((slot, s) => {
    if (!slot) return; // an empty cell has no count label
    const r = cellRect(grid, s);
    add(shot, slot.count, readCount(frame, r.x, r.y, grid.scale), `slot ${s}`);
  });
  const req = truthRequirement(n);
  add(shot, req.minPower, readDigits(frame, requirementBox(grid, req.siege)), '需求');
}

const portraits = loadTemplates();
for (const f of fs.readdirSync('fixtures/screenshots').filter((f) => /^roster-\d+\.json$/.test(f))) {
  const shot = f.replace('.json', '');
  const truth = (JSON.parse(fs.readFileSync(`fixtures/screenshots/${f}`, 'utf8')) as { cells: { troopId: string; count: number }[] }).cells;
  const read = readRoster(readPng(`fixtures/screenshots/${shot}.png`), portraits);
  if (read.length !== truth.length) throw new Error(`${shot}: ${read.length} cells read, ${truth.length} in the truth file`);
  read.forEach((r, i) => add(shot, truth[i]!.count, r.text, `cell ${i}`));
}

/** One template per digit for each font and glyph height that has samples of it. */
function sets(exclude: string | null): { font: string; px: number; digits: Record<string, number[]> }[] {
  const mine = samples.filter((s) => s.shot !== exclude);
  const keys = [...new Map(mine.map((s) => [`${s.font} ${s.px}`, { font: s.font, px: s.px }])).values()];
  return keys.sort((a, b) => a.font.localeCompare(b.font) || b.px - a.px).map(({ font, px }) => {
    const digits: Record<string, number[]> = {};
    for (let d = 0; d < 10; d++) {
      const group = mine.filter((s) => s.font === font && s.px === px && s.digit === d);
      if (group.length === 0) continue;
      const sum = new Array<number>(GLYPH_W * GLYPH_H).fill(0);
      for (const s of group) s.feature.forEach((v, i) => (sum[i]! += v / group.length));
      digits[String(d)] = sum.map(Math.round);
    }
    return { font, px, digits };
  });
}

const all = sets(null);
const fonts = [...new Set(samples.map((s) => s.font))];
for (const font of fonts) for (let d = 0; d < 10; d++) if (!all.some((s) => s.font === font && String(d) in s.digits)) throw new Error(`no ${font} sample of digit ${d}`);

let wrong = 0;
let minMargin = 1;
let minScore = 1;
// A font with a single screenshot has nothing left to read it with once that screenshot is out.
const shotsOf = (font: string) => new Set(samples.filter((s) => s.font === font).map((s) => s.shot));
const unchecked = [...new Set(samples.map((s) => s.shot))].filter((shot) => shotsOf(clientOf(shot)).size < 2);
for (const shot of [...new Set(samples.map((s) => s.shot))].filter((s) => !unchecked.includes(s))) {
  const t = templatesFrom(sets(shot));
  for (const s of samples.filter((x) => x.shot === shot)) {
    const v = centreUnit(s.feature);
    const perDigit = new Array<number>(10).fill(-1);
    t.vectors.forEach((tv, k) => {
      const dot = tv.reduce((a, x, i) => a + x * v[i]!, 0);
      if (dot > perDigit[t.digits[k]!]!) perDigit[t.digits[k]!] = dot;
    });
    const order = perDigit.map((sc, d) => [sc, d] as const).sort((a, b) => b[0] - a[0]);
    if (order[0]![1] !== s.digit) {
      wrong++;
      console.log(`  ${shot}: a ${s.px} px ${s.digit} reads as ${order[0]![1]}`);
    } else {
      minMargin = Math.min(minMargin, order[0]![0] - order[1]![0]);
      minScore = Math.min(minScore, order[0]![0]);
    }
  }
}
const sizes = all.map((s) => `${s.font} ${s.px} px ×${samples.filter((x) => x.font === s.font && x.px === s.px).length}`).join(', ');
console.log(`${samples.length} glyphs (${sizes}); leave-one-screenshot-out: ${wrong} wrong, smallest correct margin ${minMargin.toFixed(3)}, lowest correct score ${minScore.toFixed(3)}`);
if (unchecked.length) console.log(`not cross-checked, the only screenshot of their font: ${unchecked.join(', ')}`);

fs.writeFileSync('src/core/glyphs.json', JSON.stringify({ w: GLYPH_W, h: GLYPH_H, sets: all }) + '\n');
