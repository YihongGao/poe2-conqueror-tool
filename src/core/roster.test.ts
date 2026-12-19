import fs from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { fixtureNumbers, loadTemplates, readPng, screenshot } from '../../tools/fixtureIo';
import type { PortraitTemplates } from './recognize';
import { recognizeRoster } from './roster';

const ROSTER = 'fixtures/screenshots/roster-01';
const truthOf = (stem: string) => (JSON.parse(fs.readFileSync(`${stem}.json`, 'utf8')) as { cells: { troopId: string; count: number }[] }).cells;
const truth = truthOf(ROSTER);
/** Every roster screenshot with its resolution, e.g. ['roster-02', '2560×1440']. */
const ROSTERS = fs.readdirSync('fixtures/screenshots').flatMap((f) => /^(roster-\d+)\.json$/.exec(f)?.[1] ?? []).map((n) => {
  const png = readPng(`fixtures/screenshots/${n}.png`);
  return [n, `${png.width}×${png.height}`] as const;
});
const read = (frame: { width: number; height: number; data: Uint8Array }) => recognizeRoster(frame, templates).map(({ troopId, count }) => ({ troopId, count }));

let templates: PortraitTemplates;
beforeAll(() => {
  templates = loadTemplates();
});

describe('recognizeRoster', () => {
  it.each(ROSTERS)('reads every troop cell of %s (%s), top to bottom then left to right', (n) => {
    expect(read(readPng(`fixtures/screenshots/${n}.png`))).toEqual(truthOf(`fixtures/screenshots/${n}`));
  });

  it.each(fixtureNumbers())('finds no roster on enemy screenshot army-%i', (n) => {
    expect(read(screenshot(n))).toEqual([]);
  });

  it('still reads the roster from a capture a pixel off 4K', async () => {
    const src = readPng(`${ROSTER}.png`);
    const { data, info } = await sharp(Buffer.from(src.data), { raw: { width: src.width, height: src.height, channels: 4 } })
      .resize(3841, 2161, { kernel: 'lanczos3' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(read({ width: info.width, height: info.height, data })).toEqual(truth);
  });
});

describe('recognizeRoster at a remembered scale', () => {
  // roster-03 is 1080p (scale 0.5) on a 1300-row canvas, where the height alone says 0.6.
  const src = () => readPng('fixtures/screenshots/roster-03.png');
  const padded = () => {
    const f = src();
    const data = new Uint8Array(f.width * 1300 * 4);
    data.set(f.data);
    return { width: f.width, height: 1300, data };
  };
  it('reads every cell once given the scale a drawn box measured', () => {
    expect(recognizeRoster(padded(), templates, 0.5).map(({ troopId, count }) => ({ troopId, count }))).toEqual(truthOf('fixtures/screenshots/roster-03'));
  });
  it('does not read it from the height alone', () => {
    expect(recognizeRoster(padded(), templates)).not.toHaveLength(28);
  });
});
