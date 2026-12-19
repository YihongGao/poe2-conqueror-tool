import fs from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { fixtureNumbers, loadTemplates, readPng, screenshot } from '../../tools/fixtureIo';
import type { PortraitTemplates } from './recognize';
import { recognizeRoster } from './roster';

const ROSTER = 'fixtures/screenshots/roster-01';
const truth = (JSON.parse(fs.readFileSync(`${ROSTER}.json`, 'utf8')) as { cells: { troopId: string; count: number }[] }).cells;
const read = (frame: { width: number; height: number; data: Uint8Array }) => recognizeRoster(frame, templates).map(({ troopId, count }) => ({ troopId, count }));

let templates: PortraitTemplates;
beforeAll(() => {
  templates = loadTemplates();
});

describe('recognizeRoster', () => {
  it('reads every troop cell of the roster screen, top to bottom then left to right', () => {
    expect(read(readPng(`${ROSTER}.png`))).toEqual(truth);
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
