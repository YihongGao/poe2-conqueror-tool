// npm run glyphs: cuts the digit glyphs out of the fixture screenshots, labels them from the truth files
// (fixtures/screenshots/army-NN.json), averages them per digit into src/core/glyphs.json and reports how
// well templates built WITHOUT a fixture read that fixture (leave-one-fixture-out).
import fs from 'node:fs';
import { centreUnit, extractGlyphs, GLYPH_H, GLYPH_W, type DigitTemplates } from '../src/core/digits';
import { cellRect, locateGrid } from '../src/core/locate';
import { screenshot } from './fixtureIo';

interface Sample {
  fixture: number;
  digit: number;
  feature: Float32Array;
}

const samples: Sample[] = [];
const FIXTURES = 9;
for (let n = 1; n <= FIXTURES; n++) {
  const frame = screenshot(n);
  const grid = locateGrid(frame);
  if (!grid) throw new Error(`army-${n}: grid not found`);
  const truth = JSON.parse(fs.readFileSync(`fixtures/screenshots/army-${String(n).padStart(2, '0')}.json`, 'utf8')) as { army: { count: number }[] };
  truth.army.forEach((slot, s) => {
    const r = cellRect(grid, s);
    const glyphs = extractGlyphs(frame, r.x, r.y, grid.scale);
    const digits = String(slot.count);
    if (glyphs.length !== digits.length) throw new Error(`army-${n} slot ${s}: ${glyphs.length} glyphs for "${digits}"`);
    glyphs.forEach((feature, i) => samples.push({ fixture: n, digit: Number(digits[i]), feature }));
  });
}

function means(exclude: number | null): number[][] {
  return Array.from({ length: 10 }, (_, d) => {
    const mine = samples.filter((s) => s.digit === d && s.fixture !== exclude);
    if (mine.length === 0) throw new Error(`no sample of digit ${d}`);
    const sum = new Array<number>(GLYPH_W * GLYPH_H).fill(0);
    for (const s of mine) s.feature.forEach((v, i) => (sum[i]! += v / mine.length));
    return sum;
  });
}

let wrong = 0;
let minMargin = 1;
let minScore = 1;
for (let n = 1; n <= FIXTURES; n++) {
  const t: DigitTemplates = { vectors: means(n).map(centreUnit) };
  for (const s of samples.filter((x) => x.fixture === n)) {
    const v = centreUnit(s.feature);
    const scores = t.vectors.map((tv) => tv.reduce((a, x, i) => a + x * v[i]!, 0));
    const order = scores.map((sc, d) => [sc, d] as const).sort((a, b) => b[0] - a[0]);
    if (order[0]![1] !== s.digit) wrong++;
    else {
      minMargin = Math.min(minMargin, order[0]![0] - order[1]![0]);
      minScore = Math.min(minScore, order[0]![0]);
    }
  }
}
console.log(`${samples.length} glyphs; leave-one-fixture-out: ${wrong} wrong, smallest correct margin ${minMargin.toFixed(3)}, lowest correct score ${minScore.toFixed(3)}`);

const out = { w: GLYPH_W, h: GLYPH_H, digits: Object.fromEntries(means(null).map((m, d) => [String(d), m.map(Math.round)])) };
fs.writeFileSync('src/core/glyphs.json', JSON.stringify(out) + '\n');
